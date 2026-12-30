'use server'
// lib/studio-actions.ts
// Unified Server Actions for Fiixup Admin Studio:
// - Central Image SEO sync across all referencing DB tables
// - Media usage mapping & asset URL replacement
// - Unified single-page SEO Studio saves + revalidation
// - AI draft creation (posts & services)
// - Live pricing/warranty/SEO policy guardrail scanner

import { adminAccessError, getCmsAdminClient } from './cms-admin'
import { refreshPublicSite } from './public-site-revalidation'
import { sanitizeWriteData } from './validation'
import { toImageMeta, type MediaItem } from '@/components/media/types'

export type MediaUsageTarget = {
  table: string
  label: string
  href: string
  slot: string
}

export type MediaUsageEntry = {
  count: number
  targets: MediaUsageTarget[]
}

export type MediaUsageMap = Record<string, MediaUsageEntry>

type SyncBreakdown = {
  totalUpdated: number
  byTable: Record<string, number>
}

function addUsage(map: MediaUsageMap, url: unknown, target: MediaUsageTarget) {
  const key = typeof url === 'string' ? url.trim() : ''
  if (!key) return
  if (!map[key]) map[key] = { count: 0, targets: [] }
  map[key].count += 1
  if (map[key].targets.length < 15) map[key].targets.push(target)
}

export async function getMediaUsageMap(): Promise<{ success: true; map: MediaUsageMap } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const [posts, services, cities, areas, ls, gsp, csp, gallery] = await Promise.all([
    sb.from('posts').select('id,slug,title,image'),
    sb.from('services').select('id,slug,title,image_url,og_image_url'),
    sb.from('cities').select('id,slug,name,hero_image_url,about_image_url,og_image_url'),
    sb.from('areas').select('id,city_slug,slug,name,hero_image_url'),
    sb.from('location_services').select('id,city_slug,area_slug,service_slug,hero_image_url,og_image_url'),
    sb.from('global_service_pages').select('id,service_slug,hero_image_url,og_image_url'),
    sb.from('city_service_pages').select('id,city_slug,category_slug,og_image_url'),
    sb.from('gallery_images').select('id,title,image_url'),
  ])

  const map: MediaUsageMap = {}

  for (const r of posts.data ?? []) {
    addUsage(map, r.image, { table: 'posts', label: `Blog: ${r.title || r.slug}`, href: `/posts/${r.slug}`, slot: 'cover' })
  }
  for (const r of services.data ?? []) {
    addUsage(map, r.image_url, { table: 'services', label: `Service: ${r.title || r.slug}`, href: `/services/${r.slug}`, slot: 'image' })
    addUsage(map, r.og_image_url, { table: 'services', label: `Service OG: ${r.title || r.slug}`, href: `/services/${r.slug}`, slot: 'og' })
  }
  for (const r of cities.data ?? []) {
    addUsage(map, r.hero_image_url, { table: 'cities', label: `City Hero: ${r.name || r.slug}`, href: `/cities/${r.slug}`, slot: 'hero' })
    addUsage(map, r.about_image_url, { table: 'cities', label: `City About: ${r.name || r.slug}`, href: `/cities/${r.slug}`, slot: 'about' })
    addUsage(map, r.og_image_url, { table: 'cities', label: `City OG: ${r.name || r.slug}`, href: `/cities/${r.slug}`, slot: 'og' })
  }
  for (const r of areas.data ?? []) {
    addUsage(map, r.hero_image_url, { table: 'areas', label: `Area: ${r.name || r.slug} (${r.city_slug})`, href: `/areas/${r.id}`, slot: 'hero' })
  }
  for (const r of ls.data ?? []) {
    const label = `LS: ${r.city_slug}${r.area_slug ? `/${r.area_slug}` : ''}/${r.service_slug}`
    addUsage(map, r.hero_image_url, { table: 'location_services', label, href: `/location-services/${r.id}`, slot: 'hero' })
    addUsage(map, r.og_image_url, { table: 'location_services', label: `${label} (OG)`, href: `/location-services/${r.id}`, slot: 'og' })
  }
  for (const r of gsp.data ?? []) {
    addUsage(map, r.hero_image_url, { table: 'global_service_pages', label: `Global: ${r.service_slug}`, href: `/global-service-pages/${r.id}`, slot: 'hero' })
    addUsage(map, r.og_image_url, { table: 'global_service_pages', label: `Global OG: ${r.service_slug}`, href: `/global-service-pages/${r.id}`, slot: 'og' })
  }
  for (const r of csp.data ?? []) {
    addUsage(map, r.og_image_url, { table: 'city_service_pages', label: `Category: ${r.city_slug}/${r.category_slug}`, href: `/city-service-pages/${r.id}`, slot: 'og' })
  }
  for (const r of gallery.data ?? []) {
    addUsage(map, r.image_url, { table: 'gallery_images', label: `Gallery: ${r.title || 'Photo'}`, href: `/gallery`, slot: 'gallery' })
  }

  return { success: true, map }
}

