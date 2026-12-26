'use server'

import { getCmsAdminClient } from '@/lib/cms-admin'
import {
  EMPTY_COMPOSITION, PAGE_LAYOUT_GROUP, PAGE_TEMPLATE_GROUP, compositionPath, isCustomPage, isPageBlockVisible,
  pageCompositionKey, pageText, readPageComposition, type PageComposition,
} from './page-composition'

type Failed = { success: false; error: string }
const denied: Failed = { success: false, error: 'Sign in with a Fiixup administrator account.' }
const corePages = ['/', '/about', '/services', '/gallery', '/faq', '/blog', '/brands', '/contact', '/privacy-policy', '/terms-and-conditions']

export async function listComposerPages() {
  const db = await getCmsAdminClient()
  if (!db) return denied
  const [seo, layouts, brands, categories, services, tags, posts] = await Promise.all([
    db.from('seo_pages').select('url_path,page_type').eq('is_active', true).order('url_path'),
    db.from('site_settings').select('key').eq('group_name', PAGE_LAYOUT_GROUP).eq('is_public', true),
    db.from('brand_pages').select('slug').eq('is_active', true),
    db.from('service_categories').select('slug'),
    db.from('services').select('slug'),
    db.from('tags').select('slug'),
    db.from('posts').select('slug')
      .or(`status.eq.published,and(status.eq.scheduled,publish_at.lte.${new Date().toISOString()})`).order('slug'),
  ])
  if (seo.error || layouts.error || posts.error) return { success: false as const, error: 'The page list could not be loaded.' }
  const paths = [
    ...corePages,
    ...(seo.data ?? []).flatMap(({ url_path, page_type }) => page_type === 'city_hub' ? [url_path, url_path + '/services'] : [url_path]),
    ...(layouts.data ?? []).map(({ key }) => String(key).slice('compose:'.length)),
    ...(brands.data ?? []).map(({ slug }) => '/brands/' + slug),
    ...[...(categories.data ?? []), ...(services.data ?? [])].map(({ slug }) => '/services/' + slug),
    ...(tags.data ?? []).map(({ slug }) => '/blog/tag/' + slug),
    ...(posts.data ?? []).map(({ slug }) => '/blog/' + slug),
  ]
  return { success: true as const, paths: [...new Set(paths.map(compositionPath).filter(Boolean))].sort() }
}

type AdminClient = NonNullable<Awaited<ReturnType<typeof getCmsAdminClient>>>

async function readTemplates(db: AdminClient) {
  const { data, error } = await db.from('site_settings').select('key,label,value,updated_at').eq('group_name', PAGE_TEMPLATE_GROUP)
    .eq('is_public', false).order('updated_at', { ascending: false }).limit(100)
  return { error, templates: (data ?? []).map((row) => ({
    key: row.key, name: row.label, layout: readPageComposition(row.value), version: row.updated_at as string | null,
  })) }
}

export async function listEditorialTemplates() {
  const db = await getCmsAdminClient()
  if (!db) return denied
  const { error, templates } = await readTemplates(db)
  if (error) return { success: false as const, error: 'The block library could not be loaded.' }
  return { success: true as const, templates: templates.flatMap(({ key, name, layout }) => {
    const blocks = layout.blocks.filter((block) => block.kind === 'editorial' && isPageBlockVisible(block))
      .flatMap((block) => block.editorialBlocks ?? [])
    return blocks.length ? [{ key, name: name || 'Unnamed template', blocks }] : []
  }) }
}

export async function readComposerPage(input: string) {
  const path = compositionPath(input)
  if (!path) return { success: false as const, error: 'Enter a Fiixup page path such as /about.' }
  const db = await getCmsAdminClient()
  if (!db) return denied
  const [page, templates] = await Promise.all([
    db.from('site_settings').select('value,updated_at').eq('key', pageCompositionKey(path)).eq('group_name', PAGE_LAYOUT_GROUP).maybeSingle(),
    readTemplates(db),
  ])
  if (page.error || templates.error) return { success: false as const, error: 'The page layout or template library could not be loaded.' }
  return {
    success: true as const, layout: page.data ? readPageComposition(page.data.value) : EMPTY_COMPOSITION,
    version: page.data?.updated_at ?? null,
    templates: templates.templates,
  }
}

