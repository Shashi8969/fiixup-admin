'use client'
// components/media/MediaSeoHubTabs.tsx
// Central Image SEO Bulk Sheet, Usage Map & Auto-Sync, Batch Format Optimizer (WebP/AVIF), and Image Sitemap XML exporter.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { clsx } from 'clsx'
import {
  AlertTriangle, CheckCircle2, Download, ExternalLink, Link2, Loader2,
  RefreshCw, Save, Sparkles, Zap,
} from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { formatSize } from '@/utils/media/formatSize'
import {
  IMAGE_PRESETS,
  cleanSeoFileName,
  fetchAndOptimizeFromUrl,
  supportsAvifEncoding,
  type ImageOutputFormat,
} from '@/utils/media/imageOptimizer'
import {
  replaceMediaAssetRecord,
  saveMediaSeoRow,
  syncAllMediaSeo,
  syncImageSeoEverywhere,
  type MediaUsageMap,
} from '@/lib/studio-actions'
import type { MediaItem } from '@/components/media/types'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const BUCKET_PUBLIC_URL = `${SUPABASE_URL}/storage/v1/object/public/images`

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

// ── 1. BULK IMAGE SEO SHEET ──────────────────────────────────────────────────

export function MediaSeoBulkSheet({
  items,
  usageMap,
  onReload,
}: {
  items: MediaItem[]
  usageMap: MediaUsageMap
  onReload: () => Promise<void>
}) {
  const [filter, setFilter] = useState<'all' | 'missing_alt' | 'missing_meta' | 'non_webp'>('all')
  const [drafts, setDrafts] = useState<Record<string, Partial<MediaItem>>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [aiId, setAiId] = useState<string | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'missing_alt') return !String(item.alt_text ?? '').trim()
      if (filter === 'missing_meta') return !String(item.meta_title ?? '').trim() || !String(item.meta_description ?? '').trim()
      if (filter === 'non_webp') return !['image/webp', 'image/avif', 'image/svg+xml'].includes(String(item.mime_type ?? ''))
      return true
    })
  }, [items, filter])

  const getVal = (item: MediaItem, key: 'alt_text' | 'title' | 'caption' | 'meta_title' | 'meta_description') => {
    const d = drafts[item.id]
    if (d && key in d) return String(d[key] ?? '')
    return String(item[key] ?? '')
  }

  const updateDraft = (id: string, patch: Partial<MediaItem>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const saveRow = async (item: MediaItem, andSync = false) => {
    const d = drafts[item.id] ?? {}
    setSavingId(item.id)
    const patch = {
      title: String(d.title ?? item.title ?? '').trim(),
      alt_text: String(d.alt_text ?? item.alt_text ?? '').trim(),
      caption: String(d.caption ?? item.caption ?? '').trim(),
      meta_title: String(d.meta_title ?? item.meta_title ?? '').trim(),
      meta_description: String(d.meta_description ?? item.meta_description ?? '').trim(),
      tags: Array.isArray(d.tags) ? d.tags : item.tags ?? [],
    }
    const res = await saveMediaSeoRow(item.id, patch)
    setSavingId(null)
    if (!res.success) { showToast('error', res.error); return }
    if (andSync) {
      setSyncingId(item.id)
      const sRes = await syncImageSeoEverywhere(item.id)
      setSyncingId(null)
      if (!sRes.success) showToast('error', sRes.error)
      else showToast('success', sRes.message)
    } else {
      showToast('success', `Saved ${item.file_name}`)
    }
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[item.id]
      return next
    })
    await onReload()
  }

  const aiFillOne = async (item: MediaItem) => {
    setAiId(item.id)
    try {
      const usage = usageMap[item.public_url]
      const context = usage?.targets[0]?.label ?? ''
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'image_seo',
          input: { fileName: item.file_name, folder: item.folder, context },
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'AI generation failed')
      const d = json.data as Record<string, unknown>
      updateDraft(item.id, {
        title: String(d.title ?? item.title ?? ''),
        alt_text: String(d.alt_text ?? ''),
        caption: String(d.caption ?? ''),
        meta_title: String(d.meta_title ?? ''),
        meta_description: String(d.meta_description ?? ''),
        tags: Array.isArray(d.tags) ? (d.tags as string[]) : item.tags ?? [],
      })
      showToast('success', `AI draft ready (${json.provider}) — click Save & Sync.`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AI failed')
    } finally {
      setAiId(null)
    }
  }

  const aiFillMissingAlt = async () => {
    const targets = items.filter((i) => !String(i.alt_text ?? '').trim())
    if (!targets.length) { showToast('success', 'All images already have alt text!'); return }
    setBatchBusy(true)
    let done = 0
    for (const item of targets) {
      try {
        const usage = usageMap[item.public_url]
        const res = await fetch('/api/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'image_seo',
            input: { fileName: item.file_name, folder: item.folder, context: usage?.targets[0]?.label ?? '' },
          }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) continue
        const d = json.data as Record<string, unknown>
        const saved = await saveMediaSeoRow(item.id, {
          title: item.title || String(d.title ?? ''),
          alt_text: String(d.alt_text ?? ''),
          caption: item.caption || String(d.caption ?? ''),
          meta_title: item.meta_title || String(d.meta_title ?? ''),
          meta_description: item.meta_description || String(d.meta_description ?? ''),
          tags: item.tags?.length ? item.tags : (Array.isArray(d.tags) ? (d.tags as string[]) : []),
        })
        if (saved.success) done += 1
      } catch { /* continue batch */ }
    }
    const syncRes = await syncAllMediaSeo()
    setBatchBusy(false)
    showToast('success', `Filled ${done}/${targets.length} missing alt texts. ${syncRes.success ? syncRes.message : ''}`)
    await onReload()
  }

  const runSyncAll = async () => {
    setBatchBusy(true)
    const res = await syncAllMediaSeo()
    setBatchBusy(false)
    if (!res.success) showToast('error', res.error)
    else showToast('success', res.message)
  }

  const missingAltCount = items.filter((i) => !String(i.alt_text ?? '').trim()).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1">
          {([
            ['all', `All (${items.length})`],
            ['missing_alt', `Missing Alt (${missingAltCount})`],
            ['missing_meta', 'Missing Meta'],
            ['non_webp', 'Non-WebP/AVIF'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={clsx('px-3 py-1.5 rounded-lg text-xs font-medium transition-all', filter === id ? 'tab-active' : 'tab-inactive')}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={batchBusy || missingAltCount === 0} onClick={aiFillMissingAlt} className="admin-btn-secondary text-xs disabled:opacity-50">
            {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-400" />}
            AI Fill Missing Alt ({missingAltCount}) &amp; Sync
          </button>
          <button type="button" disabled={batchBusy} onClick={runSyncAll} className="admin-btn-primary text-xs disabled:opacity-50">
            {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sync All to Site
          </button>
        </div>
      </div>

      <p className="text-xs text-[#94a3b8]">
        Edit Alt Text, Title, Caption, and Meta once here — clicking <strong className="text-white">Save &amp; Sync</strong> automatically pushes updates to every Blog, Service, City, Area, Location Service, Global Page, and Gallery record using that image URL.
      </p>

      <div className="admin-card overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="border-b border-[#2a2d3e] bg-[#111827] text-[#94a3b8] uppercase tracking-wider">
            <tr>
              <th className="p-3 w-48">Image</th>
              <th className="p-3">Alt Text (Google Images)</th>
              <th className="p-3 w-52">Title &amp; Caption</th>
              <th className="p-3 w-56">Meta Title / Description</th>
              <th className="p-3 w-24 text-center">Used</th>
              <th className="p-3 w-44 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2a2d3e]">
            {filtered.map((item) => {
              const dirty = Boolean(drafts[item.id])
              const usage = usageMap[item.public_url]
              const hasAlt = Boolean(getVal(item, 'alt_text').trim())
              return (
                <tr key={item.id} className="hover:bg-[#1e2133]/50 align-top">
                  <td className="p-3">
                    <div className="flex items-start gap-2.5">
                      <img src={item.public_url} alt={item.alt_text ?? ''} className="w-12 h-12 rounded-lg object-cover bg-[#0f1117] border border-[#2a2d3e] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] text-[#e2e8f0] break-all leading-tight">{item.file_name}</p>
                        <p className="text-[10px] text-[#6b7280] mt-1">{item.folder} · {formatSize(item.file_size)}</p>
                        <span className={clsx('inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded font-medium',
                          ['image/webp', 'image/avif'].includes(String(item.mime_type))
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-amber-500/10 text-amber-300'
                        )}>
                          {(item.mime_type ?? 'unknown').replace('image/', '').toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <textarea
                      rows={2}
                      value={getVal(item, 'alt_text')}
                      onChange={(e) => updateDraft(item.id, { alt_text: e.target.value })}
                      placeholder="Describe what's in the image naturally…"
                      className={clsx('admin-textarea text-xs', !hasAlt && 'border-amber-500/50')}
                    />
                    <p className="text-[10px] text-[#6b7280] mt-1">{getVal(item, 'alt_text').length}/125 chars</p>
                  </td>
                  <td className="p-3 space-y-1.5">
                    <input
                      type="text"
                      value={getVal(item, 'title')}
                      onChange={(e) => updateDraft(item.id, { title: e.target.value })}
                      placeholder="Title"
                      className="admin-input text-xs py-1.5"
                    />
                    <input
                      type="text"
                      value={getVal(item, 'caption')}
                      onChange={(e) => updateDraft(item.id, { caption: e.target.value })}
                      placeholder="Caption"
                      className="admin-input text-xs py-1.5"
                    />
                  </td>
                  <td className="p-3 space-y-1.5">
                    <input
                      type="text"
                      value={getVal(item, 'meta_title')}
                      onChange={(e) => updateDraft(item.id, { meta_title: e.target.value })}
                      placeholder="Meta title (≤60)"
                      className="admin-input text-xs py-1.5"
                    />
                    <input
                      type="text"
                      value={getVal(item, 'meta_description')}
                      onChange={(e) => updateDraft(item.id, { meta_description: e.target.value })}
                      placeholder="Meta desc (≤155)"
                      className="admin-input text-xs py-1.5"
                    />
                  </td>
                  <td className="p-3 text-center">
                    <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                      (usage?.count ?? 0) > 0 ? 'bg-blue-500/10 text-blue-300' : 'bg-[#2a2d3e] text-[#6b7280]'
                    )}>
                      <Link2 className="w-3 h-3" /> {usage?.count ?? 0}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-col gap-1.5 items-end">
                      <button
                        type="button"
                        onClick={() => aiFillOne(item)}
                        disabled={aiId === item.id}
                        className="admin-btn-secondary text-[11px] py-1 px-2.5 w-full justify-center"
                      >
                        {aiId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-amber-400" />}
                        AI Fill
                      </button>
                      <button
                        type="button"
                        onClick={() => saveRow(item, true)}
                        disabled={savingId === item.id || syncingId === item.id}
                        className={clsx('text-[11px] py-1 px-2.5 w-full justify-center rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors',
                          dirty ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-[#2a2d3e] hover:bg-[#323548] text-[#cbd5e1]'
                        )}
                      >
                        {(savingId === item.id || syncingId === item.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        {dirty ? 'Save & Sync' : 'Sync'}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#6b7280]">No images match this filter.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── 2. USAGE MAP & ORPHAN DETECTOR ───────────────────────────────────────────

export function MediaUsagePanel({
  items,
  usageMap,
  onSyncOne,
}: {
  items: MediaItem[]
  usageMap: MediaUsageMap
  onSyncOne: (id: string) => Promise<void>
}) {
  const [onlyOrphans, setOnlyOrphans] = useState(false)
  const [syncingId, setSyncingId] = useState<string | null>(null)

  const list = useMemo(() => {
    return items
      .filter((i) => !onlyOrphans || !(usageMap[i.public_url]?.count))
      .sort((a, b) => (usageMap[b.public_url]?.count ?? 0) - (usageMap[a.public_url]?.count ?? 0))
  }, [items, usageMap, onlyOrphans])

  const orphanCount = items.filter((i) => !(usageMap[i.public_url]?.count)).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#94a3b8]">
          Showing <strong className="text-white">{list.length}</strong> images ·{' '}
          <strong className="text-amber-300">{orphanCount}</strong> currently unused (orphaned)
        </p>
        <button
          type="button"
          onClick={() => setOnlyOrphans((v) => !v)}
          className={clsx('text-xs px-3 py-1.5 rounded-lg border font-semibold transition-colors',
            onlyOrphans ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-[#1a1d27] border-[#2a2d3e] text-[#94a3b8]'
          )}
        >
          {onlyOrphans ? 'Showing Unused Only' : `Show Unused Only (${orphanCount})`}
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        {list.map((item) => {
          const entry = usageMap[item.public_url]
          return (
            <div key={item.id} className="admin-card p-4 flex gap-3">
              <img src={item.public_url} alt={item.alt_text ?? ''} className="w-16 h-16 rounded-lg object-cover bg-[#0f1117] border border-[#2a2d3e] shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{item.title || item.file_name}</p>
                    <p className="text-[11px] text-[#6b7280] font-mono truncate">{item.file_name}</p>
                  </div>
                  {(entry?.count ?? 0) > 0 && (
                    <button
                      type="button"
                      disabled={syncingId === item.id}
                      onClick={async () => {
                        setSyncingId(item.id)
                        await onSyncOne(item.id)
                        setSyncingId(null)
                      }}
                      className="admin-btn-secondary text-[10px] py-1 px-2 shrink-0"
                    >
                      {syncingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                      Sync
                    </button>
                  )}
                </div>

                {!entry || entry.count === 0 ? (
                  <p className="text-[11px] text-amber-400/90 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Not linked to any page slot yet
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {entry.targets.map((t, idx) => (
                      <Link
                        key={`${t.table}-${t.href}-${idx}`}
                        href={t.href}
                        className="inline-flex items-center gap-1 text-[10px] bg-[#0f1117] border border-[#2a2d3e] hover:border-blue-500/40 text-[#cbd5e1] px-2 py-0.5 rounded-md"
                      >
                        {t.label}
                        <ExternalLink className="w-2.5 h-2.5 text-[#6b7280]" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── 3. BATCH OPTIMIZER & IMAGE SITEMAP XML ───────────────────────────────────

export function MediaOptimizerPanel({
  items,
  usageMap,
  onReload,
}: {
  items: MediaItem[]
  usageMap: MediaUsageMap
  onReload: () => Promise<void>
}) {
  const sb = getBrowserClient()
  const [format, setFormat] = useState<ImageOutputFormat>('webp')
  const [presetId, setPresetId] = useState<string>('blog')
  const [quality, setQuality] = useState(80)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)

  const avifReady = typeof window !== 'undefined' ? supportsAvifEncoding() : false
  const preset = IMAGE_PRESETS.find((p) => p.id === presetId) ?? IMAGE_PRESETS[0]

  const candidates = useMemo(() => {
    return items.filter((item) => {
      const mime = String(item.mime_type ?? '')
      if (mime.includes('svg') || mime.includes('gif')) return false
      const nonModern = !['image/webp', 'image/avif'].includes(mime)
      const large = (item.file_size ?? 0) > 150 * 1024
      return nonModern || large
    })
  }, [items])

  const convertOne = async (item: MediaItem) => {
    setBusyId(item.id)
    try {
      const optimized = await fetchAndOptimizeFromUrl(item.public_url, item.file_name, {
        enabled: true,
        format,
        quality,
        maxWidth: preset.maxWidth,
        maxHeight: preset.maxHeight,
        coverCrop: preset.coverCrop,
        seoFileName: cleanSeoFileName(item.file_name),
      })

      const folder = item.folder || 'general'
      let newPath = `${folder}/${optimized.fileName}`
      if (newPath === item.storage_path) {
        newPath = `${folder}/${cleanSeoFileName(item.file_name)}-opt.${optimized.fileName.split('.').pop()}`
      }

      const { error: upErr } = await sb.storage
        .from('images')
        .upload(newPath, optimized.file, { cacheControl: '31536000', upsert: true })
      if (upErr) throw new Error(upErr.message)

      const newUrl = `${BUCKET_PUBLIC_URL}/${newPath}`
      const res = await replaceMediaAssetRecord({
        mediaId: item.id,
        oldPath: item.storage_path,
        oldUrl: item.public_url,
        newPath,
        newUrl,
        newFileName: newPath.split('/').pop() ?? optimized.fileName,
        mimeType: optimized.mimeType,
        fileSize: optimized.finalSize,
        width: optimized.width,
        height: optimized.height,
      })
      if (!res.success) throw new Error(res.error)

      const avifNote = optimized.fallbackFromAvif ? ' (browser encoded WebP fallback)' : ''
      showToast('success', `${item.file_name}: ${formatSize(item.file_size)} → ${formatSize(optimized.finalSize)} (-${optimized.savedPct}%)${avifNote}. ${res.message}`)
      await onReload()
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Optimization failed')
    } finally {
      setBusyId(null)
    }
  }

  const convertAllNonModern = async () => {
    const targets = items.filter((i) => !['image/webp', 'image/avif', 'image/svg+xml', 'image/gif'].includes(String(i.mime_type ?? '')))
    if (!targets.length) { showToast('success', 'All images are already WebP/AVIF.'); return }
    setBatchBusy(true)
    for (const t of targets) {
      await convertOne(t)
    }
    setBatchBusy(false)
  }

  const downloadImageSitemap = () => {
    const urlNodes = items.map((item) => {
      const firstHref = usageMap[item.public_url]?.targets[0]?.href ?? '/'
      const locPath = firstHref.startsWith('/posts/')
        ? firstHref.replace('/posts/', '/blog/')
        : firstHref.startsWith('/cities/')
          ? firstHref.replace('/cities/', '/')
          : firstHref.startsWith('/services/')
            ? firstHref
            : '/'
      const title = item.title || item.file_name
      const caption = item.caption || item.alt_text || title
      return `  <url>
    <loc>https://fiixup.in${escapeXml(locPath)}</loc>
    <image:image>
      <image:loc>${escapeXml(item.public_url)}</image:loc>
      <image:title>${escapeXml(title)}</image:title>
      <image:caption>${escapeXml(caption)}</image:caption>
    </image:image>
  </url>`
    }).join('\n')

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urlNodes}\n</urlset>`
    const blob = new Blob([xml], { type: 'application/xml' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'fiixup-image-sitemap.xml'
    a.click()
    URL.revokeObjectURL(a.href)
    showToast('success', `Exported ${items.length} images to fiixup-image-sitemap.xml`)
  }

  const nonModernCount = items.filter((i) => !['image/webp', 'image/avif', 'image/svg+xml', 'image/gif'].includes(String(i.mime_type ?? ''))).length

  return (
    <div className="space-y-5">
      <div className="admin-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="admin-section-title flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" /> Auto-Compressor &amp; Format Converter
            </h2>
            <p className="text-xs text-[#94a3b8] mt-1">
              Converts existing images and rewrites URLs across every referencing table automatically.
              {format === 'avif' && !avifReady && (
                <span className="text-amber-300 ml-1">This browser falls back to WebP for Canvas AVIF export.</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={downloadImageSitemap} className="admin-btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" /> Export Image Sitemap XML
            </button>
            <button type="button" disabled={batchBusy || nonModernCount === 0} onClick={convertAllNonModern} className="admin-btn-primary text-xs disabled:opacity-50">
              {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              Convert All Non-WebP ({nonModernCount})
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 pt-2 border-t border-[#2a2d3e]">
          <div>
            <label className="admin-label">Output Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value as ImageOutputFormat)} className="admin-input text-xs">
              <option value="webp">WebP (Recommended — best compatibility)</option>
              <option value="avif">AVIF (Smallest — falls back to WebP if unsupported)</option>
              <option value="jpeg">JPEG (Legacy compatibility)</option>
              <option value="png">PNG (Lossless / graphics)</option>
            </select>
          </div>
          <div>
            <label className="admin-label">SEO Size Preset</label>
            <select
              value={presetId}
              onChange={(e) => {
                setPresetId(e.target.value)
                const next = IMAGE_PRESETS.find((p) => p.id === e.target.value)
                if (next) setQuality(next.quality)
              }}
              className="admin-input text-xs"
            >
              {IMAGE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label} — {p.description}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-label">Quality: <span className="text-white">{quality}%</span></label>
            <input type="range" min={50} max={95} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-2 accent-amber-400" />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#94a3b8] uppercase tracking-wider">
          Candidates to Optimize ({candidates.length} non-WebP or &gt;150 KB)
        </p>
        {candidates.length === 0 ? (
          <div className="admin-card p-8 text-center text-emerald-400 text-sm flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Every image in your library is already modern WebP/AVIF and under 150 KB!
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {candidates.map((item) => (
              <div key={item.id} className="admin-card p-3.5 flex items-center gap-3">
                <img src={item.public_url} alt={item.alt_text ?? ''} className="w-14 h-14 rounded-lg object-cover bg-[#0f1117] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{item.file_name}</p>
                  <p className="text-[11px] text-[#6b7280] mt-0.5">
                    {(item.mime_type ?? '').replace('image/', '').toUpperCase()} · {formatSize(item.file_size)}
                    {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                  </p>
                  <p className="text-[10px] text-blue-300 mt-0.5">
                    Used on {usageMap[item.public_url]?.count ?? 0} slot(s)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.id || batchBusy}
                  onClick={() => convertOne(item)}
                  className="admin-btn-primary text-xs py-1.5 px-3 shrink-0"
                >
                  {busyId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                  → {format.toUpperCase()}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