export async function saveMediaSeoRow(
  mediaId: string,
  patch: Partial<Pick<MediaItem, 'title' | 'alt_text' | 'caption' | 'description' | 'meta_title' | 'meta_description' | 'tags' | 'folder' | 'crop_mode' | 'crop_ratio' | 'focal_x' | 'focal_y'>>,
): Promise<{ success: true; message: string } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('media_library')
    .update({ ...sanitizeWriteData(patch as Record<string, unknown>), updated_at: new Date().toISOString() })
    .eq('id', mediaId)
  if (error) return { success: false, error: error.message }
  return { success: true, message: 'Media SEO saved.' }
}

async function applyMediaMetaSync(
  sb: NonNullable<Awaited<ReturnType<typeof getCmsAdminClient>>>,
  item: MediaItem,
  matchUrl: string,
  newUrl?: string,
): Promise<SyncBreakdown> {
  const alt = (item.alt_text || item.title || '').trim()
  const meta = toImageMeta({ ...item, public_url: newUrl || item.public_url } as MediaItem)
  const byTable: Record<string, number> = {}
  const record = (table: string, count: number) => {
    if (count > 0) byTable[table] = (byTable[table] ?? 0) + count
  }

  // posts
  {
    const patch: Record<string, unknown> = { image_alt: alt, image_meta: meta }
    if (newUrl) patch.image = newUrl
    const { data } = await sb.from('posts').update(patch).eq('image', matchUrl).select('id')
    record('posts', data?.length ?? 0)
  }
  // services (main image + og)
  {
    const patch: Record<string, unknown> = { image_alt: alt, image_meta: meta }
    if (newUrl) patch.image_url = newUrl
    const { data } = await sb.from('services').update(patch).eq('image_url', matchUrl).select('id')
    record('services', data?.length ?? 0)
    if (newUrl) {
      const { data: og } = await sb.from('services').update({ og_image_url: newUrl }).eq('og_image_url', matchUrl).select('id')
      record('services', og?.length ?? 0)
    }
  }
  // cities (hero, about, og)
  {
    const hPatch: Record<string, unknown> = { hero_image_alt: alt, hero_image_meta: meta }
    if (newUrl) hPatch.hero_image_url = newUrl
    const { data: h } = await sb.from('cities').update(hPatch).eq('hero_image_url', matchUrl).select('id')
    record('cities', h?.length ?? 0)

    const aPatch: Record<string, unknown> = { about_image_alt: alt, about_image_meta: meta }
    if (newUrl) aPatch.about_image_url = newUrl
    const { data: a } = await sb.from('cities').update(aPatch).eq('about_image_url', matchUrl).select('id')
    record('cities', a?.length ?? 0)

    if (newUrl) {
      const { data: og } = await sb.from('cities').update({ og_image_url: newUrl }).eq('og_image_url', matchUrl).select('id')
      record('cities', og?.length ?? 0)
    }
  }
  // areas
  {
    const patch: Record<string, unknown> = { hero_image_alt: alt, hero_image_meta: meta }
    if (newUrl) patch.hero_image_url = newUrl
    const { data } = await sb.from('areas').update(patch).eq('hero_image_url', matchUrl).select('id')
    record('areas', data?.length ?? 0)
  }
  // location_services
  {
    const patch: Record<string, unknown> = { hero_image_alt: alt, hero_image_meta: meta }
    if (newUrl) patch.hero_image_url = newUrl
    const { data } = await sb.from('location_services').update(patch).eq('hero_image_url', matchUrl).select('id')
    record('location_services', data?.length ?? 0)
    if (newUrl) {
      const { data: og } = await sb.from('location_services').update({ og_image_url: newUrl }).eq('og_image_url', matchUrl).select('id')
      record('location_services', og?.length ?? 0)
    }
  }
  // global_service_pages
  {
    const patch: Record<string, unknown> = { hero_image_alt: alt, hero_image_meta: meta }
    if (newUrl) patch.hero_image_url = newUrl
    const { data } = await sb.from('global_service_pages').update(patch).eq('hero_image_url', matchUrl).select('id')
    record('global_service_pages', data?.length ?? 0)
    if (newUrl) {
      const { data: og } = await sb.from('global_service_pages').update({ og_image_url: newUrl, og_image_width: item.width, og_image_height: item.height }).eq('og_image_url', matchUrl).select('id')
      record('global_service_pages', og?.length ?? 0)
    }
  }
  // city_service_pages
  if (newUrl) {
    const { data } = await sb.from('city_service_pages').update({ og_image_url: newUrl }).eq('og_image_url', matchUrl).select('id')
    record('city_service_pages', data?.length ?? 0)
  }
  // gallery_images
  {
    const patch: Record<string, unknown> = { alt_text: alt }
    if (item.title) patch.title = item.title
    if (newUrl) patch.image_url = newUrl
    const { data } = await sb.from('gallery_images').update(patch).eq('image_url', matchUrl).select('id')
    record('gallery_images', data?.length ?? 0)
  }

  const totalUpdated = Object.values(byTable).reduce((a, b) => a + b, 0)
  return { totalUpdated, byTable }
}

