'use client'
// app/(admin)/media/page.tsx
// Central Media & Image SEO Hub — 4 unified tabs in one workspace:
// Library (with Crop & Auto-Compress Upload) | Image SEO Bulk Sheet | Usage & Auto-Sync | Batch Optimizer & Image Sitemap

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { clsx } from 'clsx'
import {
  Crop, FolderOpen, Grid, Image as ImageIcon, Link2, List,
  Loader2, RefreshCw, Search, Table2, Upload, Zap, Check,
} from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { FOLDERS, type FolderId, type MediaItem, type UploadForm, type WebpUploadSettings } from '@/components/media/types'
import { MediaDetailsPanel } from '@/components/media/MediaDetailsPanel'
import { MediaUploadModal } from '@/components/media/MediaUploadModal'
import { ImageCropUploadModal } from '@/components/media/ImageCropUploadModal'
import { MediaOptimizerPanel, MediaSeoBulkSheet, MediaUsagePanel } from '@/components/media/MediaSeoHubTabs'
import { formatSize } from '@/utils/media/formatSize'
import { cleanFileBaseName, getFileExtension } from '@/utils/media/webpCompressor'
import {
  DEFAULT_OPTIMIZE_SETTINGS,
  optimizeImageFile,
  type ImageOutputFormat,
} from '@/utils/media/imageOptimizer'
import {
  getMediaUsageMap,
  syncImageSeoEverywhere,
  type MediaUsageMap,
} from '@/lib/studio-actions'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const BUCKET_PUBLIC_URL = `${SUPABASE_URL}/storage/v1/object/public/images`
const MAX_UPLOAD_SIZE = 52428800

type MediaTab = 'library' | 'seo' | 'usage' | 'optimize'

const MEDIA_TABS: Array<{ id: MediaTab; label: string; icon: typeof ImageIcon }> = [
  { id: 'library', label: 'Library', icon: ImageIcon },
  { id: 'seo', label: 'Image SEO Bulk Sheet', icon: Table2 },
  { id: 'usage', label: 'Usage & Auto-Sync', icon: Link2 },
  { id: 'optimize', label: 'Optimizer & Sitemap', icon: Zap },
]

