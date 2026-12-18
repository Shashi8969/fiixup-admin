'use server'

import {
  BRAND_SETTINGS_KEYS, BRAND_SLUG, RESERVED_BRAND_SLUGS, brandText, isDirectoryGrid, isSharedBrandBlock,
  parseBrandLayout, record, safeBrandImage, safeBrandLink, type BrandSettingsMode,
} from './brand-layout'
import { getServerClient } from './supabase-server'

type SaveResult = { success: true; message: string; updatedAt: string } | { success: false; error: string }
type Client = Awaited<ReturnType<typeof getServerClient>>
const limits = { meta_title: 240, meta_description: 500, meta_keywords: 500, logo_alt: 240, tagline: 240 } as const
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const siteUrl = 'https://fiixup.in'
const cityTypes = ['city_hub', 'city_service', 'city_service_category']

async function getEditorClient() {
  const sb = await getServerClient()
  const { data: { user } } = await sb.auth.getUser()
  return user && !user.is_anonymous ? sb : null
}

async function refreshBrandPages(path: string) {
  const secret = process.env.REVALIDATE_SECRET
  if (!secret) return false
  const site = process.env.MAIN_SITE_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : siteUrl)
  try {
    const response = await fetch(new URL('/api/revalidate', site), {
      method: 'POST',
      headers: { 'x-revalidate-secret': secret, 'content-type': 'application/json' },
      body: JSON.stringify({ path }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    })
    return response.ok
  } catch {
    return false
  }
}

async function validateLayout(sb: Client, value: unknown, mode: 'brand' | BrandSettingsMode) {
  const layout = parseBrandLayout(value)
  if (!layout) return { error: 'The hero needs a heading.' }
  if (JSON.stringify(value).length > 160000) return { error: 'This layout is too large. Shorten or remove some sections.' }

  const raw = record(value)
  const rawBlocks = (raw.blocks as unknown[]).map(record)
  const images = [raw.ogImage, ...rawBlocks.filter((block) => block.type === 'image')
    .map((block) => Array.isArray(block.items) ? record(block.items[0]).href : '')]
  if (images.some((image) => image && !safeBrandImage(image, supabaseUrl))) {
    return { error: 'Use a Fiixup media library URL or a local image path for images.' }
  }
  const rawLists = [record(raw.hero).buttons, ...rawBlocks.map((block) => block.items)]
  if (rawLists.some((list) => Array.isArray(list) && list.some((entry) => {
    const { href } = record(entry)
    return Boolean(href && !safeBrandLink(href))
  }))) return { error: 'Use a site path, an HTTPS link or a phone link such as tel:+918197459732.' }

  if (mode === 'shared') {
    if (layout.blocks.some((block) => !isSharedBrandBlock(block.type))) return { error: 'Choose one of the shared section types.' }
    return { layout }
  }
  if (mode === 'brand' && layout.blocks.some((block) => isDirectoryGrid(block.type))) return { error: 'Brand grids belong on the directory page.' }
  const cities = layout.blocks.filter((block) => block.enabled && block.type === 'cities').flatMap((block) => block.items)
  if (cities.some(({ title, href }) => !title || !href.startsWith('/'))) {
    return { error: 'Enter a city name and choose a published city page for each city card.' }
  }
  if (cities.length) {
    const paths = [...new Set(cities.map(({ href }) => href))]
    const { data: pages, error } = await sb.from('seo_pages').select('url_path, canonical_url')
      .in('url_path', paths).in('page_type', cityTypes).eq('is_active', true).eq('is_indexed', true)
    const allowed = new Set((pages ?? []).filter(({ url_path, canonical_url }) =>
      !canonical_url || canonical_url === url_path || canonical_url === siteUrl + url_path,
    ).map(({ url_path }) => url_path))
    if (error || paths.some((path) => !allowed.has(path))) return { error: 'Choose an active, indexable city page for each city card.' }
  }
  return { layout }
}

async function saveMessage(path: string, updatedAt: string): Promise<SaveResult> {
  const refreshed = await refreshBrandPages(path)
  return { success: true, updatedAt, message: refreshed ? 'Changes saved.' : 'Changes saved. The public cache will update on its next refresh.' }
}