export async function syncImageSeoEverywhere(
  mediaId: string,
): Promise<{ success: true; message: string; breakdown: SyncBreakdown } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const { data: item, error } = await sb.from('media_library').select('*').eq('id', mediaId).single()
  if (error || !item) return { success: false, error: error?.message || 'Image not found' }

  const breakdown = await applyMediaMetaSync(sb, item as MediaItem, String(item.public_url))
  await refreshPublicSite({ tag: 'location-services' })

  const summary = breakdown.totalUpdated > 0
    ? `Synced SEO metadata to ${breakdown.totalUpdated} placement(s) across ${Object.keys(breakdown.byTable).length} table(s).`
    : 'Saved — no page records reference this URL yet.'
  return { success: true, message: summary, breakdown }
}

export async function syncAllMediaSeo(): Promise<{ success: true; message: string; totalImages: number; totalUpdated: number } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const { data: items, error } = await sb.from('media_library').select('*')
  if (error) return { success: false, error: error.message }

  let totalUpdated = 0
  for (const item of (items ?? []) as MediaItem[]) {
    if (!item.alt_text && !item.title) continue
    const res = await applyMediaMetaSync(sb, item, item.public_url)
    totalUpdated += res.totalUpdated
  }
  await refreshPublicSite({ path: '/' })
  return {
    success: true,
    totalImages: items?.length ?? 0,
    totalUpdated,
    message: `Synced ${totalUpdated} page placement(s) from ${items?.length ?? 0} library images.`,
  }
}

export async function replaceMediaAssetRecord(input: {
  mediaId: string
  oldPath: string
  oldUrl: string
  newPath: string
  newUrl: string
  newFileName: string
  mimeType: string
  fileSize: number
  width: number | null
  height: number | null
}): Promise<{ success: true; message: string; breakdown: SyncBreakdown } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const { data: updated, error } = await sb
    .from('media_library')
    .update({
      storage_path: input.newPath,
      public_url: input.newUrl,
      file_name: input.newFileName,
      mime_type: input.mimeType,
      file_size: input.fileSize,
      width: input.width,
      height: input.height,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.mediaId)
    .select('*')
    .single()

  if (error || !updated) return { success: false, error: error?.message || 'DB update failed' }

  const breakdown = await applyMediaMetaSync(sb, updated as MediaItem, input.oldUrl, input.newUrl)

  if (input.oldPath && input.oldPath !== input.newPath) {
    await sb.storage.from('images').remove([input.oldPath]).catch(() => undefined)
  }
  await refreshPublicSite({ path: '/' })

  return {
    success: true,
    message: `Converted to ${input.newFileName} and updated ${breakdown.totalUpdated} placement(s).`,
    breakdown,
  }
}

