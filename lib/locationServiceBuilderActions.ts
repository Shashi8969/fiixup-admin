'use server'

import { getServerClient } from './supabase-server'
import {
  LOCATION_DRAFT_TEXT_FIELDS, LOCATION_DRAFT_LIST_FIELDS, LOCATION_SHARED_DESIGN, LOCATION_SLUG, LOCATION_TEMPLATE_GROUP,
  applyLocationSharedDesign, locationHref, locationImage, locationVideoId, normalizeLocationPatch, objectValue, readLocationLayout, readSharedLocationLayout,
  textValue, writeLocationLayout, type LocationTemplate,
} from './locationServiceBuilder'

type Saved = { success: true; updatedAt: string | null; refreshed: boolean }
type Failed = { success: false; error: string }

async function editor() {
  const db = await getServerClient()
  const { data: { user } } = await db.auth.getUser()
  return user && !user.is_anonymous ? db : null
}

async function invalidate(path?: string) {
  const secret = process.env.REVALIDATE_SECRET
  const site = process.env.MAIN_SITE_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : 'https://fiixup.in')
  if (!secret) return false
  try {
    const response = await fetch(new URL('/api/revalidate', site), {
      method: 'POST', headers: { 'x-revalidate-secret': secret, 'content-type': 'application/json' },
      body: JSON.stringify(path ? { tag: 'location-services', path } : { tag: 'location-service-design' }),
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000),
    })
    return response.ok
  } catch {
    return false
  }
}

function validateLayout(value: unknown) {
  if (!Array.isArray(value) || JSON.stringify(value).length > 170000) {
    return { error: 'This layout is too large. Shorten some sections or remove unused blocks.' }
  }
  for (const entry of value) {
    const row = objectValue(entry)
    const settings = objectValue(row.settings)
    if (Object.entries(objectValue(settings.copy)).some(([key, input]) => key.endsWith('Href') && input && !locationHref(input))) {
      return { error: 'Use a valid site path, HTTPS address or phone link for the buttons.' }
    }
    if (Array.isArray(settings.crumbs) && settings.crumbs.some((entry) => {
      const item = objectValue(entry)
      return Boolean(item.url && !locationHref(item.url).startsWith('/'))
    })) return { error: 'Breadcrumb destinations must be site paths.' }
    if (Array.isArray(row.items) && row.items.some((entry) => {
      const href = objectValue(entry).href
      if (!href) return false
      if (row.widget === 'image') return !locationImage(href, process.env.NEXT_PUBLIC_SUPABASE_URL)
      if (row.widget === 'video') return !locationVideoId(href)
      return !locationHref(href)
    })) return { error: 'Use a valid link or select images from the Fiixup media library.' }
  }
  return { layout: readLocationLayout(value) }
}

export async function listLocationTemplates(): Promise<{ templates: LocationTemplate[] } | Failed> {
  const db = await editor()
  if (!db) return { success: false, error: 'Sign in again to open your templates.' }
  const { data, error } = await db.from('site_settings').select('key, label, value')
    .eq('group_name', LOCATION_TEMPLATE_GROUP).eq('is_public', false).order('updated_at', { ascending: false }).limit(100)
  if (error) return { success: false, error: 'The template library could not be loaded.' }
  return { templates: data.map(({ key, label, value }) => ({ key, name: label, layout: readSharedLocationLayout(value) })) }
}

export async function saveLocationTemplate(name: string, value: unknown): Promise<{ template: LocationTemplate } | Failed> {
  const label = textValue(name, 90)
  if (!label) return { success: false, error: 'Enter a template name.' }
  const db = await editor()
  if (!db) return { success: false, error: 'Sign in again before saving a template.' }
  const checked = validateLayout(value)
  if (!checked.layout) return { success: false, error: checked.error ?? 'The template layout is invalid.' }
  let source = checked.layout
  if (source.design.inherit) {
    const { data, error } = await db.from('site_settings').select('value').eq('key', LOCATION_SHARED_DESIGN).maybeSingle()
    if (error) return { success: false, error: 'The shared design could not be loaded for this template.' }
    source = applyLocationSharedDesign(source, readSharedLocationLayout(data?.value))
  }
  const { design, rows } = source
  const layout = {
    design: { ...design, inherit: false, copy: {}, crumbs: null, trust: null, guide: null, guideDetails: null },
    rows: rows.map((row) => row.widget ? row : { ...row, heading: '', style: { ...row.style, anchor: undefined } }),
  }
  const key = `location_template_${crypto.randomUUID()}`
  const { error } = await db.from('site_settings').insert({
    key, value: JSON.stringify(writeLocationLayout(layout)), label, group_name: LOCATION_TEMPLATE_GROUP, input_type: 'textarea', is_public: false,
  })
  if (error) return { success: false, error: 'The template could not be saved. Check your template editing access.' }
  return { template: { key, name: label, layout } }
}