export async function saveBrandPage(slug: string, previous: string | null, data: Record<string, unknown>): Promise<SaveResult> {
  if (typeof slug !== 'string' || !BRAND_SLUG.test(slug)) return { success: false, error: 'Invalid brand page.' }
  const sb = await getEditorClient()
  if (!sb) return { success: false, error: 'Sign in again to save your changes.' }

  const patch: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record(data))) {
    if (Object.hasOwn(limits, key)) patch[key] = brandText(value, limits[key as keyof typeof limits])
    if (key === 'is_active' && typeof value === 'boolean') patch[key] = value
    if (key === 'sort_order' && typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10000) patch[key] = value
    if (key === 'logo_meta') patch[key] = { ...record(value), title: brandText(record(value).title, 200) }
    if (key === 'logo_url') {
      const image = safeBrandImage(value, supabaseUrl)
      if (value && !image) return { success: false, error: 'Choose an image from the Fiixup media library or enter a local image path.' }
      patch[key] = image || null
    }
    if (key === 'page_layout') {
      const result = await validateLayout(sb, value, 'brand')
      if (!result.layout) return { success: false, error: result.error ?? 'Invalid layout.' }
      patch[key] = result.layout
    }
  }

  if (!Object.keys(patch).length) return { success: false, error: 'There are no valid changes to save.' }
  const query = sb.from('brand_pages').update({ ...patch, updated_at: new Date().toISOString() }).eq('slug', slug)
  if (previous === null) query.is('updated_at', null)
  else query.eq('updated_at', previous)
  const { data: saved, error } = await query.select('updated_at').maybeSingle()
  if (error) {
    if (error.code === 'PGRST204' || error.code === '42703') return { success: false, error: 'The brand page layout migration needs to be applied before you can publish.' }
    return { success: false, error: 'Fiixup could not save this brand page.' }
  }
  if (!saved) return { success: false, error: 'This page changed since you opened it, or your account lacks editing access. Reload the editor to check the saved version.' }
  return saveMessage(`/brands/${slug}`, saved.updated_at)
}

export async function saveBrandSettings(mode: BrandSettingsMode, previous: string | null, data: unknown): Promise<SaveResult> {
  if (mode !== 'directory' && mode !== 'shared') return { success: false, error: 'Invalid brand settings.' }
  const sb = await getEditorClient()
  if (!sb) return { success: false, error: 'Sign in again to save your changes.' }
  const input = record(data)
  const result = await validateLayout(sb, input.layout, mode)
  if (!result.layout) return { success: false, error: result.error ?? 'Invalid layout.' }
  const seo = record(input.seo)
  const value = JSON.stringify({
    layout: result.layout,
    ...(mode === 'directory' && { seo: { title: brandText(seo.title, 240), description: brandText(seo.description, 500), keywords: brandText(seo.keywords, 500) } }),
  })
  const patch = { value, updated_at: new Date().toISOString() }
  const key = BRAND_SETTINGS_KEYS[mode]
  const query = previous
    ? sb.from('site_settings').update(patch).eq('key', key).eq('updated_at', previous)
    : sb.from('site_settings').insert({
      ...patch, key, label: mode === 'directory' ? 'Brand directory' : 'Shared brand sections',
      group_name: 'brand_pages', input_type: 'textarea', is_public: true,
    })
  const { data: saved, error } = await query.select('updated_at').maybeSingle()
  if (error?.code === '23505' || (!error && !saved)) {
    return { success: false, error: 'These settings changed since you opened them, or your account lacks editing access. Reload before publishing.' }
  }
  if (error || !saved) return { success: false, error: 'Fiixup could not save these settings.' }
  return saveMessage('/brands', saved.updated_at)
}

export async function createBrandPage(data: unknown): Promise<{ success: true; slug: string } | { success: false; error: string }> {
  const input = record(data)
  const brandName = brandText(input.brandName, 120)
  const slug = brandText(input.slug, 100).toLowerCase()
  if (!brandName || !BRAND_SLUG.test(slug) || RESERVED_BRAND_SLUGS.some((reserved) => reserved === slug)) {
    return { success: false, error: 'Enter a brand name and an available URL slug using letters, numbers and hyphens.' }
  }
  if (input.vehicleType !== 'car' && input.vehicleType !== 'bike') return { success: false, error: 'Choose car or bike.' }
  const sb = await getEditorClient()
  if (!sb) return { success: false, error: 'Sign in again to create a brand page.' }
  const { error } = await sb.from('brand_pages').insert({ brand_name: brandName, slug, vehicle_type: input.vehicleType, is_active: false })
  if (error?.code === '23505') return { success: false, error: 'A brand page already uses this URL slug or this name and vehicle type.' }
  if (error) return { success: false, error: 'Fiixup could not create the brand page. Check your editor permissions.' }
  return { success: true, slug }
}