// ── Unified SEO Studio Save ──────────────────────────────────────────────────

export type SeoEntityKind =
  | 'post'
  | 'service'
  | 'city'
  | 'area'
  | 'city_service_page'
  | 'location_service'
  | 'global_service_page'

export async function saveUnifiedSeoRow(
  kind: SeoEntityKind,
  id: string,
  urlPath: string,
  patch: {
    meta_title?: string
    meta_description?: string
    meta_keywords?: string
    og_image_url?: string
    image?: string
    is_active?: boolean
    is_indexed?: boolean
  },
): Promise<{ success: true; message: string } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const tableMap: Record<SeoEntityKind, string> = {
    post: 'posts',
    service: 'services',
    city: 'cities',
    area: 'areas',
    city_service_page: 'city_service_pages',
    location_service: 'location_services',
    global_service_page: 'global_service_pages',
  }

  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.meta_title !== undefined) updateData.meta_title = patch.meta_title
  if (patch.meta_description !== undefined) updateData.meta_description = patch.meta_description
  if (patch.meta_keywords !== undefined) updateData.meta_keywords = patch.meta_keywords
  if (kind === 'post' && patch.og_image_url !== undefined) updateData.image = patch.og_image_url
  else if (kind !== 'area' && kind !== 'post' && patch.og_image_url !== undefined) updateData.og_image_url = patch.og_image_url
  if (kind !== 'post' && patch.is_active !== undefined) updateData.is_active = patch.is_active
  if (kind === 'global_service_page' && patch.is_indexed !== undefined) updateData.is_indexed = patch.is_indexed

  const { error } = await sb.from(tableMap[kind]).update(sanitizeWriteData(updateData)).eq('id', id)
  if (error) return { success: false, error: error.message }

  // Rebuild cached seo_pages row when applicable
  if (kind === 'location_service') {
    await sb.rpc('fn_build_ls_seo_page', { p_ls_id: Number(id) })
  } else if (kind === 'city_service_page') {
    await sb.rpc('fn_build_csp_seo_page', { p_csp_id: id })
  } else if (kind === 'area') {
    await sb.rpc('fn_build_area_seo_page', { p_area_id: Number(id) })
  } else if (kind === 'city') {
    await sb.rpc('fn_build_city_seo_page', { p_city_id: id })
  }

  await refreshPublicSite({ path: urlPath || '/' })
  return { success: true, message: `Saved & refreshed ${urlPath}.` }
}

// ── AI Draft Persistence ─────────────────────────────────────────────────────

export async function createAiPostDraft(payload: {
  title: string
  slug: string
  category?: string
  excerpt?: string
  meta_title?: string
  meta_description?: string
  meta_keywords?: string
  related_service?: string
  tags?: string[]
  blocks: Record<string, unknown>[]
}): Promise<{ success: true; slug: string; message: string } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const cleanSlug = payload.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || `draft-${Date.now()}`
  const { data: existing } = await sb.from('posts').select('id').eq('slug', cleanSlug).maybeSingle()
  const finalSlug = existing ? `${cleanSlug}-${Date.now().toString().slice(-4)}` : cleanSlug

  const now = new Date()
  const displayDate = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const isoDate = now.toISOString().slice(0, 10)

  const { error } = await sb.from('posts').insert({
    slug: finalSlug,
    title: payload.title,
    category: payload.category || 'Car Care',
    excerpt: payload.excerpt || '',
    meta_title: payload.meta_title || payload.title,
    meta_description: payload.meta_description || payload.excerpt || '',
    meta_keywords: payload.meta_keywords || '',
    related_service: payload.related_service || null,
    tags: payload.tags ?? [],
    content: payload.blocks ?? [],
    author: 'Fiixup Editorial Team',
    author_role: 'Vehicle Care Specialists',
    date: displayDate,
    date_proper: isoDate,
    status: 'draft',
    featured: false,
    schema_types: ['BlogPosting', 'FAQPage'],
  })

  if (error) return { success: false, error: error.message }
  return { success: true, slug: finalSlug, message: `Draft "${payload.title}" created.` }
}