async function invalidatePage(path: string) {
  const secret = process.env.REVALIDATE_SECRET
  const site = process.env.MAIN_SITE_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : 'https://fiixup.in')
  if (!secret) return false
  try {
    const response = await fetch(new URL('/api/revalidate', site), {
      method: 'POST', headers: { 'x-revalidate-secret': secret, 'content-type': 'application/json' },
      body: JSON.stringify({ tag: 'page-compositions', path }), cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(6000),
    })
    return response.ok
  } catch { return false }
}

export async function publishComposerPage(input: string, value: PageComposition, version: string | null) {
  const path = compositionPath(input)
  if (!path) return { success: false as const, error: 'Choose a valid Fiixup page path.' }
  const db = await getCmsAdminClient()
  if (!db) return denied
  const layout = readPageComposition(value)
  const custom = isCustomPage(path)
  if (custom && (!layout.title || !layout.blocks.some((block) => isPageBlockVisible(block) && block.kind !== 'native'))) {
    return { success: false as const, error: 'A new page needs a title and at least one visible section.' }
  }
  if (custom && layout.index && !layout.description) {
    return { success: false as const, error: 'Add a page-specific description before including this page in search.' }
  }
  if (layout.blocks.some((block) => block.sourcePath === path)) {
    return { success: false as const, error: 'Use the native section when its source is the current page.' }
  }
  const key = pageCompositionKey(path)
  const patch = { value: JSON.stringify(layout), label: path, updated_at: new Date().toISOString() }
  const query = version
    ? db.from('site_settings').update(patch).eq('key', key).eq('group_name', PAGE_LAYOUT_GROUP).eq('updated_at', version)
    : db.from('site_settings').insert({ ...patch, key, group_name: PAGE_LAYOUT_GROUP, input_type: 'textarea', is_public: true })
  const { data, error } = await query.select('updated_at').maybeSingle()
  if (error?.code === '23505' || (!data && !error)) return { success: false as const, error: 'This page changed. Reopen it before publishing.' }
  if (error || !data) return { success: false as const, error: 'The layout could not be published.' }
  return { success: true as const, version: data.updated_at, refreshed: await invalidatePage(path) }
}

export async function saveComposerTemplate(name: string, value: PageComposition, previous?: { key: string; version: string | null }) {
  const label = pageText(name, 80)
  if (!label) return { success: false as const, error: 'Give the template a name.' }
  const db = await getCmsAdminClient()
  if (!db) return denied
  const layout = { ...EMPTY_COMPOSITION, blocks: readPageComposition(value).blocks }
  if (!layout.blocks.length) return { success: false as const, error: 'Add reusable sections before saving a template.' }
  if (previous && !/^compose-template:[0-9a-f-]{36}$/i.test(previous.key)) {
    return { success: false as const, error: 'Choose a valid saved template.' }
  }
  const key = previous?.key ?? 'compose-template:' + crypto.randomUUID()
  const patch = { label, value: JSON.stringify(layout), updated_at: new Date().toISOString() }
  const table = db.from('site_settings')
  const update = previous ? table.update(patch).eq('key', key).eq('group_name', PAGE_TEMPLATE_GROUP).eq('is_public', false) : null
  const query = update ? previous?.version ? update.eq('updated_at', previous.version) : update.is('updated_at', null)
    : table.insert({ ...patch, key, group_name: PAGE_TEMPLATE_GROUP, input_type: 'textarea', is_public: false })
  const { data, error } = await query.select('updated_at').maybeSingle()
  if (error || !data) {
    return { success: false as const, error: previous ? 'The template changed or could not be updated. Reopen the editor and try again.' : 'The template could not be saved.' }
  }
  return { success: true as const, template: { key, name: label, layout, version: data.updated_at as string | null } }
}
