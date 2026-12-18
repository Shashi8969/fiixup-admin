'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, Loader2, Save } from 'lucide-react'
import { BrandImageButton, BrandPageBuilder, EditInput } from './BrandPageBuilder'
import { saveBrandSettings } from '@/lib/brand-page-actions'
import { parseBrandLayout, type BrandDirectorySeo, type BrandLayout, type BrandSettingsMode } from '@/lib/brand-layout'
import { publicSiteUrl } from '@/lib/public-site'

type Props = {
  mode: BrandSettingsMode; initial: { layout: BrandLayout; seo: BrandDirectorySeo }
  updatedAt: string | null; shared?: BrandLayout
  brands: { value: string; label: string; vehicleType: 'car' | 'bike' }[]; cityPaths: string[]
}

export function BrandSettingsEditor({ mode, initial, updatedAt, brands, cityPaths, shared }: Props) {
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [showSeo, setShowSeo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const version = useRef(updatedAt)
  const directory = mode === 'directory'
  const title = directory ? 'Brand directory' : 'Shared brand sections'
  const base = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_FIIXUP_SITE_URL
    ? 'http://localhost:3000' : publicSiteUrl()
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const updateLayout = (layout: BrandLayout) => setDraft((current) => ({ ...current, layout }))

  async function publish() {
    const layout = parseBrandLayout(draft.layout)
    if (!layout) {
      setStatus({ ok: false, text: 'Enter a main heading before publishing.' })
      return
    }
    if (JSON.stringify(draft).length > 160000) {
      setStatus({ ok: false, text: 'This layout is too large. Shorten or remove some sections.' })
      return
    }
    setBusy(true)
    try {
      const result = await saveBrandSettings(mode, version.current, draft)
      setStatus(result.success ? { ok: true, text: result.message } : { ok: false, text: result.error })
      if (result.success) {
        version.current = result.updatedAt
        const next = { ...draft, layout }
        setSaved(next)
        setDraft((current) => current === draft ? next : current)
      }
    } catch {
      setStatus({ ok: false, text: 'The save did not complete. Check your connection and reload to see the saved version.' })
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <Link href="/brands" className="admin-btn-secondary">Back to brands</Link>
        <div>
          <h1 className="admin-page-title">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">{directory
            ? 'Edit the public /brands page, including its brand lists and search settings.'
            : 'Edit the hero buttons, badges, booking block, process, benefits, and testimonials used by brand pages with shared sections enabled. Use {brand} to insert each brand’s public name.'}</p>
        </div>
      </div>
      <div className="flex gap-2">
        {directory && <a href={new URL('/brands', base).href} target="_blank" rel="noreferrer" className="admin-btn-secondary"><ExternalLink className="h-4 w-4" /> View live</a>}
        <button type="button" disabled={!dirty || busy} className="admin-btn-primary disabled:opacity-50" onClick={publish}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Publish changes
        </button>
      </div>
    </div>
    {status && <p role={status.ok ? 'status' : 'alert'} className={status.ok ? 'text-green-300' : 'text-red-300'}>{status.text}</p>}
    {directory && <nav aria-label="Directory editor" className="flex gap-2">
      <button type="button" aria-pressed={!showSeo} onClick={() => setShowSeo(false)} className="admin-btn-secondary">Page builder</button>
      <button type="button" aria-pressed={showSeo} onClick={() => setShowSeo(true)} className="admin-btn-secondary">SEO</button>
    </nav>}
    {showSeo ? <fieldset disabled={busy} className="admin-card max-w-3xl space-y-4 p-4">
      <legend className="sr-only">Directory search and sharing</legend>
      <EditInput label="Search title" value={draft.seo.title} onChange={(title) => setDraft({ ...draft, seo: { ...draft.seo, title } })} />
      <EditInput label="Search description" value={draft.seo.description} multiline maxLength={500}
        onChange={(description) => setDraft({ ...draft, seo: { ...draft.seo, description } })} />
      <EditInput label="Meta keywords" value={draft.seo.keywords} maxLength={500}
        onChange={(keywords) => setDraft({ ...draft, seo: { ...draft.seo, keywords } })} />
      <EditInput label="Social sharing image URL" value={draft.layout.ogImage} maxLength={1000} onChange={(ogImage) => updateLayout({ ...draft.layout, ogImage })} />
      <BrandImageButton onSelect={(image) => updateLayout({ ...draft.layout, ogImage: image.public_url })} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draft.layout.index} onChange={(event) => updateLayout({ ...draft.layout, index: event.target.checked })} />
        Include the directory in search and the sitemap
      </label>
    </fieldset> : <BrandPageBuilder mode={mode}
      brand={{ slug: directory ? 'directory' : 'shared-sections', brandName: directory ? 'Brands' : 'Royal Enfield', vehicleType: directory ? 'car' : 'bike', logoUrl: '', logoAlt: '' }}
      base={base} layout={draft.layout} onChange={updateLayout} services={[]} related={brands} cityPaths={cityPaths} publishing={busy} shared={shared} />}
  </div>
}