export async function createAiServiceRecord(payload: {
  title: string
  short_title: string
  slug: string
  category: string
  tagline: string
  description: string
  price: string
  price_from_int: number | null
  duration: string
  icon: string
  meta_title: string
  meta_description: string
  meta_keywords: string
  features: string[]
  benefits: { heading: string; text: string }[]
  faqs: { q: string; a: string }[]
  car_brands: string[]
  bike_brands: string[]
}): Promise<{ success: true; slug: string; message: string } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const cleanSlug = payload.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')
  if (!cleanSlug) return { success: false, error: 'Valid slug is required' }

  const { data: exists } = await sb.from('services').select('id').eq('slug', cleanSlug).maybeSingle()
  if (exists) return { success: false, error: `Service "${cleanSlug}" already exists.` }

  const { data: created, error } = await sb
    .from('services')
    .insert({
      slug: cleanSlug,
      title: payload.title,
      short_title: payload.short_title || payload.title,
      category: payload.category || 'mechanic',
      tagline: payload.tagline || '',
      description: payload.description || '',
      price: payload.price || 'On inspection',
      price_from_int: payload.price_from_int ?? null,
      duration: payload.duration || 'Varies by job',
      icon: payload.icon || 'Wrench',
      meta_title: payload.meta_title || payload.title,
      meta_description: payload.meta_description || '',
      meta_keywords: payload.meta_keywords || '',
      features: payload.features ?? [],
      benefits: payload.benefits ?? [],
      faqs: payload.faqs ?? [],
      car_brands: payload.car_brands ?? [],
      bike_brands: payload.bike_brands ?? [],
    })
    .select('id')
    .single()

  if (error || !created) return { success: false, error: error?.message || 'Insert failed' }

  if (Array.isArray(payload.faqs) && payload.faqs.length > 0) {
    await sb.from('service_faqs').insert(
      payload.faqs.map((f, i) => ({
        service_id: created.id,
        question: f.q,
        answer: f.a,
        sort_order: i + 1,
      })),
    )
  }

  await refreshPublicSite({ path: '/services' })
  return { success: true, slug: cleanSlug, message: `Service "${payload.short_title}" created.` }
}

// ── Live Policy, Pricing & SEO Guardrail Scanner ──────────────────────────────

export type GuardrailIssue = {
  id: string
  category: 'price' | 'warranty' | 'city' | 'image' | 'meta' | 'duplicate'
  severity: 'high' | 'medium'
  label: string
  detail: string
  href: string
}

const BAD_RS_RE = /₹\s*(?:99|149|150|199|249|300|349|400|449|499|549|899|999|1,?499|1,?999|2,?499)\b/g
const W30_RE = /30[\s-]*day(?:\s+\w+){0,3}\s*warranty/i

