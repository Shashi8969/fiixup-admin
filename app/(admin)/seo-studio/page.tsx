'use client'
// app/(admin)/seo-studio/page.tsx
// One-page Unified SEO Studio: inspect, filter, inline-edit, live-SERP preview,
// AI-optimize, and save+revalidate meta tags across ALL posts, services, cities,
// areas, category pages, global pages, and location services without tab-hopping.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { clsx } from 'clsx'
import {
  CheckCircle2, ExternalLink, Loader2, RefreshCw, Save,
  Search, Sparkles, Wand2, AlertTriangle,
} from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { SerpPreviewCard } from '@/components/seo/SeoMetaPanel'
import { saveUnifiedSeoRow, type SeoEntityKind } from '@/lib/studio-actions'

type UnifiedRow = {
  uid: string
  kind: SeoEntityKind
  id: string
  name: string
  urlPath: string
  editorHref: string
  city?: string
  meta_title: string
  meta_description: string
  meta_keywords: string
  og_image_url: string
  is_active: boolean
}

const KIND_TABS: Array<{ id: 'all' | SeoEntityKind; label: string }> = [
  { id: 'all', label: 'All Pages' },
  { id: 'post', label: 'Blog Posts' },
  { id: 'service', label: 'Services' },
  { id: 'city', label: 'Cities' },
  { id: 'area', label: 'Areas' },
  { id: 'city_service_page', label: 'Categories' },
  { id: 'location_service', label: 'Location Svcs' },
  { id: 'global_service_page', label: 'Global Pages' },
]

const KIND_LABEL: Record<SeoEntityKind, string> = {
  post: 'Blog',
  service: 'Service',
  city: 'City',
  area: 'Area',
  city_service_page: 'Category',
  location_service: 'Loc. Svc',
  global_service_page: 'Global',
}

function hasIssue(row: UnifiedRow): { missing: boolean; titleOver: boolean; descOver: boolean; guardrail: boolean } {
  const t = row.meta_title.trim()
  const d = row.meta_description.trim()
  const text = `${t} ${d}`
  return {
    missing: !t || !d,
    titleOver: t.length > 60 || (t.length > 0 && t.length < 35),
    descOver: d.length > 160 || (d.length > 0 && d.length < 95),
    guardrail: /30[\s-]*day/i.test(text) || /₹\s*(?:99|149|199|249|349|449|499|899|999)\b/.test(text) || /8722777367/.test(text),
  }
}