function MediaLibraryInner() {
  const sb = getBrowserClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const paramTab = searchParams.get('tab') as MediaTab | null
  const [activeTab, setActiveTab] = useState<MediaTab>(
    paramTab && MEDIA_TABS.some((t) => t.id === paramTab) ? paramTab : 'library',
  )

  const [folder, setFolder] = useState<FolderId>('all')
  const [allItems, setAllItems] = useState<MediaItem[]>([])
  const [items, setItems] = useState<MediaItem[]>([])
  const [usageMap, setUsageMap] = useState<MediaUsageMap>({})
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<MediaItem | null>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [uploadFolder, setUploadFolder] = useState<string>('general')
  const [showUpload, setShowUpload] = useState(false)
  const [showCropUpload, setShowCropUpload] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [uploadForm, setUploadForm] = useState<UploadForm>({
    title: '', alt_text: '', description: '',
    meta_title: '', meta_description: '', caption: '', tags: '',
  })

  const [webpSettings, setWebpSettings] = useState<WebpUploadSettings>({
    enabled: DEFAULT_OPTIMIZE_SETTINGS.enabled,
    quality: DEFAULT_OPTIMIZE_SETTINGS.quality,
    maxWidth: DEFAULT_OPTIMIZE_SETTINGS.maxWidth,
  })
  const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>(DEFAULT_OPTIMIZE_SETTINGS.format)

  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState<Partial<MediaItem>>({})
  const [savingMeta, setSavingMeta] = useState(false)

  const switchTab = (next: MediaTab) => {
    setActiveTab(next)
    router.replace(next === 'library' ? '/media' : `/media?tab=${next}`, { scroll: false })
  }

  const fetchItems = useCallback(async () => {
    setLoading(true)
    const [mediaRes, usageRes] = await Promise.all([
      sb.from('media_library').select('*').order('created_at', { ascending: false }),
      getMediaUsageMap(),
    ])
    if (mediaRes.error) { showToast('error', mediaRes.error.message); setLoading(false); return }
    const rows = (mediaRes.data ?? []) as MediaItem[]
    setAllItems(rows)
    setItems(folder === 'all' ? rows : rows.filter((r) => r.folder === folder))
    if (usageRes.success) setUsageMap(usageRes.map)
    setLoading(false)
  }, [folder, sb])

  useEffect(() => { fetchItems() }, [fetchItems])

  const buildUniqueStoragePath = useCallback(async (fileName: string) => {
    const ext = getFileExtension(fileName, 'webp')
    const base = cleanFileBaseName(fileName)
    for (let i = 1; i <= 20; i++) {
      const finalName = i === 1 ? `${base}.${ext}` : `${base}-${i}.${ext}`
      const path = `${uploadFolder}/${finalName}`
      const { data } = await sb.from('media_library').select('id').eq('storage_path', path).maybeSingle()
      if (!data) return path
    }
    return `${uploadFolder}/${base}-${Date.now()}.${ext}`
  }, [uploadFolder, sb])

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) { showToast('error', `${file.name} is not an image`); continue }
        if (file.size > MAX_UPLOAD_SIZE) { showToast('error', `${file.name} exceeds 50MB limit`); continue }

        let prepared
        try {
          prepared = await optimizeImageFile(file, {
            enabled: webpSettings.enabled,
            format: outputFormat,
            quality: webpSettings.quality,
            maxWidth: webpSettings.maxWidth,
          })
        } catch (err) {
          showToast('error', err instanceof Error ? err.message : `Could not optimize ${file.name}`)
          continue
        }

        const path = await buildUniqueStoragePath(prepared.fileName)
        const { error: uploadError } = await sb.storage
          .from('images')
          .upload(path, prepared.file, { cacheControl: '31536000', upsert: false })
        if (uploadError) { showToast('error', uploadError.message); continue }

        const publicUrl = `${BUCKET_PUBLIC_URL}/${path}`
        const { error: dbError } = await sb.from('media_library').insert({
          storage_path: path,
          public_url: publicUrl,
          folder: uploadFolder,
          file_name: path.split('/').pop() ?? prepared.fileName,
          file_size: prepared.finalSize,
          mime_type: prepared.mimeType,
          width: prepared.width,
          height: prepared.height,
          title: uploadForm.title || prepared.fileName.replace(/\.[^/.]+$/, '').replace(/-/g, ' '),
          alt_text: uploadForm.alt_text,
          description: uploadForm.description,
          meta_title: uploadForm.meta_title,
          meta_description: uploadForm.meta_description,
          caption: uploadForm.caption,
          tags: uploadForm.tags ? uploadForm.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
          crop_mode: 'contain',
          crop_ratio: 'auto',
          focal_x: 50,
          focal_y: 50,
        })

        if (dbError) showToast('error', `Metadata error: ${dbError.message}`)
        else {
          const saving = prepared.savedPct > 0 ? ` (-${prepared.savedPct}%)` : ''
          const avifNote = prepared.fallbackFromAvif ? ' [WebP fallback]' : ''
          showToast('success', `${prepared.originalFileName} → ${path.split('/').pop()}${saving}${avifNote}`)
        }
      }
    } finally {
      setUploading(false)
      setShowUpload(false)
      setUploadForm({ title: '', alt_text: '', description: '', meta_title: '', meta_description: '', caption: '', tags: '' })
      if (fileRef.current) fileRef.current.value = ''
      fetchItems()
    }
  }

  const saveMeta = async () => {
    if (!selected) return
    setSavingMeta(true)
    const { error } = await sb.from('media_library')
      .update({ ...editForm, updated_at: new Date().toISOString() })
      .eq('id', selected.id)
    if (error) { setSavingMeta(false); showToast('error', error.message); return }
    // Auto-sync updated SEO metadata to every page slot referencing this URL!
    const syncRes = await syncImageSeoEverywhere(selected.id)
    setSavingMeta(false)
    showToast('success', syncRes.success ? `Saved! ${syncRes.message}` : 'Metadata saved')
    setEditing(false)
    setSelected((prev) => (prev ? ({ ...prev, ...editForm } as MediaItem) : null))
    fetchItems()
  }

  const syncOne = async (id: string) => {
    const res = await syncImageSeoEverywhere(id)
    if (!res.success) showToast('error', res.error)
    else showToast('success', res.message)
  }

  const deleteItem = async (target: MediaItem = selected!) => {
    if (!target) return
    if (!confirm(`Delete ${target.file_name}? Check Usage tab first to avoid broken images.`)) return
    const { error: storageErr } = await sb.storage.from('images').remove([target.storage_path])
    if (storageErr) { showToast('error', storageErr.message); return }
    const { error: dbErr } = await sb.from('media_library').delete().eq('id', target.id)
    if (dbErr) { showToast('error', dbErr.message); return }
    showToast('success', 'Image deleted')
    setSelected(null)
    fetchItems()
  }

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url)
    showToast('success', 'URL copied to clipboard')
  }

  // Library-wide SEO Health stats
  const totalCount = allItems.length
  const missingAltCount = allItems.filter((i) => !String(i.alt_text ?? '').trim()).length
  const modernCount = allItems.filter((i) => ['image/webp', 'image/avif', 'image/svg+xml'].includes(String(i.mime_type ?? ''))).length
  const oversizedCount = allItems.filter((i) => (i.file_size ?? 0) > 200 * 1024).length
  const altPct = totalCount ? Math.round(((totalCount - missingAltCount) / totalCount) * 100) : 100
  const modernPct = totalCount ? Math.round((modernCount / totalCount) * 100) : 100

  const filtered = items.filter((item) =>
    !search ||
    item.file_name.toLowerCase().includes(search.toLowerCase()) ||
    (item.title ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (item.alt_text ?? '').toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <div className="space-y-4">
      {/* Top Studio Header + Health Strip */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
            <ImageIcon className="w-6 h-6 text-blue-400" /> Media &amp; Image SEO Hub
          </h1>
          <p className="text-xs text-[#94a3b8] mt-1">
            Auto-compress (WebP/AVIF) on upload · Manage Alt/Title/Caption once · Auto-sync across every page on Fiixup.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { setUploadFolder(folder === 'all' ? 'general' : folder); setShowCropUpload(true) }}
            className="admin-btn-secondary text-xs"
          >
            <Crop className="w-3.5 h-3.5" /> Crop &amp; Upload
          </button>
          <button
            onClick={() => { setShowUpload(true); setUploadFolder(folder === 'all' ? 'general' : folder) }}
            className="admin-btn-primary text-xs"
          >
            <Upload className="w-3.5 h-3.5" /> Upload &amp; Auto-Optimize
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button type="button" onClick={() => switchTab('library')} className="admin-card p-3 text-left hover:border-blue-500/40 transition-colors">
          <p className="text-[11px] text-[#94a3b8]">Total Assets</p>
          <p className="text-xl font-extrabold text-white mt-0.5">{totalCount}</p>
        </button>
        <button type="button" onClick={() => switchTab('seo')} className="admin-card p-3 text-left hover:border-amber-500/40 transition-colors">
          <p className="text-[11px] text-[#94a3b8]">Alt Text Coverage</p>
          <p className={clsx('text-xl font-extrabold mt-0.5', altPct === 100 ? 'text-emerald-400' : 'text-amber-300')}>
            {altPct}% <span className="text-xs font-medium text-[#6b7280]">({missingAltCount} missing)</span>
          </p>
        </button>
        <button type="button" onClick={() => switchTab('optimize')} className="admin-card p-3 text-left hover:border-emerald-500/40 transition-colors">
          <p className="text-[11px] text-[#94a3b8]">WebP / AVIF Ready</p>
          <p className={clsx('text-xl font-extrabold mt-0.5', modernPct === 100 ? 'text-emerald-400' : 'text-amber-300')}>
            {modernPct}% <span className="text-xs font-medium text-[#6b7280]">({totalCount - modernCount} legacy)</span>
          </p>
        </button>
        <button type="button" onClick={() => switchTab('optimize')} className="admin-card p-3 text-left hover:border-blue-500/40 transition-colors">
          <p className="text-[11px] text-[#94a3b8]">Oversized (&gt;200 KB)</p>
          <p className={clsx('text-xl font-extrabold mt-0.5', oversizedCount === 0 ? 'text-emerald-400' : 'text-amber-300')}>
            {oversizedCount}
          </p>
        </button>
      </div>

      {/* Unified Tabs */}
      <div className="flex gap-1 overflow-x-auto bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1">
        {MEDIA_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => switchTab(id)}
            className={clsx(
              'flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold flex-shrink-0 transition-all',
              activeTab === id ? 'tab-active' : 'tab-inactive',
            )}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      {activeTab === 'seo' && (
        <MediaSeoBulkSheet items={allItems} usageMap={usageMap} onReload={fetchItems} />
      )}

      {activeTab === 'usage' && (
        <MediaUsagePanel items={allItems} usageMap={usageMap} onSyncOne={syncOne} />
      )}

      {activeTab === 'optimize' && (
        <MediaOptimizerPanel items={allItems} usageMap={usageMap} onReload={fetchItems} />
      )}

      {activeTab === 'library' && (
        <div className="flex h-[calc(100vh-290px)] min-h-[460px] admin-card overflow-hidden">
          {/* Folder sidebar */}
          <div className="w-48 flex-shrink-0 bg-[#111827] border-r border-[#1e2535] flex flex-col">
            <div className="p-3 border-b border-[#1e2535]">
              <p className="text-xs font-bold text-[#e2e8f0]">Folders</p>
            </div>
            <div className="flex-1 overflow-y-auto py-1">
              {FOLDERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => { setFolder(f.id as FolderId); setSelected(null) }}
                  className={clsx(
                    'w-full flex items-center gap-2 px-3.5 py-2 text-xs text-left transition-colors',
                    folder === f.id ? 'bg-blue-600/20 text-blue-400 font-semibold' : 'text-[#94a3b8] hover:text-white hover:bg-[#1e2535]',
                  )}
                >
                  <FolderOpen className="w-3.5 h-3.5 flex-shrink-0" />
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Center Grid/List */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-2.5 border-b border-[#1e2535] bg-[#0f1117]">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6b7280]" />
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search images or alt text…" className="admin-input pl-8 text-xs py-1.5" />
              </div>
              <span className="text-xs text-[#6b7280]">{filtered.length} images</span>
              <button onClick={fetchItems} className="admin-btn-secondary p-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <div className="flex border border-[#2a2d3e] rounded-lg overflow-hidden">
                <button onClick={() => setViewMode('grid')} className={clsx('px-2 py-1.5', viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-[#6b7280] hover:text-white')}>
                  <Grid className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setViewMode('list')} className={clsx('px-2 py-1.5', viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-[#6b7280] hover:text-white')}>
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              className={clsx('flex-1 overflow-y-auto p-4 relative', dragOver && 'ring-2 ring-blue-500 ring-inset')}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files) }}
            >
              {dragOver && (
                <div className="absolute inset-0 bg-blue-500/10 flex items-center justify-center z-10 rounded-xl border-2 border-dashed border-blue-500">
                  <p className="text-blue-400 text-sm font-semibold">Drop images here — auto-converts to {outputFormat.toUpperCase()}</p>
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center h-64">
                  <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#6b7280]">
                  <ImageIcon className="w-10 h-10 mb-2 opacity-30" />
                  <p className="text-sm">No images in this folder.</p>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {filtered.map((item) => {
                    const noAlt = !String(item.alt_text ?? '').trim()
                    const legacy = !['image/webp', 'image/avif', 'image/svg+xml'].includes(String(item.mime_type ?? ''))
                    const used = usageMap[item.public_url]?.count ?? 0
                    return (
                      <button
                        key={item.id}
                        onClick={() => { setSelected(item); setEditForm(item); setEditing(false) }}
                        className={clsx(
                          'group relative aspect-square rounded-xl overflow-hidden border-2 transition-all',
                          selected?.id === item.id ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-[#2a2d3e] hover:border-[#3a3d4e]',
                        )}
                      >
                        <img
                          src={item.public_url}
                          alt={item.alt_text ?? item.file_name}
                          className={clsx('w-full h-full bg-[#1a1d27]', item.crop_mode === 'cover' ? 'object-cover' : 'object-contain')}
                        />
                        <div className="absolute top-1 left-1 flex flex-wrap gap-1">
                          {noAlt && <span className="text-[9px] font-bold bg-amber-500 text-black px-1 py-0.5 rounded">No Alt</span>}
                          {legacy && <span className="text-[9px] font-bold bg-red-500 text-white px-1 py-0.5 rounded">Legacy</span>}
                        </div>
                        {used > 0 && (
                          <span className="absolute top-1 right-1 text-[9px] font-bold bg-black/70 text-blue-300 px-1.5 py-0.5 rounded-full">
                            {used}×
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity p-1.5">
                          <p className="text-white text-[10px] truncate">{item.file_name}</p>
                        </div>
                        {selected?.id === item.id && (
                          <div className="absolute bottom-1.5 right-1.5 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-1">
                  {filtered.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setSelected(item); setEditForm(item); setEditing(false) }}
                      className={clsx(
                        'w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all',
                        selected?.id === item.id ? 'border-blue-500 bg-blue-500/5' : 'border-[#2a2d3e] hover:border-[#3a3d4e] hover:bg-[#1a1d27]',
                      )}
                    >
                      <img src={item.public_url} alt="" className="w-11 h-11 rounded-lg bg-[#1a1d27] object-cover flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#e2e8f0] truncate">{item.title ?? item.file_name}</p>
                        <p className="text-[11px] text-[#6b7280] truncate">{item.alt_text || '⚠ Missing alt text'}</p>
                        <p className="text-[10px] text-[#475569]">{item.folder} · {formatSize(item.file_size)} · Used {usageMap[item.public_url]?.count ?? 0}×</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {selected && (
            <MediaDetailsPanel
              selected={selected}
              setSelected={setSelected}
              editing={editing}
              setEditing={setEditing}
              editForm={editForm}
              setEditForm={setEditForm}
              savingMeta={savingMeta}
              saveMeta={saveMeta}
              deleteItem={deleteItem}
              copyUrl={copyUrl}
              onRenamed={() => fetchItems()}
            />
          )}
        </div>
      )}

      {showUpload && (
        <MediaUploadModal
          fileRef={fileRef}
          uploadFolder={uploadFolder}
          setUploadFolder={setUploadFolder}
          uploadForm={uploadForm}
          setUploadForm={setUploadForm}
          webpSettings={webpSettings}
          setWebpSettings={setWebpSettings}
          outputFormat={outputFormat}
          setOutputFormat={setOutputFormat}
          uploading={uploading}
          onClose={() => setShowUpload(false)}
          onUpload={handleUpload}
        />
      )}

      {showCropUpload && (
        <ImageCropUploadModal
          uploadFolder={uploadFolder}
          allowOriginal
          onSuccess={() => fetchItems()}
          onClose={() => setShowCropUpload(false)}
        />
      )}
    </div>
  )
}

export default function MediaLibraryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-[#94a3b8]">Loading Media Hub…</div>}>
      <MediaLibraryInner />
    </Suspense>
  )
}