export async function publishLocationDesign(id: string, previous: string | null, value: unknown, fields: unknown): Promise<Saved | Failed> {
  if (typeof id !== 'string' || !/^[0-9]{1,18}$/.test(id)) return { success: false, error: 'Invalid location service.' }
  const db = await editor()
  if (!db) return { success: false, error: 'Sign in again before publishing.' }
  const checked = validateLayout(value)
  if (!checked.layout) return { success: false, error: checked.error ?? 'Invalid layout.' }
  if ((JSON.stringify(fields) ?? '').length > 90000) return { success: false, error: 'The changed content is too large to publish at once.' }
  const patch = normalizeLocationPatch(fields)
  if ('hero_heading' in patch && !patch.hero_heading) return { success: false, error: 'Enter a main heading before publishing.' }
  if ('service_name' in patch && !patch.service_name) return { success: false, error: 'Enter a display name for the service.' }
  for (const key of ['hero_image_url', 'og_image_url']) {
    if (patch[key] && !locationImage(patch[key], process.env.NEXT_PUBLIC_SUPABASE_URL)) {
      return { success: false, error: 'Select a Fiixup media library image or enter a local image asset path.' }
    }
  }
  const query = db.from('location_services')
    .update({ ...patch, page_layout: writeLocationLayout(checked.layout) }).eq('id', id)
  if (previous === null) query.is('updated_at', null)
  else query.eq('updated_at', previous)
  const { data, error } = await query.select('updated_at, city_slug, area_slug, service_slug').maybeSingle()
  if (error) return { success: false, error: 'Fiixup could not publish the layout. Existing page content was preserved.' }
  if (!data) return { success: false, error: 'The saved page changed or you lack editing access. Open the latest version before publishing.' }
  const segments = [data.city_slug, data.area_slug, data.service_slug].filter(Boolean)
  const refreshed = segments.every((segment) => LOCATION_SLUG.test(segment)) && await invalidate('/' + segments.join('/'))
  return { success: true, updatedAt: data.updated_at, refreshed }
}

export async function publishSharedLocationDesign(previous: string | null, value: unknown): Promise<Saved | Failed> {
  const db = await editor()
  if (!db) return { success: false, error: 'Sign in again before publishing.' }
  const checked = validateLayout(value)
  if (!checked.layout) return { success: false, error: checked.error ?? 'Invalid layout.' }
  const layout = {
    ...checked.layout,
    rows: checked.layout.rows.filter((row) => !row.widget).map((row) => ({ ...row, visible: true, style: { ...row.style, anchor: undefined } })),
    design: { ...checked.layout.design, inherit: false },
  }
  const patch = { value: JSON.stringify(writeLocationLayout(layout)), updated_at: new Date().toISOString() }
  const query = previous
    ? db.from('site_settings').update(patch).eq('key', LOCATION_SHARED_DESIGN).eq('updated_at', previous)
    : db.from('site_settings').insert({
      ...patch, key: LOCATION_SHARED_DESIGN, label: 'Shared location service design',
      group_name: 'location_services', input_type: 'textarea', is_public: true,
    })
  const { data, error } = await query.select('updated_at').maybeSingle()
  if (error?.code === '23505' || (!data && !error)) return { success: false, error: 'The shared design changed or you lack editing access. Reload before publishing.' }
  if (error || !data) return { success: false, error: 'Fiixup could not publish the shared design.' }
  return { success: true, updatedAt: data.updated_at, refreshed: await invalidate() }
}

const DETAIL_FIELDS = new Set([
  ...Object.keys(LOCATION_DRAFT_TEXT_FIELDS), ...Object.keys(LOCATION_DRAFT_LIST_FIELDS),
  'is_active', 'canonical_url', 'hero_image_meta', 'schema_aggregate_rating', 'schema_review_count',
  'schema_types', 'schema_overrides', 'schema_json', 'pricing_row_selection', 'content_blocks',
  'testimonials', 'related_services',
])

export async function saveLocationServiceDetails(id: string, changes: Record<string, unknown>): Promise<Saved | Failed> {
  const patch = Object.fromEntries(Object.entries(objectValue(changes)).filter(([key]) => DETAIL_FIELDS.has(key)))
  if (!/^[0-9]{1,18}$/.test(id) || !Object.keys(patch).length || JSON.stringify(patch).length > 170000) {
    return { success: false, error: 'These changes could not be saved.' }
  }
  const db = await editor()
  if (!db) return { success: false, error: 'Sign in again before saving.' }
  const { data, error } = await db.from('location_services').update(patch).eq('id', id)
    .select('updated_at, city_slug, area_slug, service_slug').maybeSingle()
  if (error || !data) return { success: false, error: 'Fiixup could not save this page. Check your editing access.' }
  const segments = [data.city_slug, data.area_slug, data.service_slug].filter(Boolean)
  const refreshed = segments.every((segment) => LOCATION_SLUG.test(segment)) && await invalidate('/' + segments.join('/'))
  return { success: true, updatedAt: data.updated_at, refreshed }
}
