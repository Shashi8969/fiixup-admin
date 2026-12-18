'use client'

import { useRef, useState } from 'react'
import { ExternalLink, Loader2, Save } from 'lucide-react'
import { AdminBackButton } from '@/components/navigation/AdminBackButton'
import { toImageMeta } from '@/components/media/types'
import { SeoMetaPanel } from '@/components/seo/SeoMetaPanel'
import { Field } from '@/components/ui/Field'
import { showToast } from '@/components/ui/Toast'
import { publicSiteUrl } from '@/lib/public-site'
import { parseBrandLayout, record, type BrandLayout } from '@/lib/brand-layout'
import { saveBrandPage } from '@/lib/brand-page-actions'
import { BrandImageButton, BrandPageBuilder, EditInput } from './BrandPageBuilder'

type Brand = {
  slug: string; brandName: string; vehicleType: 'car' | 'bike'; updatedAt: string | null
  isActive: boolean; sortOrder: number; logoUrl: string; logoAlt: string; logoMeta: unknown
  tagline: string; title: string; description: string; keywords: string
}

type Choice = { value: string; label: string }
const tabs = ['Page builder', 'SEO', 'Brand details'] as const

export function BrandPageEditor({ brand, initialLayout, services, related, cityPaths, shared }: {
  brand: Brand; initialLayout: BrandLayout; services: Choice[]; related: Choice[]; cityPaths: string[]; shared: BrandLayout
}) {
  const [draft, setDraft] = useState(initialLayout)
  const [published, setPublished] = useState(initialLayout)
  const [details, setDetails] = useState(brand)
  const [tab, setTab] = useState<typeof tabs[number]>('Page builder')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const updatedAt = useRef(brand.updatedAt)
  const inFlight = useRef(false)
  const base = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_FIIXUP_SITE_URL
    ? 'http://localhost:3000' : publicSiteUrl()
  const urlPath = `/brands/${brand.slug}`
  const dirty = JSON.stringify(draft) !== JSON.stringify(published)

  async function save(data: Record<string, unknown>) {
    if (inFlight.current) return { success: false as const, error: 'A save is already in progress.' }
    inFlight.current = true
    setBusy(true)
    try {
      const result = await saveBrandPage(brand.slug, updatedAt.current, data)
      if (result.success) {
        updatedAt.current = result.updatedAt
        setStatus({ ok: true, text: result.message })
        showToast('success', result.message)
      } else {
        setStatus({ ok: false, text: result.error })
        showToast('error', result.error)
      }
      return result
    } catch {
      const error = 'The save did not complete. Check your connection and reload to see the saved version.'
      setStatus({ ok: false, text: error })
      return { success: false as const, error }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  async function publish(makePublic = false) {
    const clean = parseBrandLayout(draft)
    if (!clean) {
      setStatus({ ok: false, text: 'Add a main heading in the hero before publishing.' })
      return
    }
    if (JSON.stringify(draft).length > 160000) {
      setStatus({ ok: false, text: 'The layout is too large. Shorten some sections or remove unused blocks before publishing.' })
      return
    }
    const result = await save({ page_layout: draft, ...(makePublic && { is_active: true }) })
    if (result.success) {
      if (makePublic) setDetails((current) => ({ ...current, isActive: true }))
      setPublished(clean)
      setDraft((current) => current === draft ? clean : current)
    }
  }

  function saveField<K extends keyof Brand>(property: K, column: string, convert: (value: string) => Brand[K]) {
    return async (value: string) => {
      const next = convert(value)
      const result = await save({ [column]: next })
      if (result.success) setDetails((current) => ({ ...current, [property]: next }))
      return result
    }
  }

  async function setActive(isActive: boolean) {
    const result = await save({ is_active: isActive })
    if (result.success) setDetails((current) => ({ ...current, isActive }))
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <AdminBackButton fallbackHref="/brands" className="admin-btn-secondary">Back</AdminBackButton>
        <div className="min-w-0">
          <h1 className="admin-page-title">{brand.brandName}</h1>
          <p className="mt-1 text-sm text-slate-400">{details.isActive ? 'Published' : 'Unpublished'} · {dirty ? 'Unpublished layout changes' : urlPath}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={new URL(urlPath, base).href} className="admin-btn-secondary" target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> View live</a>
        {!details.isActive && <button className="admin-btn-secondary disabled:opacity-50" type="button" onClick={() => publish()} disabled={busy || !dirty}>Save draft</button>}
        <button className="admin-btn-primary disabled:opacity-50" type="button" onClick={() => publish(!details.isActive)} disabled={busy || (details.isActive && !dirty)}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {details.isActive ? 'Publish layout' : 'Publish page'}
        </button>
      </div>
    </div>
    {status && <p role={status.ok ? 'status' : 'alert'} className={`text-sm ${status.ok ? 'text-green-300' : 'text-red-300'}`}>{status.text}</p>}
    <nav aria-label="Brand editor" className="flex flex-wrap gap-2">
      {tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}
        className={`admin-btn-secondary ${tab === item ? 'border-blue-400 text-blue-300' : ''}`}>{item}</button>)}
    </nav>
    {tab === 'Page builder' && <BrandPageBuilder
      layout={draft} onChange={setDraft} brand={{ ...details, logoTitle: String(record(details.logoMeta).title ?? '') }}
      base={base} services={services} related={related} cityPaths={cityPaths} publishing={busy} shared={shared} />}
    {tab === 'SEO' && <fieldset disabled={busy} className="space-y-4">
      <SeoMetaPanel title={details.title} description={details.description} keywords={details.keywords} urlPath={urlPath}
        onSaveTitle={saveField('title', 'meta_title', String)} onSaveDescription={saveField('description', 'meta_description', String)}
        onSaveKeywords={saveField('keywords', 'meta_keywords', String)} />
      <div className="admin-card space-y-4 p-4">
        <h2 className="admin-section-title">Search and sharing</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.index}
          onChange={(event) => setDraft({ ...draft, index: event.target.checked })} /> Include this page in search and the sitemap</label>
        <EditInput label="Social sharing image URL" value={draft.ogImage} maxLength={1000} onChange={(ogImage) => setDraft({ ...draft, ogImage })} />
        <BrandImageButton onSelect={(image) => setDraft((current) => ({ ...current, ogImage: image.public_url }))} />
        <p className="text-sm text-slate-400">Publish the layout to apply indexing and sharing changes.</p>
      </div>
    </fieldset>}
    {tab === 'Brand details' && <fieldset disabled={busy} className="admin-card space-y-5 p-4">
      <h2 className="admin-section-title">Brand details</h2>
      <Field key={details.logoUrl} label="Brand logo URL" value={details.logoUrl} onSave={saveField('logoUrl', 'logo_url', String)} />
      <BrandImageButton onSelect={async (image) => {
        const logoUrl = image.public_url
        const logoAlt = image.alt_text || image.title || ''
        const logoMeta = toImageMeta(image)
        const result = await save({ logo_url: logoUrl, logo_alt: logoAlt, logo_meta: logoMeta })
        if (result.success) setDetails((current) => ({ ...current, logoUrl, logoAlt, logoMeta }))
      }} />
      <Field key={details.logoAlt} label="Logo alt text" value={details.logoAlt} onSave={saveField('logoAlt', 'logo_alt', String)} />
      <Field key={String(record(details.logoMeta).title ?? '')} label="Logo title" value={String(record(details.logoMeta).title ?? '')}
        onSave={async (title) => {
          const logoMeta = { ...record(details.logoMeta), title }
          const result = await save({ logo_meta: logoMeta })
          if (result.success) setDetails((current) => ({ ...current, logoMeta }))
          return result
        }} />
      <Field label="Directory tagline" value={details.tagline} onSave={saveField('tagline', 'tagline', String)} />
      <Field label="Directory sort order" value={String(details.sortOrder)} onSave={saveField('sortOrder', 'sort_order', Number)} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={details.isActive} onChange={(event) => setActive(event.target.checked)} /> Publicly available
      </label>
      {!details.isActive && <p className="text-sm text-slate-400">You can edit the draft and publish its layout while this page is unpublished.</p>}
    </fieldset>}
  </div>
}
