'use client'
// app/(admin)/ai-studio/page.tsx
// Fiixup AI Content, Service Builder & Policy Guardrail Workbench.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { clsx } from 'clsx'
import {
  AlertTriangle, CheckCircle2, ExternalLink, FileText, Loader2,
  Package, RefreshCw, ShieldCheck, Sparkles, Wand2,
} from 'lucide-react'
import { showToast } from '@/components/ui/Toast'
import {
  createAiPostDraft,
  createAiServiceRecord,
  scanPolicyGuardrails,
  type GuardrailIssue,
} from '@/lib/studio-actions'
import type { AiStatus } from '@/lib/ai-engine'

type AiTab = 'blog' | 'service' | 'guardrails' | 'settings'

export default function AiStudioPage() {
  const router = useRouter()
  const [tab, setTab] = useState<AiTab>('blog')
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [testing, setTesting] = useState(false)

  // Blog Writer state
  const [blogTopic, setBlogTopic] = useState('')
  const [blogCity, setBlogCity] = useState('')
  const [blogKeywords, setBlogKeywords] = useState('')
  const [blogBusy, setBlogBusy] = useState(false)
  const [blogDraft, setBlogDraft] = useState<Record<string, unknown> | null>(null)
  const [blogSaving, setBlogSaving] = useState(false)

  // Service Builder state
  const [svcName, setSvcName] = useState('')
  const [svcCat, setSvcCat] = useState('car')
  const [svcPrice, setSvcPrice] = useState('On inspection')
  const [svcBusy, setSvcBusy] = useState(false)
  const [svcDraft, setSvcDraft] = useState<Record<string, unknown> | null>(null)
  const [svcSaving, setSvcSaving] = useState(false)

  // Guardrails state
  const [issues, setIssues] = useState<GuardrailIssue[]>([])
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState(false)

  useEffect(() => {
    fetch('/api/ai')
      .then((r) => r.json())
      .then((j) => { if (j?.status) setStatus(j.status) })
      .catch(() => undefined)
  }, [])

  const runTest = async () => {
    setTesting(true)
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test' }),
    })
    const json = await res.json()
    setTesting(false)
    if (json.success) showToast('success', json.message)
    else showToast('error', json.error || 'Connection test failed')
  }

  const generateBlog = async () => {
    if (!blogTopic.trim()) { showToast('error', 'Enter a blog topic first.'); return }
    setBlogBusy(true)
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'blog_draft', input: { topic: blogTopic, city: blogCity, keywords: blogKeywords } }),
    })
    const json = await res.json()
    setBlogBusy(false)
    if (!json.success) { showToast('error', json.error || 'Generation failed'); return }
    setBlogDraft(json.data as Record<string, unknown>)
    showToast('success', `Draft generated via ${json.provider} (${json.model})`)
  }

  const saveBlogDraft = async () => {
    if (!blogDraft) return
    setBlogSaving(true)
    const res = await createAiPostDraft({
      title: String(blogDraft.title ?? blogTopic),
      slug: String(blogDraft.slug ?? ''),
      category: String(blogDraft.category ?? 'Car Care'),
      excerpt: String(blogDraft.excerpt ?? ''),
      meta_title: String(blogDraft.meta_title ?? ''),
      meta_description: String(blogDraft.meta_description ?? ''),
      meta_keywords: String(blogDraft.meta_keywords ?? ''),
      related_service: String(blogDraft.related_service ?? ''),
      tags: Array.isArray(blogDraft.tags) ? (blogDraft.tags as string[]) : [],
      blocks: Array.isArray(blogDraft.blocks) ? (blogDraft.blocks as Record<string, unknown>[]) : [],
    })
    setBlogSaving(false)
    if (!res.success) { showToast('error', res.error); return }
    showToast('success', res.message)
    router.push(`/posts/${res.slug}`)
  }

  const generateService = async () => {
    if (!svcName.trim()) { showToast('error', 'Enter a service name first.'); return }
    setSvcBusy(true)
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'service_draft', input: { name: svcName, category: svcCat, confirmedPrice: svcPrice } }),
    })
    const json = await res.json()
    setSvcBusy(false)
    if (!json.success) { showToast('error', json.error || 'Generation failed'); return }
    setSvcDraft(json.data as Record<string, unknown>)
    showToast('success', `Service blueprint generated via ${json.provider}`)
  }

  const saveServiceDraft = async () => {
    if (!svcDraft) return
    setSvcSaving(true)
    const res = await createAiServiceRecord({
      title: String(svcDraft.title ?? svcName),
      short_title: String(svcDraft.short_title ?? svcName),
      slug: String(svcDraft.slug ?? ''),
      category: String(svcDraft.category ?? svcCat),
      tagline: String(svcDraft.tagline ?? ''),
      description: String(svcDraft.description ?? ''),
      price: String(svcDraft.price ?? 'On inspection'),
      price_from_int: typeof svcDraft.price_from_int === 'number' ? svcDraft.price_from_int : null,
      duration: String(svcDraft.duration ?? 'Varies by job'),
      icon: String(svcDraft.icon ?? 'Wrench'),
      meta_title: String(svcDraft.meta_title ?? ''),
      meta_description: String(svcDraft.meta_description ?? ''),
      meta_keywords: String(svcDraft.meta_keywords ?? ''),
      features: Array.isArray(svcDraft.features) ? (svcDraft.features as string[]) : [],
      benefits: Array.isArray(svcDraft.benefits) ? (svcDraft.benefits as { heading: string; text: string }[]) : [],
      faqs: Array.isArray(svcDraft.faqs) ? (svcDraft.faqs as { q: string; a: string }[]) : [],
      car_brands: Array.isArray(svcDraft.car_brands) ? (svcDraft.car_brands as string[]) : [],
      bike_brands: Array.isArray(svcDraft.bike_brands) ? (svcDraft.bike_brands as string[]) : [],
    })
    setSvcSaving(false)
    if (!res.success) { showToast('error', res.error); return }
    showToast('success', res.message)
    router.push(`/services/${res.slug}`)
  }

  const runScan = async () => {
    setScanning(true)
    const res = await scanPolicyGuardrails()
    setScanning(false)
    setScanned(true)
    if (!res.success) { showToast('error', res.error); return }
    setIssues(res.issues)
    setSummary(res.summary)
    showToast('success', `Scan complete: ${res.issues.length} item(s) flagged.`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-400" /> Fiixup AI Studio
          </h1>
          <p className="text-xs text-[#94a3b8] mt-1">
            Every prompt enforces confirmed Fiixup pricing, 7 cities, qualified 20-min ETA, no 30-day warranty &amp; +91 8197459732.
          </p>
        </div>

        <span className={clsx('text-xs font-semibold px-3 py-1.5 rounded-full border inline-flex items-center gap-1.5',
          status?.configured ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/10 border-amber-500/30 text-amber-200')}>
          <span className={clsx('w-2 h-2 rounded-full', status?.configured ? 'bg-emerald-400' : 'bg-amber-400')} />
          {status?.configured ? `${status.provider.toUpperCase()} (${status.model})` : 'Built-in Rules Mode (add API key for LLM)'}
        </span>
      </div>

      <div className="flex gap-1 overflow-x-auto bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1">
        {([
          ['blog', 'AI Blog Writer', FileText],
          ['service', 'AI Service Builder', Package],
          ['guardrails', 'Policy & SEO Scanner', ShieldCheck],
          ['settings', 'AI Connection & Rules', Wand2],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={clsx('flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap', tab === id ? 'tab-active' : 'tab-inactive')}>
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1: AI BLOG WRITER */}
      {tab === 'blog' && (
        <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-5 items-start">
          <div className="admin-card p-5 space-y-4">
            <h2 className="admin-section-title">Generate SEO-Ready Blog Draft</h2>
            <div>
              <label className="admin-label">Blog Topic *</label>
              <input value={blogTopic} onChange={(e) => setBlogTopic(e.target.value)} placeholder="e.g. Car battery draining overnight in monsoon" className="admin-input text-sm" />
            </div>
            <div>
              <label className="admin-label">Target City (optional)</label>
              <select value={blogCity} onChange={(e) => setBlogCity(e.target.value)} className="admin-input text-sm">
                <option value="">All 7 cities (Pan-India)</option>
                {['Bangalore', 'Chennai', 'Hyderabad', 'Mumbai', 'Delhi', 'Gurugram', 'Noida'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="admin-label">Primary Keywords (comma separated)</label>
              <input value={blogKeywords} onChange={(e) => setBlogKeywords(e.target.value)} placeholder="car battery drain, jumpstart near me, doorstep mechanic" className="admin-input text-xs" />
            </div>
            <button type="button" onClick={generateBlog} disabled={blogBusy} className="admin-btn-primary w-full justify-center">
              {blogBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate Structured Draft
            </button>
          </div>

          <div className="admin-card p-5 space-y-4">
            {!blogDraft ? (
              <p className="text-sm text-[#6b7280] py-16 text-center">
                Enter a topic to generate H2/H3 sections, checklist, verified pricing table, FAQs, CTA, and meta tags.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-blue-400 font-semibold">{String(blogDraft.category ?? '')}</p>
                    <h3 className="text-lg font-bold text-white mt-0.5">{String(blogDraft.title ?? '')}</h3>
                    <p className="text-xs font-mono text-[#6b7280] mt-1">/blog/{String(blogDraft.slug ?? '')}</p>
                  </div>
                  <button type="button" onClick={saveBlogDraft} disabled={blogSaving} className="admin-btn-primary text-xs shrink-0">
                    {blogSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                    Save Draft &amp; Open Editor
                  </button>
                </div>
                <div className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-3 text-xs space-y-1">
                  <p><span className="text-[#6b7280]">Meta Title:</span> <span className="text-white">{String(blogDraft.meta_title ?? '')}</span></p>
                  <p><span className="text-[#6b7280]">Meta Desc:</span> <span className="text-[#cbd5e1]">{String(blogDraft.meta_description ?? '')}</span></p>
                  <p><span className="text-[#6b7280]">Blocks:</span> <span className="text-emerald-400 font-semibold">{Array.isArray(blogDraft.blocks) ? blogDraft.blocks.length : 0} ready</span></p>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 text-xs text-[#cbd5e1]">
                  {(Array.isArray(blogDraft.blocks) ? blogDraft.blocks : []).map((b: Record<string, unknown>, i: number) => (
                    <div key={i} className="rounded-lg border border-[#2a2d3e] p-2.5">
                      <span className="text-[10px] uppercase font-bold text-blue-400">{String(b.type)}</span>
                      <p className="mt-1 line-clamp-2">{String(b.content ?? b.title ?? `${Array.isArray(b.items) ? b.items.length : 0} items`)}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI SERVICE BUILDER */}
      {tab === 'service' && (
        <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-5 items-start">
          <div className="admin-card p-5 space-y-4">
            <h2 className="admin-section-title">Build Complete Service Page</h2>
            <div>
              <label className="admin-label">Service Name *</label>
              <input value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="e.g. Car Clutch Plate Inspection" className="admin-input text-sm" />
            </div>
            <div>
              <label className="admin-label">Category</label>
              <select value={svcCat} onChange={(e) => setSvcCat(e.target.value)} className="admin-input text-sm">
                {['car', 'bike', 'battery', 'puncture', 'towing', 'roadside', 'mechanic'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="admin-label">Confirmed Price (leave &quot;On inspection&quot; if unconfirmed)</label>
              <input value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} className="admin-input text-sm" />
            </div>
            <button type="button" onClick={generateService} disabled={svcBusy} className="admin-btn-primary w-full justify-center">
              {svcBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate Service Blueprint
            </button>
          </div>

          <div className="admin-card p-5 space-y-4">
            {!svcDraft ? (
              <p className="text-sm text-[#6b7280] py-16 text-center">
                Generate title, tagline, SEO meta, features, benefits, FAQs &amp; brands in one click — then open in the visual service builder.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-blue-400 uppercase font-semibold">{String(svcDraft.category ?? '')}</p>
                    <h3 className="text-lg font-bold text-white">{String(svcDraft.title ?? '')}</h3>
                    <p className="text-xs font-mono text-[#6b7280]">/services/{String(svcDraft.slug ?? '')} · {String(svcDraft.price ?? '')}</p>
                  </div>
                  <button type="button" onClick={saveServiceDraft} disabled={svcSaving} className="admin-btn-primary text-xs shrink-0">
                    {svcSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                    Create &amp; Open Builder
                  </button>
                </div>
                <p className="text-xs text-[#cbd5e1] leading-relaxed">{String(svcDraft.description ?? '')}</p>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-3">
                    <p className="font-semibold text-white mb-1">Features ({Array.isArray(svcDraft.features) ? svcDraft.features.length : 0})</p>
                    <ul className="space-y-1 text-[#94a3b8] list-disc list-inside">
                      {(Array.isArray(svcDraft.features) ? svcDraft.features : []).map((f, i) => <li key={i}>{String(f)}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-3">
                    <p className="font-semibold text-white mb-1">FAQs ({Array.isArray(svcDraft.faqs) ? svcDraft.faqs.length : 0})</p>
                    <ul className="space-y-1 text-[#94a3b8]">
                      {(Array.isArray(svcDraft.faqs) ? svcDraft.faqs : []).slice(0, 4).map((f: Record<string, unknown>, i: number) => <li key={i}>• {String(f.q)}</li>)}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: POLICY & SEO GUARDRAIL SCANNER */}
      {tab === 'guardrails' && (
        <div className="space-y-4">
          <div className="admin-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="admin-section-title">Live Guardrail &amp; Policy Scanner</h2>
              <p className="text-xs text-[#94a3b8] mt-1">
                Scans Blogs, Services, Media Library &amp; active SEO Pages for unconfirmed prices, 30-day warranty mentions, legacy phone, missing alt text, legacy formats &amp; duplicate meta titles.
              </p>
            </div>
            <button type="button" onClick={runScan} disabled={scanning} className="admin-btn-primary text-xs">
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Run Full Scan
            </button>
          </div>

          {scanned && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {(['price', 'warranty', 'city', 'image', 'meta', 'duplicate'] as const).map((k) => (
                  <div key={k} className="admin-card p-3 text-center">
                    <p className={clsx('text-xl font-extrabold', (summary[k] ?? 0) > 0 ? 'text-amber-300' : 'text-emerald-400')}>
                      {summary[k] ?? 0}
                    </p>
                    <p className="text-[10px] uppercase text-[#6b7280]">{k}</p>
                  </div>
                ))}
              </div>

              {issues.length === 0 ? (
                <div className="admin-card p-10 text-center text-emerald-400 text-sm flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-5 h-5" /> Zero guardrail issues detected!
                </div>
              ) : (
                <div className="space-y-2">
                  {issues.map((item) => (
                    <Link key={item.id} href={item.href} className="admin-card p-3.5 flex items-start gap-3 hover:border-blue-500/40 transition-colors">
                      <AlertTriangle className={clsx('w-4 h-4 shrink-0 mt-0.5', item.severity === 'high' ? 'text-red-400' : 'text-amber-400')} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-white">{item.label}</p>
                        <p className="text-[11px] text-[#94a3b8] mt-0.5">{item.detail}</p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: AI SETTINGS */}
      {tab === 'settings' && (
        <div className="admin-card p-6 space-y-4 max-w-2xl">
          <h2 className="admin-section-title">AI Provider Status</h2>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-4">
              <p className="text-[#6b7280]">Active Engine</p>
              <p className="text-base font-bold text-white mt-1 uppercase">{status?.provider ?? '—'}</p>
              <p className="text-[#94a3b8] mt-0.5">{status?.model ?? ''}</p>
            </div>
            <div className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-4 space-y-1">
              <p className="text-[#6b7280]">Environment Keys (server-only)</p>
              <p className={status?.hasGeminiKey ? 'text-emerald-400' : 'text-[#94a3b8]'}>GEMINI_API_KEY: {status?.hasGeminiKey ? 'Configured' : 'Not set'}</p>
              <p className={status?.hasOpenAiKey ? 'text-emerald-400' : 'text-[#94a3b8]'}>OPENAI_API_KEY: {status?.hasOpenAiKey ? 'Configured' : 'Not set'}</p>
            </div>
          </div>

          <div className="rounded-xl bg-blue-500/5 border border-blue-500/20 p-4 text-xs text-[#cbd5e1] space-y-1.5">
            <p className="font-semibold text-blue-300">Enable Live LLM Generation (Optional)</p>
            <p>Add <code className="text-white">GEMINI_API_KEY=your_key</code> (recommended) or <code className="text-white">OPENAI_API_KEY=your_key</code> to <code className="text-white">fiixup-admin/.env.local</code> and your hosting env vars, then restart the admin server.</p>
            <p className="text-[#94a3b8]">Keys are never sent to the browser — all AI requests run securely through <code className="text-white">/api/ai</code> behind admin session auth.</p>
          </div>

          <button type="button" onClick={runTest} disabled={testing} className="admin-btn-primary text-xs">
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Test AI Connection
          </button>
        </div>
      )}
    </div>
  )
}
