'use client'
// components/posts/editor/BlogAuditPanel.tsx
// Live Blog SEO, readability, E-E-A-T, AI-cliché & Fiixup policy audit rail + 1-click AI helpers.

import { useMemo, useState } from 'react'
import { clsx } from 'clsx'
import { AlertTriangle, CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react'
import { auditBlogPost } from '@/utils/seo/blogAudit'
import { showToast } from '@/components/ui/Toast'
import { uid } from '@/utils/posts/blockUtils'
import type { Block } from '@/components/posts/editor/types'

export function BlogAuditPanel({
  post,
  blocks,
  onApplyMeta,
  onAppendBlocks,
  compact = false,
}: {
  post: Record<string, unknown>
  blocks: Block[]
  onApplyMeta?: (patch: { meta_title: string; meta_description: string; meta_keywords: string }) => Promise<void>
  onAppendBlocks?: (newBlocks: Block[]) => void
  compact?: boolean
}) {
  const [aiBusy, setAiBusy] = useState<'meta' | 'faq' | null>(null)
  const audit = useMemo(() => auditBlogPost(post, blocks), [post, blocks])

  const gradeColor =
    audit.grade === 'A' ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
      : audit.grade === 'B' ? 'text-blue-300 border-blue-500/40 bg-blue-500/10'
        : audit.grade === 'C' ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
          : 'text-red-400 border-red-500/40 bg-red-500/10'

  const runAiMeta = async () => {
    if (!onApplyMeta) return
    setAiBusy('meta')
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'seo_meta',
          input: {
            topic: String(post.title ?? ''),
            urlPath: `/blog/${String(post.slug ?? '')}`,
            kind: 'Blog Post',
            current: String(post.excerpt ?? post.meta_description ?? ''),
          },
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'AI failed')
      await onApplyMeta({
        meta_title: String(json.data.meta_title ?? ''),
        meta_description: String(json.data.meta_description ?? ''),
        meta_keywords: String(json.data.meta_keywords ?? ''),
      })
      showToast('success', `SEO meta updated via ${json.provider}`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AI error')
    } finally {
      setAiBusy(null)
    }
  }

  const runAiFaq = async () => {
    if (!onAppendBlocks) return
    setAiBusy('faq')
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'faq_generate',
          input: { topic: String(post.title ?? ''), count: 5 },
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success || !Array.isArray(json.data?.faqs)) throw new Error(json.error || 'AI failed')
      onAppendBlocks([
        { _id: uid(), type: 'heading', level: 'h2', content: `Frequently Asked Questions` } as Block,
        { _id: uid(), type: 'faq', items: json.data.faqs } as Block,
      ])
      showToast('success', `Added ${json.data.faqs.length} FAQs — click Save Content to publish.`)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AI error')
    } finally {
      setAiBusy(null)
    }
  }

  return (
    <div className={clsx('admin-card space-y-4', compact ? 'p-4' : 'p-5')}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">Live Blog Audit</p>
          <p className="text-xs text-[#6b7280] mt-0.5">
            {audit.wordCount.toLocaleString()} words · {audit.h2Count} H2 · {audit.faqCount} FAQ · {audit.avgSentenceWords} w/sent
          </p>
        </div>
        <div className={clsx('px-3 py-1.5 rounded-xl border text-center shrink-0', gradeColor)}>
          <p className="text-xl font-extrabold leading-none">{audit.score}</p>
          <p className="text-[9px] font-bold uppercase mt-0.5">Grade {audit.grade}</p>
        </div>
      </div>

      {/* 1-Click AI Copilot */}
      {(onApplyMeta || onAppendBlocks) && (
        <div className="grid grid-cols-2 gap-2">
          {onApplyMeta && (
            <button type="button" onClick={runAiMeta} disabled={aiBusy !== null} className="admin-btn-secondary text-[11px] py-1.5 justify-center">
              {aiBusy === 'meta' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-amber-400" />}
              AI Meta Fix
            </button>
          )}
          {onAppendBlocks && (
            <button type="button" onClick={runAiFaq} disabled={aiBusy !== null} className="admin-btn-secondary text-[11px] py-1.5 justify-center">
              {aiBusy === 'faq' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-blue-400" />}
              + AI FAQ Block
            </button>
          )}
        </div>
      )}

      {/* Quick stats */}
      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
        <div className="rounded-lg bg-[#0f1117] border border-[#2a2d3e] p-2">
          <p className="font-bold text-white">{audit.imageCount}</p>
          <p className="text-[#6b7280]">Images</p>
        </div>
        <div className="rounded-lg bg-[#0f1117] border border-[#2a2d3e] p-2">
          <p className={clsx('font-bold', audit.missingAltCount > 0 ? 'text-amber-300' : 'text-emerald-400')}>{audit.missingAltCount}</p>
          <p className="text-[#6b7280]">No Alt</p>
        </div>
        <div className="rounded-lg bg-[#0f1117] border border-[#2a2d3e] p-2">
          <p className="font-bold text-white">{audit.internalLinkCount}</p>
          <p className="text-[#6b7280]">Links</p>
        </div>
        <div className="rounded-lg bg-[#0f1117] border border-[#2a2d3e] p-2">
          <p className={clsx('font-bold', audit.policyHits.length > 0 ? 'text-red-400' : 'text-emerald-400')}>{audit.policyHits.length}</p>
          <p className="text-[#6b7280]">Policy</p>
        </div>
      </div>

      {/* Checklist */}
      <div className={clsx('space-y-2', compact && 'max-h-[420px] overflow-y-auto pr-1')}>
        {audit.checks.map((check) => (
          <div key={check.id} className="rounded-lg bg-[#0f1117] border border-[#2a2d3e] p-2.5 flex items-start gap-2">
            {check.severity === 'pass' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            ) : check.severity === 'warn' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#e2e8f0] leading-tight">{check.label}</p>
                <span className="text-[10px] text-[#6b7280] shrink-0">{check.points}/{check.maxPoints}</span>
              </div>
              <p className="text-[10px] text-[#94a3b8] mt-0.5">{check.detail}</p>
              {check.severity !== 'pass' && check.fix && (
                <p className="text-[10px] text-blue-300/90 mt-0.5">Fix: {check.fix}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
