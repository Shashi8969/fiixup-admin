'use client'
// app/(admin)/posts/page.tsx
// Blog Command & Audit Hub: live 0–100 audit score badges, word count, missing-alt & policy flags,
// 1-click inline Quick Edit drawer (no page hopping!), and direct AI Draft shortcut.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { getBrowserClient } from '@/lib/supabase'
import { savePost } from '@/lib/actions'
import { showToast } from '@/components/ui/Toast'
import { CreatePostModal } from '@/components/create/CreatePostModal'
import { StatusPill } from '@/components/posts/editor/PublishingCard'
import { countdownLabel, formatIst } from '@/utils/publishing/schedule'
import { auditBlogPost } from '@/utils/seo/blogAudit'
import {
  AlertTriangle, ArrowRight, FileText, Loader2, Plus, Save,
  Search, SlidersHorizontal, Sparkles, Star, X,
} from 'lucide-react'
import { clsx } from 'clsx'

const FILTERS = ['All', 'Published', 'Scheduled', 'Draft', 'Needs Fix'] as const
type Filter = (typeof FILTERS)[number]

export default function PostsPage() {
  const sb = getBrowserClient()
  const [posts, setPosts] = useState<Record<string, unknown>[]>([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  // Quick-Edit Slide-Over Drawer
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null)
  const [draftMetaTitle, setDraftMetaTitle] = useState('')
  const [draftMetaDesc, setDraftMetaDesc] = useState('')
  const [draftTitle, setDraftTitle] = useState('')
  const [draftAlt, setDraftAlt] = useState('')
  const [savingQuick, setSavingQuick] = useState(false)

  const load = async () => {
    setLoading(true)
    const { data } = await sb.from('posts')
      .select('id,slug,title,category,featured,date,updated_at,status,publish_at,meta_title,meta_description,excerpt,image,image_alt,author,tags,related_service,content')
      .order('created_at', { ascending: false })
    setPosts(data ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const statusOf = (p: Record<string, unknown>) =>
    typeof p.status === 'string' ? p.status : 'published'

  const audited = useMemo(
    () => posts.map((post) => ({ post, audit: auditBlogPost(post, post.content) })),
    [posts],
  )

  const filtered = audited.filter(({ post, audit }) => {
    if (search && !String(post.title).toLowerCase().includes(search.toLowerCase()) && !String(post.slug).toLowerCase().includes(search.toLowerCase())) return false
    if (filter === 'All') return true
    if (filter === 'Needs Fix') return audit.score < 75 || audit.policyHits.length > 0 || audit.missingAltCount > 0
    if (filter === 'Draft') return statusOf(post) === 'draft' || statusOf(post) === 'archived'
    return statusOf(post) === filter.toLowerCase()
  })

  const avgScore = audited.length
    ? Math.round(audited.reduce((sum, x) => sum + x.audit.score, 0) / audited.length)
    : 0
  const needsFixCount = audited.filter(({ audit }) => audit.score < 75 || audit.policyHits.length > 0 || audit.missingAltCount > 0).length
  const scheduledCount = posts.filter((p) => statusOf(p) === 'scheduled').length

  const openQuickEdit = (post: Record<string, unknown>) => {
    setEditing(post)
    setDraftTitle(String(post.title ?? ''))
    setDraftMetaTitle(String(post.meta_title ?? ''))
    setDraftMetaDesc(String(post.meta_description ?? ''))
    setDraftAlt(String(post.image_alt ?? ''))
  }

  const saveQuickEdit = async () => {
    if (!editing) return
    setSavingQuick(true)
    const patch = {
      title: draftTitle,
      meta_title: draftMetaTitle,
      meta_description: draftMetaDesc,
      image_alt: draftAlt,
    }
    const res = await savePost(String(editing.id), String(editing.slug), patch)
    setSavingQuick(false)
    if (!res.success) { showToast('error', res.error ?? 'Save failed'); return }
    showToast('success', 'Quick SEO updates saved!')
    setPosts((prev) => prev.map((p) => (p.id === editing.id ? { ...p, ...patch } : p)))
    setEditing(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
            <FileText className="w-6 h-6 text-green-400" /> Blog Command &amp; Audit Hub
          </h1>
          <p className="text-[#94a3b8] text-sm mt-1">
            {posts.length} posts · Avg Audit Score <strong className={avgScore >= 75 ? 'text-emerald-400' : 'text-amber-300'}>{avgScore}/100</strong>
            {needsFixCount > 0 && ` · ${needsFixCount} need SEO/policy review`}
            {scheduledCount > 0 && ` · ${scheduledCount} scheduled`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/ai-studio" className="admin-btn-secondary text-xs">
            <Sparkles className="w-4 h-4 text-amber-400" /> AI Write Post
          </Link>
          <button onClick={() => setShowCreate(true)} className="admin-btn-primary text-xs">
            <Plus className="w-4 h-4" /> New Post
          </button>
        </div>
      </div>

      <div className="flex gap-3 flex-wrap items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6b7280]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts or slug…" className="admin-input pl-9" />
        </div>
        <div className="flex gap-1 bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1 flex-wrap">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${filter === f ? 'tab-active' : 'tab-inactive'}`}>
              {f}{f === 'Needs Fix' && needsFixCount > 0 ? ` (${needsFixCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><Loader2 className="w-6 h-6 text-blue-400 animate-spin" /></div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map(({ post, audit }) => (
            <div key={String(post.id)} className="admin-card flex flex-wrap items-center gap-3 px-4 py-3.5 hover:border-[#3a3d4e] transition-all">
              <div className={clsx('w-11 h-11 rounded-xl border flex flex-col items-center justify-center shrink-0',
                audit.grade === 'A' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : audit.grade === 'B' ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                    : audit.grade === 'C' ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-red-500/40 bg-red-500/10 text-red-400')}>
                <span className="text-sm font-extrabold leading-none">{audit.score}</span>
                <span className="text-[9px] font-bold">{audit.grade}</span>
              </div>

              <div className="flex-1 min-w-[200px]">
                <Link href={`/posts/${post.slug}`} className="font-semibold text-white hover:text-blue-300 transition-colors line-clamp-1">
                  {String(post.title ?? 'Untitled')}
                </Link>
                <p className="text-[11px] text-[#6b7280] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>{String(post.category ?? '—')}</span>
                  <span>· {audit.wordCount.toLocaleString()} words</span>
                  <span>· {audit.faqCount} FAQ</span>
                  {audit.missingAltCount > 0 && <span className="text-amber-300">· {audit.missingAltCount} no alt</span>}
                  {audit.policyHits.length > 0 && <span className="text-red-300 inline-flex items-center gap-0.5"><AlertTriangle className="w-3 h-3" /> Policy review</span>}
                  {statusOf(post) === 'scheduled' && typeof post.publish_at === 'string' && (
                    <span className="text-purple-300">· {formatIst(post.publish_at)} ({countdownLabel(post.publish_at)})</span>
                  )}
                </p>
              </div>

              <StatusPill status={statusOf(post)} publishAt={null} compact />
              {Boolean(post.featured) && (
                <span className="flex items-center gap-1 text-[10px] text-yellow-400 bg-yellow-400/10 px-2 py-0.5 rounded-full border border-yellow-400/20">
                  <Star className="w-2.5 h-2.5" /> Featured
                </span>
              )}

              <button type="button" onClick={() => openQuickEdit(post)} className="admin-btn-secondary text-xs py-1.5 px-2.5">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Quick SEO
              </button>
              <Link href={`/posts/${post.slug}`} className="admin-btn-primary text-xs py-1.5 px-3">
                Edit <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="text-center py-16 text-[#6b7280]">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>No posts match this filter.</p>
            </div>
          )}
        </div>
      )}

      {/* Quick SEO Slide-Over Drawer */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex justify-end" onClick={() => setEditing(null)}>
          <div className="w-full max-w-md bg-[#111827] border-l border-[#2a2d3e] h-full p-5 flex flex-col gap-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Quick SEO Edit</h2>
              <button onClick={() => setEditing(null)} className="text-[#6b7280] hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs font-mono text-[#6b7280]">/blog/{String(editing.slug)}</p>
            <div>
              <label className="admin-label">Post H1 Title</label>
              <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} className="admin-input text-sm" />
            </div>
            <div>
              <label className="admin-label">Meta Title ({draftMetaTitle.length}/60)</label>
              <input value={draftMetaTitle} onChange={(e) => setDraftMetaTitle(e.target.value)} className="admin-input text-sm" />
            </div>
            <div>
              <label className="admin-label">Meta Description ({draftMetaDesc.length}/160)</label>
              <textarea rows={3} value={draftMetaDesc} onChange={(e) => setDraftMetaDesc(e.target.value)} className="admin-textarea text-sm" />
            </div>
            <div>
              <label className="admin-label">Cover Image Alt Text ({draftAlt.length}/125)</label>
              <textarea rows={2} value={draftAlt} onChange={(e) => setDraftAlt(e.target.value)} className="admin-textarea text-sm" />
            </div>
            <div className="flex gap-2 mt-auto pt-3 border-t border-[#2a2d3e]">
              <Link href={`/posts/${editing.slug}`} className="admin-btn-secondary flex-1 justify-center text-xs">Open Full Editor</Link>
              <button type="button" onClick={saveQuickEdit} disabled={savingQuick} className="admin-btn-primary flex-1 justify-center text-xs">
                {savingQuick ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <CreatePostModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={load} />
    </div>
  )
}