export default function SeoStudioPage() {
  const sb = getBrowserClient()
  const [rows, setRows] = useState<UnifiedRow[]>([])
  const [loading, setLoading] = useState(true)
  const [kindFilter, setKindFilter] = useState<'all' | SeoEntityKind>('all')
  const [issueFilter, setIssueFilter] = useState<'all' | 'missing' | 'length' | 'guardrail' | 'dup'>('all')
  const [query, setQuery] = useState('')
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Partial<UnifiedRow>>>({})
  const [savingUid, setSavingUid] = useState<string | null>(null)
  const [aiUid, setAiUid] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [posts, services, cities, areas, csp, ls, gsp] = await Promise.all([
      sb.from('posts').select('id,slug,title,meta_title,meta_description,meta_keywords,image,status'),
      sb.from('services').select('id,slug,title,meta_title,meta_description,meta_keywords,og_image_url'),
      sb.from('cities').select('id,slug,name,meta_title,meta_description,meta_keywords,og_image_url,is_active'),
      sb.from('areas').select('id,city_slug,slug,name,meta_title,meta_description,meta_keywords,is_active'),
      sb.from('city_service_pages').select('id,city_slug,category_slug,meta_title,meta_description,meta_keywords,og_image_url,is_active'),
      sb.from('location_services').select('id,city_slug,area_slug,service_slug,service_name,meta_title,meta_description,meta_keywords,og_image_url,is_active'),
      sb.from('global_service_pages').select('id,service_slug,service_name,meta_title,meta_description,meta_keywords,og_image_url,is_active'),
    ])

    const list: UnifiedRow[] = []
    for (const r of posts.data ?? []) {
      list.push({
        uid: `post:${r.id}`, kind: 'post', id: String(r.id),
        name: String(r.title || r.slug), urlPath: `/blog/${r.slug}`, editorHref: `/posts/${r.slug}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.image ?? ''),
        is_active: r.status !== 'archived',
      })
    }
    for (const r of services.data ?? []) {
      list.push({
        uid: `service:${r.id}`, kind: 'service', id: String(r.id),
        name: String(r.title || r.slug), urlPath: `/services/${r.slug}`, editorHref: `/services/${r.slug}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.og_image_url ?? ''),
        is_active: true,
      })
    }
    for (const r of cities.data ?? []) {
      list.push({
        uid: `city:${r.id}`, kind: 'city', id: String(r.id),
        name: String(r.name || r.slug), city: String(r.name || r.slug),
        urlPath: `/${r.slug}`, editorHref: `/cities/${r.slug}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.og_image_url ?? ''),
        is_active: r.is_active !== false,
      })
    }
    for (const r of areas.data ?? []) {
      list.push({
        uid: `area:${r.id}`, kind: 'area', id: String(r.id),
        name: `${r.name} (${r.city_slug})`, city: String(r.city_slug),
        urlPath: `/${r.city_slug}/${r.slug}`, editorHref: `/areas/${r.id}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: '',
        is_active: r.is_active !== false,
      })
    }
    for (const r of csp.data ?? []) {
      list.push({
        uid: `csp:${r.id}`, kind: 'city_service_page', id: String(r.id),
        name: `${r.city_slug} / ${r.category_slug}`, city: String(r.city_slug),
        urlPath: `/${r.city_slug}/services/${r.category_slug}`, editorHref: `/city-service-pages/${r.id}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.og_image_url ?? ''),
        is_active: r.is_active !== false,
      })
    }
    for (const r of ls.data ?? []) {
      const path = r.area_slug ? `/${r.city_slug}/${r.area_slug}/${r.service_slug}` : `/${r.city_slug}/${r.service_slug}`
      list.push({
        uid: `ls:${r.id}`, kind: 'location_service', id: String(r.id),
        name: String(r.service_name || r.service_slug), city: String(r.city_slug),
        urlPath: path, editorHref: `/location-services/${r.id}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.og_image_url ?? ''),
        is_active: r.is_active !== false,
      })
    }
    for (const r of gsp.data ?? []) {
      list.push({
        uid: `gsp:${r.id}`, kind: 'global_service_page', id: String(r.id),
        name: String(r.service_name || r.service_slug),
        urlPath: `/${r.service_slug}`, editorHref: `/global-service-pages/${r.id}`,
        meta_title: String(r.meta_title ?? ''), meta_description: String(r.meta_description ?? ''),
        meta_keywords: String(r.meta_keywords ?? ''), og_image_url: String(r.og_image_url ?? ''),
        is_active: r.is_active !== false,
      })
    }

    setRows(list)
    if (!selectedUid && list[0]) setSelectedUid(list[0].uid)
    setLoading(false)
  }, [sb, selectedUid])

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const dupTitles = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of rows) {
      const t = r.meta_title.trim().toLowerCase()
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1)
    }
    return counts
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false
      if (q && !`${r.name} ${r.urlPath} ${r.meta_title} ${r.meta_description}`.toLowerCase().includes(q)) return false
      const iss = hasIssue(r)
      if (issueFilter === 'missing') return iss.missing
      if (issueFilter === 'length') return iss.titleOver || iss.descOver
      if (issueFilter === 'guardrail') return iss.guardrail
      if (issueFilter === 'dup') return (dupTitles.get(r.meta_title.trim().toLowerCase()) ?? 0) > 1
      return true
    })
  }, [rows, kindFilter, issueFilter, query, dupTitles])

  const selected = useMemo(() => {
    const base = rows.find((r) => r.uid === selectedUid) ?? filtered[0] ?? null
    if (!base) return null
    return { ...base, ...(drafts[base.uid] ?? {}) }
  }, [rows, selectedUid, filtered, drafts])

  const updateDraft = (uid: string, patch: Partial<UnifiedRow>) => {
    setDrafts((prev) => ({ ...prev, [uid]: { ...prev[uid], ...patch } }))
  }

  const saveSelected = async () => {
    if (!selected) return
    setSavingUid(selected.uid)
    const res = await saveUnifiedSeoRow(selected.kind, selected.id, selected.urlPath, {
      meta_title: selected.meta_title,
      meta_description: selected.meta_description,
      meta_keywords: selected.meta_keywords,
      og_image_url: selected.og_image_url || undefined,
    })
    setSavingUid(null)
    if (!res.success) { showToast('error', res.error); return }
    showToast('success', res.message)
    setRows((prev) => prev.map((r) => (r.uid === selected.uid ? selected : r)))
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[selected.uid]
      return next
    })
  }

  const aiOptimizeSelected = async () => {
    if (!selected) return
    setAiUid(selected.uid)
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'seo_meta',
          input: {
            topic: selected.name,
            city: selected.city ?? '',
            urlPath: selected.urlPath,
            kind: KIND_LABEL[selected.kind],
            current: selected.meta_description,
          },
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'AI failed')
      const d = json.data as Record<string, unknown>
      updateDraft(selected.uid, {
        meta_title: String(d.meta_title ?? selected.meta_title),
        meta_description: String(d.meta_description ?? selected.meta_description),
        meta_keywords: String(d.meta_keywords ?? selected.meta_keywords),
      })
      showToast('success', `AI meta ready (${json.provider}) — review preview & click Save.`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AI error')
    } finally {
      setAiUid(null)
    }
  }

  const stats = useMemo(() => {
    let missing = 0, len = 0, guard = 0, dup = 0
    for (const r of rows) {
      const iss = hasIssue(r)
      if (iss.missing) missing += 1
      if (iss.titleOver || iss.descOver) len += 1
      if (iss.guardrail) guard += 1
      if ((dupTitles.get(r.meta_title.trim().toLowerCase()) ?? 0) > 1) dup += 1
    }
    return { total: rows.length, missing, len, guard, dup }
  }, [rows, dupTitles])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
            <Wand2 className="w-6 h-6 text-blue-400" /> Unified SEO Studio
          </h1>
          <p className="text-xs text-[#94a3b8] mt-1">
            Edit SEO tags, check live Google SERP previews, run AI optimizations &amp; clear cache for <strong>{stats.total}</strong> pages — all on one screen.
          </p>
        </div>
        <button type="button" onClick={load} className="admin-btn-secondary text-xs">
          <RefreshCw className="w-3.5 h-3.5" /> Reload All
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex gap-1 overflow-x-auto bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1">
          {KIND_TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setKindFilter(t.id)}
              className={clsx('px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap', kindFilter === t.id ? 'tab-active' : 'tab-inactive')}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {([
            ['all', `All (${stats.total})`],
            ['missing', `Missing (${stats.missing})`],
            ['length', `Length (${stats.len})`],
            ['dup', `Duplicates (${stats.dup})`],
            ['guardrail', `Guardrail (${stats.guard})`],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setIssueFilter(id)}
              className={clsx('px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors',
                issueFilter === id ? 'bg-amber-500/20 border-amber-500/40 text-amber-200' : 'bg-[#1a1d27] border-[#2a2d3e] text-[#94a3b8] hover:text-white')}>
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6b7280]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search URL, title, or city…" className="admin-input pl-8 py-1.5 text-xs" />
        </div>
      </div>

      {loading ? (
        <div className="admin-card p-12 flex items-center justify-center"><Loader2 className="w-7 h-7 animate-spin text-blue-400" /></div>
      ) : (
        <div className="grid xl:grid-cols-[1.05fr_0.95fr] gap-4 items-start">
          {/* Left: Compact Selector Table */}
          <div className="admin-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#2a2d3e] bg-[#111827] flex items-center justify-between text-xs text-[#94a3b8]">
              <span>Showing {filtered.length} page(s)</span>
              <span>Click any row to edit →</span>
            </div>
            <div className="max-h-[70vh] overflow-y-auto divide-y divide-[#2a2d3e]">
              {filtered.map((r) => {
                const eff = { ...r, ...(drafts[r.uid] ?? {}) }
                const iss = hasIssue(eff)
                const isDup = (dupTitles.get(eff.meta_title.trim().toLowerCase()) ?? 0) > 1
                const dirty = Boolean(drafts[r.uid])
                const active = selected?.uid === r.uid
                return (
                  <button
                    key={r.uid}
                    type="button"
                    onClick={() => setSelectedUid(r.uid)}
                    className={clsx('w-full text-left px-4 py-3 flex items-start gap-3 transition-colors',
                      active ? 'bg-blue-600/15 border-l-2 border-l-blue-500' : 'hover:bg-[#1e2133]')}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#2a2d3e] text-[#cbd5e1]">{KIND_LABEL[r.kind]}</span>
                        <p className="text-xs font-semibold text-white truncate">{eff.name}</p>
                        {dirty && <span className="text-[10px] text-blue-300 font-bold">● Unsaved</span>}
                      </div>
                      <p className="text-[11px] font-mono text-[#6b7280] truncate mt-0.5">{eff.urlPath}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                        <span className={clsx('px-1.5 py-0.5 rounded', eff.meta_title.length >= 40 && eff.meta_title.length <= 60 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-300')}>
                          T: {eff.meta_title.length}/60
                        </span>
                        <span className={clsx('px-1.5 py-0.5 rounded', eff.meta_description.length >= 120 && eff.meta_description.length <= 160 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-300')}>
                          D: {eff.meta_description.length}/160
                        </span>
                        {iss.missing && <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-300">Missing</span>}
                        {iss.guardrail && <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 inline-flex items-center gap-0.5"><AlertTriangle className="w-2.5 h-2.5" /> Policy</span>}
                        {isDup && <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">Duplicate</span>}
                      </div>
                    </div>
                  </button>
                )
              })}
              {filtered.length === 0 && <p className="p-8 text-center text-xs text-[#6b7280]">No pages match your filters.</p>}
            </div>
          </div>

          {/* Right: Inline Visual Editor + Live SERP Preview */}
          {selected && (
            <div className="space-y-4 sticky top-4">
              <div className="admin-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-blue-300">{KIND_LABEL[selected.kind]}</span>
                    <h2 className="text-base font-bold text-white truncate">{selected.name}</h2>
                    <p className="text-xs font-mono text-[#6b7280]">{selected.urlPath}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={selected.editorHref} className="admin-btn-secondary text-xs py-1.5 px-3">
                      Full Editor <ExternalLink className="w-3 h-3" />
                    </Link>
                    <button type="button" onClick={aiOptimizeSelected} disabled={aiUid === selected.uid} className="admin-btn-secondary text-xs py-1.5 px-3">
                      {aiUid === selected.uid ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-400" />}
                      AI Optimize
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="admin-label mb-0">Meta Title</label>
                    <span className={clsx('text-[11px] font-semibold', selected.meta_title.length >= 45 && selected.meta_title.length <= 60 ? 'text-emerald-400' : 'text-amber-300')}>
                      {selected.meta_title.length}/60
                    </span>
                  </div>
                  <input
                    value={selected.meta_title}
                    onChange={(e) => updateDraft(selected.uid, { meta_title: e.target.value })}
                    className="admin-input text-sm"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="admin-label mb-0">Meta Description</label>
                    <span className={clsx('text-[11px] font-semibold', selected.meta_description.length >= 125 && selected.meta_description.length <= 160 ? 'text-emerald-400' : 'text-amber-300')}>
                      {selected.meta_description.length}/160
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={selected.meta_description}
                    onChange={(e) => updateDraft(selected.uid, { meta_description: e.target.value })}
                    className="admin-textarea text-sm"
                  />
                </div>

                <div>
                  <label className="admin-label">Meta Keywords</label>
                  <input
                    value={selected.meta_keywords}
                    onChange={(e) => updateDraft(selected.uid, { meta_keywords: e.target.value })}
                    className="admin-input text-xs"
                  />
                </div>

                {selected.kind !== 'area' && (
                  <div>
                    <label className="admin-label">{selected.kind === 'post' ? 'Cover / OG Image URL' : 'OG Image URL'}</label>
                    <input
                      value={selected.og_image_url}
                      onChange={(e) => updateDraft(selected.uid, { og_image_url: e.target.value })}
                      className="admin-input text-xs font-mono"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#2a2d3e]">
                  <span className="text-[11px] text-[#6b7280] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Auto-rebuilds seo_pages &amp; clears live cache
                  </span>
                  <button
                    type="button"
                    onClick={saveSelected}
                    disabled={savingUid === selected.uid}
                    className="admin-btn-primary text-xs"
                  >
                    {savingUid === selected.uid ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save &amp; Publish SEO
                  </button>
                </div>
              </div>

              <SerpPreviewCard title={selected.meta_title} description={selected.meta_description} urlPath={selected.urlPath} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