export async function scanPolicyGuardrails(): Promise<{ success: true; issues: GuardrailIssue[]; summary: Record<string, number> } | { success: false; error: string }> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError

  const [posts, services, media, seoPages] = await Promise.all([
    sb.from('posts').select('id,slug,title,meta_title,meta_description,excerpt,image,image_alt,content'),
    sb.from('services').select('id,slug,title,price,meta_title,meta_description,description'),
    sb.from('media_library').select('id,file_name,alt_text,mime_type,file_size'),
    sb.from('seo_pages').select('id,url_path,page_type,meta_title,meta_description,is_active').eq('is_active', true),
  ])

  const issues: GuardrailIssue[] = []

  // Media checks
  for (const m of media.data ?? []) {
    if (!String(m.alt_text ?? '').trim()) {
      issues.push({
        id: `m-alt-${m.id}`, category: 'image', severity: 'medium',
        label: `Missing alt text: ${m.file_name}`,
        detail: 'Add alt text once in Media & Image SEO Hub and sync everywhere.',
        href: '/media?tab=seo',
      })
    }
    if (m.mime_type && !['image/webp', 'image/avif', 'image/svg+xml'].includes(String(m.mime_type))) {
      issues.push({
        id: `m-fmt-${m.id}`, category: 'image', severity: 'medium',
        label: `Unconverted format: ${m.file_name} (${m.mime_type})`,
        detail: 'Convert to WebP or AVIF in Batch Optimizer for faster LCP.',
        href: '/media?tab=optimize',
      })
    }
  }

  // Posts checks
  for (const p of posts.data ?? []) {
    const text = `${p.meta_title ?? ''} ${p.meta_description ?? ''} ${p.excerpt ?? ''} ${JSON.stringify(p.content ?? [])}`
    const bad = text.match(BAD_RS_RE)
    if (bad) {
      issues.push({
        id: `p-rs-${p.id}`, category: 'price', severity: 'high',
        label: `Blog pricing review: ${p.title}`,
        detail: `Contains ${[...new Set(bad)].slice(0, 5).join(', ')} — verify against confirmed rates.`,
        href: `/posts/${p.slug}`,
      })
    }
    if (W30_RE.test(text)) {
      issues.push({
        id: `p-w-${p.id}`, category: 'warranty', severity: 'high',
        label: `30-day warranty mention: ${p.title}`,
        detail: 'Update to confirm manufacturer / partner-garage terms apply.',
        href: `/posts/${p.slug}`,
      })
    }
    if (/8722777367/.test(text)) {
      issues.push({
        id: `p-ph-${p.id}`, category: 'city', severity: 'high',
        label: `Legacy phone in blog: ${p.title}`,
        detail: 'Replace 8722777367 with +91 8197459732.',
        href: `/posts/${p.slug}`,
      })
    }
    if (!String(p.meta_title ?? '').trim() || !String(p.meta_description ?? '').trim()) {
      issues.push({
        id: `p-meta-${p.id}`, category: 'meta', severity: 'medium',
        label: `Incomplete meta tags: ${p.title}`,
        detail: 'Open SEO Studio or Post Editor to fill with AI.',
        href: `/posts/${p.slug}`,
      })
    }
  }

  // Services checks
  for (const s of services.data ?? []) {
    const text = `${s.price ?? ''} ${s.meta_title ?? ''} ${s.meta_description ?? ''} ${s.description ?? ''}`
    if (W30_RE.test(text)) {
      issues.push({
        id: `s-w-${s.id}`, category: 'warranty', severity: 'high',
        label: `30-day warranty in service: ${s.title}`,
        detail: 'Replace with service/parts terms confirmation.',
        href: `/services/${s.slug}`,
      })
    }
    if (String(s.meta_title ?? '').length > 60 || String(s.meta_description ?? '').length > 160) {
      issues.push({
        id: `s-meta-${s.id}`, category: 'meta', severity: 'medium',
        label: `Meta length over limit: ${s.title}`,
        detail: `Title ${String(s.meta_title ?? '').length}/60 · Desc ${String(s.meta_description ?? '').length}/160`,
        href: `/services/${s.slug}`,
      })
    }
  }

  // Duplicate meta titles / descriptions across active seo_pages
  const titleMap = new Map<string, string[]>()
  for (const row of seoPages.data ?? []) {
    const t = String(row.meta_title ?? '').trim().toLowerCase()
    if (!t) continue
    const list = titleMap.get(t) ?? []
    list.push(String(row.url_path))
    titleMap.set(t, list)
  }
  for (const [t, urls] of titleMap.entries()) {
    if (urls.length > 1) {
      issues.push({
        id: `dup-t-${urls[0]}`, category: 'duplicate', severity: 'high',
        label: `Duplicate meta title (${urls.length} pages)`,
        detail: `"${t.slice(0, 60)}" shared by ${urls.slice(0, 3).join(', ')}`,
        href: '/seo-studio',
      })
    }
  }

  const summary = issues.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1
    return acc
  }, {})

  return { success: true, issues, summary }
}
