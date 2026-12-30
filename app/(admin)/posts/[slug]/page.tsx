'use client'
// app/(admin)/posts/[slug]/page.tsx
// Upgraded Split-Pane Blog Post Editor with live side-by-side Audit Rail & AI Copilot.

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Loader2, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { savePost } from '@/lib/actions'
import { DraftPreviewPanel } from '@/components/preview/DraftPreviewPanel'
import type { Block, SchemaType, Tab } from '@/components/posts/editor/types'
import { storedBlocks, toBlocks, stripIds } from '@/utils/posts/blockUtils'
import {
  ContentTab,
  PostEditorBadges,
  PostEditorHeader,
  PostEditorTabs,
  SchemaTab,
  SeoTab,
  SettingsTab,
} from '@/components/posts/editor/PostEditorSections'
import { BlogAuditPanel } from '@/components/posts/editor/BlogAuditPanel'
import { publicSiteUrl } from '@/lib/public-site'

function contentSnapshot(value: unknown) {
  return JSON.stringify(storedBlocks(value), (_key, entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
    return Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
  })
}

export default function PostEditorPage() {
  const params = useParams()
  const postSlug = String(params.slug)

  const [post, setPost] = useState<Record<string, unknown> | null>(null)
  const [tab, setTab] = useState<Tab>('SEO')
  const [loading, setLoading] = useState(true)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [saving, setSaving] = useState(false)
  const [schemaType, setSchemaType] = useState<SchemaType>('BlogPosting')
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [showAuditRail, setShowAuditRail] = useState(true)

  const draftKey = 'fiixup-post-content:' + postSlug
  const publishedContent = post ? contentSnapshot(post.content) : ''
  const draftContent = contentSnapshot(blocks)
  const contentDirty = Boolean(post && draftContent !== publishedContent)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const sb = getBrowserClient()
    const { data, error } = await sb.from('posts').select('*').eq('slug', postSlug).single()

    if (error) {
      showToast('error', error.message || 'Failed to load post')
      setPost(null)
      setLoading(false)
      return
    }

    if (data) {
      const savedBlocks = toBlocks(data.content)
      let restored = savedBlocks
      try {
        const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
        if (draft?.base === contentSnapshot(savedBlocks) && Array.isArray(draft.blocks)) {
          restored = toBlocks(draft.blocks)
        }
      } catch { /* ignore storage errors */ }
      setPost(data)
      setBlocks(restored)
      if (data.schema_type) setSchemaType(String(data.schema_type) as SchemaType)
      if (data.schema_overrides && typeof data.schema_overrides === 'object') {
        setOverrides(data.schema_overrides as Record<string, string>)
      }
    }

    setLoading(false)
  }, [draftKey, postSlug])

  useEffect(() => { fetchData() }, [fetchData])

  useEffect(() => {
    if (loading || !publishedContent) return
    try {
      if (contentDirty) sessionStorage.setItem(draftKey, JSON.stringify({ base: publishedContent, blocks: JSON.parse(draftContent) }))
      else sessionStorage.removeItem(draftKey)
    } catch { /* ignore storage errors */ }
  }, [contentDirty, draftContent, draftKey, loading, publishedContent])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
      </div>
    )
  }

  if (!post) return <div className="text-red-400 p-8">Post not found: {postSlug}</div>

  const save = (col: string) => async (val: unknown) => {
    const result = await savePost(String(post.id), postSlug, { [col]: val })
    if (!result.success) return result
    setPost((p) => (p ? { ...p, [col]: val } : p))
    showToast('success', result.message ?? 'Saved')
    return result
  }

  const applyLocal = (patch: Record<string, unknown>) =>
    setPost((p) => (p ? { ...p, ...patch } : p))

  const savePatch = async (patch: Record<string, unknown>) => {
    const result = await savePost(String(post.id), postSlug, patch)
    if (!result.success) return result
    setPost((p) => (p ? { ...p, ...patch } : p))
    showToast('success', result.message ?? 'Saved')
    return result
  }

  const saveBool = async (col: string, val: boolean) => {
    const result = await savePost(String(post.id), postSlug, { [col]: val })
    if (!result.success) { showToast('error', result.error ?? 'Save failed'); return }
    setPost((p) => (p ? { ...p, [col]: val } : p))
    showToast('success', result.message ?? 'Saved')
  }

  const saveBlocks = async (bl: Block[]) => {
    setSaving(true)
    const content = stripIds(bl)
    try {
      const result = await savePost(String(post.id), postSlug, { content })
      if (!result.success) { showToast('error', result.error ?? 'Save failed'); return }
      setPost((p) => (p ? { ...p, content } : p))
      showToast('success', 'Content saved')
    } catch { showToast('error', 'Content could not be saved.') }
    finally { setSaving(false) }
  }

  const saveSchema = async () => {
    const result = await savePost(String(post.id), postSlug, {
      schema_type: schemaType,
      schema_overrides: overrides,
    })
    if (result.success) showToast('success', 'Schema saved')
    else showToast('error', result.error ?? 'Save failed')
  }

  const liveUrl = publicSiteUrl(`/blog/${postSlug}`)
  const toggleFeatured = () => saveBool('featured', !Boolean(post.featured))

  return (
    <div className="space-y-5">
      <PostEditorHeader post={post} postSlug={postSlug} liveUrl={liveUrl} onRefresh={fetchData} />
      <PostEditorBadges post={post} schemaType={schemaType} blockCount={blocks.length} onToggleFeatured={toggleFeatured} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PostEditorTabs tab={tab} setTab={setTab} />
        <button
          type="button"
          onClick={() => setShowAuditRail((v) => !v)}
          className="admin-btn-secondary text-xs py-1.5"
        >
          {showAuditRail ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          {showAuditRail ? 'Hide Audit Rail' : 'Show Live Audit & AI'}
        </button>
      </div>

      {contentDirty && (tab === 'Content' || tab === 'Preview') && (
        <div className="admin-card flex flex-wrap items-center justify-between gap-2 p-3 text-sm" role="status">
          <span>Unpublished content edits are kept in this tab.</span>
          <button type="button" className="admin-btn-secondary" disabled={saving} onClick={() => setBlocks(toBlocks(post.content))}>
            Discard content edits
          </button>
        </div>
      )}

      <div className={showAuditRail && tab !== 'Preview' ? 'grid xl:grid-cols-[1fr_320px] gap-5 items-start' : 'space-y-5'}>
        <div className="min-w-0 space-y-5">
          {tab === 'SEO' && <SeoTab post={post} postSlug={postSlug} save={save} />}

          {tab === 'Schema' && (
            <SchemaTab
              post={post}
              blocks={blocks}
              schemaType={schemaType}
              setSchemaType={setSchemaType}
              overrides={overrides}
              setOverrides={setOverrides}
              onSaveSchema={saveSchema}
              savePatch={savePatch}
            />
          )}

          {tab === 'Content' && (
            <ContentTab
              post={post}
              blocks={blocks}
              setBlocks={setBlocks}
              saving={saving}
              saveBlocks={saveBlocks}
              save={save}
            />
          )}

          {tab === 'Preview' && (
            <DraftPreviewPanel
              title={`Blog draft preview — ${String(post.title ?? postSlug)}`}
              contentType="post"
              sourceTable="posts"
              sourceId={String(post.id)}
              sourceSlug={postSlug}
              publicPath={`/blog/${postSlug}`}
              payload={{ ...post, content: stripIds(blocks) }}
              imageSettings={{}}
              onPublished={fetchData}
            />
          )}

          {tab === 'Settings' && (
            <SettingsTab
              post={post}
              save={save}
              savePatch={savePatch}
              onToggleFeatured={toggleFeatured}
              onPostChange={applyLocal}
            />
          )}
        </div>

        {showAuditRail && tab !== 'Preview' && (
          <div className="xl:sticky xl:top-4">
            <BlogAuditPanel
              compact
              post={post}
              blocks={blocks}
              onApplyMeta={async (patch) => { await savePatch(patch) }}
              onAppendBlocks={(newBlocks) => {
                setBlocks((prev) => [...prev, ...newBlocks])
                setTab('Content')
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
