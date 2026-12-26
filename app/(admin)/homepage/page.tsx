'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { revalidateSeoPages } from '@/lib/actions'
import { HomepageTestimonialPicker } from '@/components/location-services/editor/LocationServiceContentPickers'
import Link from 'next/link'
import { HOME_COPY, HOME_SECTIONS, LEGACY_HOME_COPY, homeBookingHref, homeCopy, readHomepageSections, refreshHomeSeoDescription } from '@/lib/homepage-sections'
import type { ElementType, ReactNode } from 'react'
import {
  Database,
  FileText,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react'

type Pair = { heading: string; text: string }
type Stat = { value: string; label: string }

type HomePageData = {
  hero: {
    heading: string
    subheading: string
    features: string[]
    primaryCtaLabel: string
    primaryCtaHref: string
    secondaryCtaLabel: string
    imageUrl: string
    imageAlt: string
    useGalleryPhoto: boolean
    formTitle: string
    formSubtitle: string
    successTitle: string
    successText: string
  }
  services: {
    heading: string
    subtext: string
    ctaLabel: string
    ctaHref: string
    maxItems: number
  }
  about: {
    title: string
    description1: string
    description2: string
    imageUrl: string
    imageAlt: string
    imageTitle: string
    highlights: Pair[]
    stats: Stat[]
  }
  cityCoverage: {
    heading: string
    subtext: string
    expansionText: string
  }
  testimonials: {
    selectedReviewIds: string[]
  }
  blog: {
    heading: string
    subtext: string
    ctaLabel: string
  }
  contact: {
    heading: string
    subtext: string
  }
} & ReturnType<typeof readHomepageSections>

type SeoForm = {
  meta_title: string
  meta_description: string
  meta_keywords: string
  canonical_url: string
  og_image_url: string
  schema_json: string
  is_active: boolean
  is_indexed: boolean
}

type HomepageRow = {
  id?: number
  url_path: string
  page_type: string
  meta_title: string | null
  meta_description: string | null
  meta_keywords: string | null
  canonical_url: string | null
  og_image_url: string | null
  page_data: Record<string, unknown> | null
  schema_json: unknown
  is_active: boolean | null
  is_indexed: boolean | null
  updated_at: string | null
}

type DbStats = {
  serviceCategories: number
  cityHubs: number
  brandReviews: number
  blogPosts: number
}

const DEFAULT_HOME_DATA: HomePageData = {
  ...HOME_SECTIONS,
  hero: {
    heading: HOME_COPY.heroHeading,
    subheading: HOME_COPY.heroText,
    features: [...HOME_COPY.heroFeatures],
    primaryCtaLabel: 'Request a mechanic',
    primaryCtaHref: '#hero-booking',
    secondaryCtaLabel: 'Call Now',
    imageUrl: '/assets/Car_mechanic_700x1049.webp',
    imageAlt: 'Certified Fiixup mechanic providing doorstep car repair',
    useGalleryPhoto: true,
    formTitle: HOME_COPY.formTitle,
    formSubtitle: HOME_COPY.formSubtitle,
    successTitle: 'Request Sent!',
    successText: 'Our team will call you shortly.',
  },
  services: {
    heading: 'Professional Vehicle Services',
    subtext: 'Certified technicians at your doorstep for car repair, bike repair, battery, puncture, towing, inspection and roadside assistance.',
    ctaLabel: 'Browse All Services',
    ctaHref: '/services',
    maxItems: 8,
  },
  about: {
    title: HOME_COPY.aboutHeading,
    description1: HOME_COPY.aboutIntro,
    description2: HOME_COPY.aboutDetails,
    imageUrl: 'https://vpnztzzsyzgesnpihxsu.supabase.co/storage/v1/object/public/images/general/about-us-fiixup-1779454912831.webp',
    imageAlt: 'Fiixup doorstep mechanic repairing a vehicle',
    imageTitle: 'About Fiixup doorstep car and bike service',
    highlights: [
      { heading: 'Doorstep Convenience', text: 'Book service at home, office, apartment parking or roadside location.' },
      { heading: 'Transparent Pricing', text: 'Customers get clear pricing before work starts.' },
      { heading: 'Warranty Support', text: 'Selected repairs are covered with Fiixup warranty support.' },
    ],
    stats: [],
  },
  cityCoverage: {
    heading: HOME_COPY.coverageHeading,
    subtext: HOME_COPY.coverageText,
    expansionText: HOME_COPY.coverageNote,
  },
  testimonials: {
    selectedReviewIds: [],
  },
  blog: {
    heading: 'Latest from Our Blog',
    subtext: 'Expert tips, maintenance guides and service insights to help you keep your car and bike in better condition.',
    ctaLabel: 'View All Articles',
  },
  contact: {
    heading: HOME_COPY.contactHeading,
    subtext: HOME_COPY.contactText,
  },
}

const DEFAULT_SEO: SeoForm = {
  meta_title: HOME_COPY.seoTitle,
  meta_description: HOME_COPY.seoDescription,
  meta_keywords: 'doorstep car repair, bike repair at home, mobile mechanic, roadside assistance, Fiixup',
  canonical_url: 'https://fiixup.in/',
  og_image_url: 'https://fiixup.in/assets/og-image.webp',
  schema_json: '{}',
  is_active: true,
  is_indexed: true,
}

const EMPTY_STATS: DbStats = {
  serviceCategories: 0,
  cityHubs: 0,
  brandReviews: 0,
  blogPosts: 0,
}

function objectValue(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function stringValue(value: unknown, fallback = '') {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

function numberValue(value: unknown, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function stringArray(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) return [...fallback]
  const rows = value.map((item) => stringValue(item).trim()).filter(Boolean)
  return rows.length ? rows : [...fallback]
}

function pairArray(value: unknown, fallback: Pair[]) {
  if (!Array.isArray(value)) return [...fallback]
  const rows = value
    .map((item) => objectValue(item))
    .map((item) => ({ heading: stringValue(item.heading ?? item.title).trim(), text: stringValue(item.text ?? item.description).trim() }))
    .filter((item) => item.heading || item.text)
  return rows.length ? rows : [...fallback]
}

function statArray(value: unknown, fallback: Stat[]) {
  if (!Array.isArray(value)) return [...fallback]
  const rows = value
    .map((item) => objectValue(item))
    .map((item) => ({ value: stringValue(item.value).trim(), label: stringValue(item.label).trim() }))
    .filter((item) => item.value || item.label)
  return rows.length ? rows : [...fallback]
}

function mergeHomeData(value: unknown): HomePageData {
  const pd = objectValue(value)
  const hero = objectValue(pd.hero)
  const services = objectValue(pd.services)
  const about = objectValue(pd.about)
  const cityCoverage = objectValue(pd.cityCoverage)
  const testimonials = objectValue(pd.testimonials)
  const blog = objectValue(pd.blog)
  const contact = objectValue(pd.contact)
  const features = stringArray(hero.features, DEFAULT_HOME_DATA.hero.features)
  const legacyFeatures = features[0] === 'Certified car and bike mechanics' && features[1] === 'Transparent pricing before work starts'

  return {
    ...readHomepageSections(pd, about.howItWorksHeading),
    hero: {
      heading: homeCopy(hero.heading, HOME_COPY.heroHeading, LEGACY_HOME_COPY.heroHeading),
      subheading: homeCopy(hero.subheading, HOME_COPY.heroText, LEGACY_HOME_COPY.heroText),
      features: legacyFeatures ? DEFAULT_HOME_DATA.hero.features : features,
      primaryCtaLabel: stringValue(hero.primaryCtaLabel, DEFAULT_HOME_DATA.hero.primaryCtaLabel),
      primaryCtaHref: homeBookingHref(hero.primaryCtaHref),
      secondaryCtaLabel: stringValue(hero.secondaryCtaLabel, DEFAULT_HOME_DATA.hero.secondaryCtaLabel),
      imageUrl: stringValue(hero.imageUrl, DEFAULT_HOME_DATA.hero.imageUrl),
      imageAlt: stringValue(hero.imageAlt, DEFAULT_HOME_DATA.hero.imageAlt),
      useGalleryPhoto: hero.useGalleryPhoto !== false,
      formTitle: homeCopy(hero.formTitle, HOME_COPY.formTitle, LEGACY_HOME_COPY.formTitle),
      formSubtitle: homeCopy(hero.formSubtitle, HOME_COPY.formSubtitle, LEGACY_HOME_COPY.formSubtitle),
      successTitle: stringValue(hero.successTitle, DEFAULT_HOME_DATA.hero.successTitle),
      successText: stringValue(hero.successText, DEFAULT_HOME_DATA.hero.successText),
    },
    services: {
      heading: stringValue(services.heading, DEFAULT_HOME_DATA.services.heading),
      subtext: stringValue(services.subtext, DEFAULT_HOME_DATA.services.subtext),
      ctaLabel: stringValue(services.ctaLabel, DEFAULT_HOME_DATA.services.ctaLabel),
      ctaHref: stringValue(services.ctaHref, DEFAULT_HOME_DATA.services.ctaHref),
      maxItems: numberValue(services.maxItems, DEFAULT_HOME_DATA.services.maxItems),
    },
    about: {
      title: homeCopy(about.title, HOME_COPY.aboutHeading, LEGACY_HOME_COPY.aboutHeading),
      description1: homeCopy(about.description1, HOME_COPY.aboutIntro, LEGACY_HOME_COPY.aboutIntro),
      description2: homeCopy(about.description2, HOME_COPY.aboutDetails, LEGACY_HOME_COPY.aboutDetails),
      imageUrl: stringValue(about.imageUrl, DEFAULT_HOME_DATA.about.imageUrl),
      imageAlt: stringValue(about.imageAlt, DEFAULT_HOME_DATA.about.imageAlt),
      imageTitle: stringValue(about.imageTitle, DEFAULT_HOME_DATA.about.imageTitle),
      highlights: pairArray(about.highlights, DEFAULT_HOME_DATA.about.highlights),
      stats: statArray(about.stats, DEFAULT_HOME_DATA.about.stats),
    },
    cityCoverage: {
      heading: homeCopy(cityCoverage.heading, HOME_COPY.coverageHeading, LEGACY_HOME_COPY.coverageHeading),
      subtext: homeCopy(cityCoverage.subtext, HOME_COPY.coverageText, LEGACY_HOME_COPY.coverageText),
      expansionText: homeCopy(cityCoverage.expansionText, HOME_COPY.coverageNote, LEGACY_HOME_COPY.coverageNote),
    },
    testimonials: {
      selectedReviewIds: stringArray(testimonials.selectedReviewIds, []),
    },
    blog: {
      heading: stringValue(blog.heading, DEFAULT_HOME_DATA.blog.heading),
      subtext: stringValue(blog.subtext, DEFAULT_HOME_DATA.blog.subtext),
      ctaLabel: stringValue(blog.ctaLabel, DEFAULT_HOME_DATA.blog.ctaLabel),
    },
    contact: {
      heading: homeCopy(contact.heading, HOME_COPY.contactHeading, LEGACY_HOME_COPY.contactHeading),
      subtext: homeCopy(contact.subtext, HOME_COPY.contactText, LEGACY_HOME_COPY.contactText),
    },
  }
}

function safeJson(value: unknown) {
  try {
    return JSON.stringify(value ?? {}, null, 2)
  } catch {
    return '{}'
  }
}

function parseJsonObject(value: string) {
  try {
    const parsed = JSON.parse(value || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

function Field({ label, value, onChange, placeholder, help }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; help?: string }) {
  return (
    <label className="space-y-1">
      <span className="admin-label">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="admin-input" />
      {help && <p className="text-xs text-[#6b7280] leading-relaxed">{help}</p>}
    </label>
  )
}

function TextArea({ label, value, onChange, rows = 3, help }: { label: string; value: string; onChange: (value: string) => void; rows?: number; help?: string }) {
  return (
    <label className="space-y-1">
      <span className="admin-label">{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={rows} className="admin-input resize-y" />
      {help && <p className="text-xs text-[#6b7280] leading-relaxed">{help}</p>}
    </label>
  )
}

function PairEditor({ label, rows, onChange, maxRows }: { label: string; rows: Pair[]; onChange: (rows: Pair[]) => void; maxRows?: number }) {
  const update = (index: number, patch: Partial<Pair>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index))
  const add = () => onChange([...rows, { heading: '', text: '' }])

  return (
    <div className="md:col-span-2 space-y-2">
      <span className="admin-label">{label}</span>
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={index} className="flex gap-2 items-start rounded-xl border border-[#2a2d3e] bg-[#11131c] p-3">
            <div className="flex-1 grid gap-2">
              <input
                aria-label={`${label} ${index + 1} heading`}
                value={row.heading}
                onChange={(event) => update(index, { heading: event.target.value })}
                placeholder="Heading"
                className="admin-input"
              />
              <textarea
                aria-label={`${label} ${index + 1} description`}
                value={row.text}
                onChange={(event) => update(index, { text: event.target.value })}
                placeholder="Description"
                rows={2}
                className="admin-input resize-y"
              />
            </div>
            <button type="button" aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} onClick={() => remove(index)} className="admin-btn-danger flex-shrink-0 mt-1">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-[#6b7280] italic">No rows yet.</p>}
      </div>
      <button type="button" onClick={add} disabled={maxRows !== undefined && rows.length >= maxRows} className="admin-btn-secondary">
        <Plus className="w-3.5 h-3.5" /> Add Row
      </button>
    </div>
  )
}

function StatEditor({ label, rows, onChange, help }: { label: string; rows: Stat[]; onChange: (rows: Stat[]) => void; help?: string }) {
  const update = (index: number, patch: Partial<Stat>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index))
  const add = () => onChange([...rows, { value: '', label: '' }])

  return (
    <div className="md:col-span-2 space-y-2">
      <span className="admin-label">{label}</span>
      {help && <p className="text-xs text-[#6b7280] leading-relaxed">{help}</p>}
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={index} className="flex gap-2 items-center rounded-xl border border-[#2a2d3e] bg-[#11131c] p-3">
            <input
              value={row.value}
              onChange={(event) => update(index, { value: event.target.value })}
              placeholder="Value, e.g. 30-Day"
              className="admin-input w-40 flex-shrink-0"
            />
            <input
              value={row.label}
              onChange={(event) => update(index, { label: event.target.value })}
              placeholder="Label, e.g. Warranty Support"
              className="admin-input flex-1"
            />
            <button type="button" onClick={() => remove(index)} className="admin-btn-danger flex-shrink-0">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-[#6b7280] italic">No stats yet.</p>}
      </div>
      <button type="button" onClick={add} className="admin-btn-secondary">
        <Plus className="w-3.5 h-3.5" /> Add Stat
      </button>
    </div>
  )
}

function SectionCard({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string
  description: string
  icon: ElementType
  children: ReactNode
}) {
  return (
    <section className="admin-card p-5 space-y-4">
      <div className="flex items-start gap-3 border-b border-[#2a2d3e] pb-4">
        <div className="bg-blue-500/10 p-2 rounded-xl flex-shrink-0">
          <Icon className="w-5 h-5 text-blue-400" />
        </div>
        <div>
          <h2 className="text-white font-semibold">{title}</h2>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

export default function HomepageEditorPage() {
  const sb = getBrowserClient()
  const [seo, setSeo] = useState<SeoForm>(DEFAULT_SEO)
  const [homeData, setHomeData] = useState<HomePageData>(DEFAULT_HOME_DATA)
  const [savedPageData, setSavedPageData] = useState<Record<string, unknown>>({})
  const [dbStats, setDbStats] = useState<DbStats>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const pageData = useMemo(() => {
    const preserved = { ...savedPageData }
    for (const [key, section] of Object.entries(homeData)) {
      preserved[key] = { ...objectValue(savedPageData[key]), ...section }
    }
    return preserved
  }, [homeData, savedPageData])

  const fetchHomepage = useCallback(async () => {
    setLoading(true)

    const [homeResult, serviceResult, cityResult, reviewResult, postResult] = await Promise.all([
      sb
        .from('seo_pages')
        .select('id,url_path,page_type,meta_title,meta_description,meta_keywords,canonical_url,og_image_url,page_data,schema_json,is_active,is_indexed,updated_at')
        .eq('url_path', '/')
        .maybeSingle(),
      sb.from('service_categories').select('id', { count: 'exact', head: true }),
      sb.from('seo_pages').select('id', { count: 'exact', head: true }).eq('page_type', 'city_hub').eq('is_active', true),
      sb.from('review_sources').select('id', { count: 'exact', head: true }),
      sb.from('posts').select('id', { count: 'exact', head: true }),
    ])

    setLoading(false)

    if (homeResult.error) {
      showToast('error', homeResult.error.message)
      return
    }

    const row = (homeResult.data ?? null) as unknown as HomepageRow | null
    setSeo({
      meta_title: homeCopy(row?.meta_title, HOME_COPY.seoTitle, LEGACY_HOME_COPY.seoTitle),
      meta_description: refreshHomeSeoDescription(row?.meta_description),
      meta_keywords: stringValue(row?.meta_keywords, DEFAULT_SEO.meta_keywords),
      canonical_url: stringValue(row?.canonical_url, DEFAULT_SEO.canonical_url),
      og_image_url: stringValue(row?.og_image_url, DEFAULT_SEO.og_image_url),
      schema_json: safeJson(row?.schema_json ?? {}),
      is_active: row?.is_active !== false,
      is_indexed: row?.is_indexed !== false,
    })
    setSavedPageData(objectValue(row?.page_data))
    setHomeData(mergeHomeData(row?.page_data))
    setDbStats({
      serviceCategories: serviceResult.count ?? 0,
      cityHubs: cityResult.count ?? 0,
      brandReviews: reviewResult.count ?? 0,
      blogPosts: postResult.count ?? 0,
    })
  }, [sb])

  useEffect(() => {
    fetchHomepage()
  }, [fetchHomepage])

  const updateHero = (next: Partial<HomePageData['hero']>) => setHomeData((current) => ({ ...current, hero: { ...current.hero, ...next } }))
  const updateServices = (next: Partial<HomePageData['services']>) => setHomeData((current) => ({ ...current, services: { ...current.services, ...next } }))
  const updateAbout = (next: Partial<HomePageData['about']>) => setHomeData((current) => ({ ...current, about: { ...current.about, ...next } }))
  const updateCoverage = (next: Partial<HomePageData['cityCoverage']>) => setHomeData((current) => ({ ...current, cityCoverage: { ...current.cityCoverage, ...next } }))
  const updateTestimonialIds = (ids: string[]) => setHomeData((current) => ({ ...current, testimonials: { selectedReviewIds: ids } }))
  const updateBlog = (next: Partial<HomePageData['blog']>) => setHomeData((current) => ({ ...current, blog: { ...current.blog, ...next } }))
  const updateContact = (next: Partial<HomePageData['contact']>) => setHomeData((current) => ({ ...current, contact: { ...current.contact, ...next } }))
  const updateContent = (section: 'trust' | 'bookingGuide' | 'faq', patch: Partial<HomePageData[typeof section]>) =>
    setHomeData((current) => ({ ...current, [section]: { ...current[section], ...patch } }))
  const updateBrands = (patch: Partial<HomePageData['brands']>) =>
    setHomeData((current) => ({ ...current, brands: { ...current.brands, ...patch } }))

  const saveHomepage = async () => {
    const schemaJson = parseJsonObject(seo.schema_json)
    if (!schemaJson) {
      showToast('error', 'schema_json invalid hai. Please valid JSON rakho.')
      return
    }

    setSaving(true)
    const payload = {
      url_path: '/',
      page_type: 'home',
      meta_title: seo.meta_title.trim(),
      meta_description: seo.meta_description.trim(),
      meta_keywords: seo.meta_keywords.trim(),
      canonical_url: seo.canonical_url.trim() || 'https://fiixup.in/',
      og_image_url: seo.og_image_url.trim() || null,
      schema_json: schemaJson,
      page_data: pageData,
      is_active: seo.is_active,
      is_indexed: seo.is_indexed,
      updated_at: new Date().toISOString(),
    }

    const { error } = await sb.from('seo_pages').upsert(payload, { onConflict: 'url_path' })
    setSaving(false)

    if (error) {
      showToast('error', error.message)
      return
    }

    const revalidate = await revalidateSeoPages()
    showToast('success', revalidate.success ? 'Homepage saved and live cache cleared.' : 'Homepage saved. Live site may update within 1 hour.')
    fetchHomepage()
  }

  if (loading) {
    return (
      <div className="admin-card p-8 text-center text-[#94a3b8]">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Loading full homepage editor...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
<Database className="w-6 h-6 text-blue-400" />            Full Homepage Editor
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Edit homepage copy and booking settings. Use Page Builder to reorder or hide sections.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/page-builder" className="admin-btn-secondary">Open Page Builder</Link>
          <button type="button" onClick={fetchHomepage} className="admin-btn-secondary">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button type="button" onClick={saveHomepage} disabled={saving} className="admin-btn-primary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Homepage
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="admin-card p-4 text-center"><Database className="w-5 h-5 text-blue-400 mx-auto mb-2" /><p className="text-2xl font-extrabold text-white">{dbStats.serviceCategories}</p><p className="text-xs text-[#6b7280]">Service category cards</p></div>
        <div className="admin-card p-4 text-center"><MapPin className="w-5 h-5 text-green-400 mx-auto mb-2" /><p className="text-2xl font-extrabold text-white">{dbStats.cityHubs}</p><p className="text-xs text-[#6b7280]">City coverage cards</p></div>
        <div className="admin-card p-4 text-center"><Star className="w-5 h-5 text-yellow-400 mx-auto mb-2" /><p className="text-2xl font-extrabold text-white">{dbStats.brandReviews}</p><p className="text-xs text-[#6b7280]">Review sources</p></div>
        <div className="admin-card p-4 text-center"><FileText className="w-5 h-5 text-purple-400 mx-auto mb-2" /><p className="text-2xl font-extrabold text-white">{dbStats.blogPosts}</p><p className="text-xs text-[#6b7280]">Blog posts</p></div>
      </div>

      <SectionCard title="SEO + Schema" description="Controls Next.js metadata and homepage JSON-LD schema from seo_pages." icon={Settings}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Meta Title" value={seo.meta_title} onChange={(value) => setSeo({ ...seo, meta_title: value })} />
          <Field label="Canonical URL" value={seo.canonical_url} onChange={(value) => setSeo({ ...seo, canonical_url: value })} />
          <TextArea label="Meta Description" value={seo.meta_description} onChange={(value) => setSeo({ ...seo, meta_description: value })} rows={3} />
          <TextArea label="Meta Keywords" value={seo.meta_keywords} onChange={(value) => setSeo({ ...seo, meta_keywords: value })} rows={3} />
          <Field label="OG Image URL" value={seo.og_image_url} onChange={(value) => setSeo({ ...seo, og_image_url: value })} />
          <div className="flex flex-wrap gap-4 pt-6">
            <label className="flex items-center gap-2 text-sm text-[#cbd5e1]"><input type="checkbox" checked={seo.is_active} onChange={(event) => setSeo({ ...seo, is_active: event.target.checked })} /> Active</label>
            <label className="flex items-center gap-2 text-sm text-[#cbd5e1]"><input type="checkbox" checked={seo.is_indexed} onChange={(event) => setSeo({ ...seo, is_indexed: event.target.checked })} /> Indexed</label>
          </div>
          <div className="md:col-span-2"><TextArea label="schema_json" value={seo.schema_json} onChange={(value) => setSeo({ ...seo, schema_json: value })} rows={8} help="Valid JSON object only. For multiple schema objects, use @graph inside this object." /></div>
        </div>
      </SectionCard>

      <SectionCard title="Hero and booking form" description="The homepage uses one booking form in the hero. Its city list comes from Cities." icon={Star}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Heading / H1" value={homeData.hero.heading} onChange={(value) => updateHero({ heading: value })} />
          <div className="md:col-span-2"><TextArea label="Subheading" value={homeData.hero.subheading} onChange={(value) => updateHero({ subheading: value })} rows={3} /></div>
          {[0, 1].map((index) => <Field key={index} label={`Hero feature ${index + 1}`} value={homeData.hero.features[index] ?? ''}
            onChange={(value) => {
              const features = [...homeData.hero.features]
              features[index] = value
              updateHero({ features })
            }} />)}
          <Field label="Primary CTA Label" value={homeData.hero.primaryCtaLabel} onChange={(value) => updateHero({ primaryCtaLabel: value })} />
          <Field label="Primary CTA URL" value={homeData.hero.primaryCtaHref} onChange={(value) => updateHero({ primaryCtaHref: value })} help="Use #hero-booking to jump to the form, or enter an internal page path." />
          <Field label="Secondary CTA Label" value={homeData.hero.secondaryCtaLabel} onChange={(value) => updateHero({ secondaryCtaLabel: value })} />
          <label className="flex items-center gap-2 text-sm text-[#cbd5e1]">
            <input type="checkbox" checked={homeData.hero.useGalleryPhoto} onChange={(event) => updateHero({ useGalleryPhoto: event.target.checked })} />
            Use the latest service gallery photo in the hero
          </label>
          <Field label="Hero Image URL" value={homeData.hero.imageUrl} onChange={(value) => updateHero({ imageUrl: value })} />
          <Field label="Hero Image Alt" value={homeData.hero.imageAlt} onChange={(value) => updateHero({ imageAlt: value })} />
          <Field label="Hero Form Title" value={homeData.hero.formTitle} onChange={(value) => updateHero({ formTitle: value })} />
          <Field label="Hero Form Subtitle" value={homeData.hero.formSubtitle} onChange={(value) => updateHero({ formSubtitle: value })} />
          <Field label="Success Title" value={homeData.hero.successTitle} onChange={(value) => updateHero({ successTitle: value })} />
          <div className="md:col-span-2"><TextArea label="Success Text" value={homeData.hero.successText} onChange={(value) => updateHero({ successText: value })} rows={2} /></div>
        </div>
      </SectionCard>

      <SectionCard title="Services Section" description="Controls section text and max items. Actual cards come from service_categories master table." icon={Database}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Heading" value={homeData.services.heading} onChange={(value) => updateServices({ heading: value })} />
          <Field label="CTA Label" value={homeData.services.ctaLabel} onChange={(value) => updateServices({ ctaLabel: value })} />
          <Field label="CTA URL" value={homeData.services.ctaHref} onChange={(value) => updateServices({ ctaHref: value })} />
          <Field label="Max Cards" value={String(homeData.services.maxItems)} onChange={(value) => updateServices({ maxItems: Number(value) || 8 })} />
          <div className="md:col-span-2"><TextArea label="Subtext" value={homeData.services.subtext} onChange={(value) => updateServices({ subtext: value })} rows={3} /></div>
        </div>
      </SectionCard>

      <SectionCard title="About Fiixup" description="Edit the company introduction, service approach, photo and verified figures." icon={ImageIcon}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Title" value={homeData.about.title} onChange={(value) => updateAbout({ title: value })} />
          <Field label="Image URL" value={homeData.about.imageUrl} onChange={(value) => updateAbout({ imageUrl: value })} />
          <Field label="Image Alt" value={homeData.about.imageAlt} onChange={(value) => updateAbout({ imageAlt: value })} />
          <Field label="Image Title" value={homeData.about.imageTitle} onChange={(value) => updateAbout({ imageTitle: value })} />
          <div className="md:col-span-2"><TextArea label="Description 1" value={homeData.about.description1} onChange={(value) => updateAbout({ description1: value })} rows={4} /></div>
          <div className="md:col-span-2"><TextArea label="Description 2" value={homeData.about.description2} onChange={(value) => updateAbout({ description2: value })} rows={4} /></div>
          <PairEditor label="Highlights" rows={homeData.about.highlights} onChange={(rows) => updateAbout({ highlights: rows })} />
          <StatEditor label="Stats" rows={homeData.about.stats} onChange={(rows) => updateAbout({ stats: rows })} />
        </div>
      </SectionCard>

      <SectionCard title="City and neighbourhood coverage" description="Homepage cards come from published city hubs. Update service areas in Cities and Areas." icon={MapPin}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Heading" value={homeData.cityCoverage.heading} onChange={(value) => updateCoverage({ heading: value })} />
          <Field label="Coverage note" value={homeData.cityCoverage.expansionText} onChange={(value) => updateCoverage({ expansionText: value })} />
          <div className="md:col-span-2"><TextArea label="Subtext" value={homeData.cityCoverage.subtext} onChange={(value) => updateCoverage({ subtext: value })} rows={4} /></div>
        </div>
      </SectionCard>

      <SectionCard title="Vehicle brands" description="Published brand pages supply the names, logos and destinations." icon={Database}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Heading" value={homeData.brands.heading} onChange={(value) => updateBrands({ heading: value })} />
          <label className="flex items-center gap-2 text-sm text-[#cbd5e1]">
            <input type="checkbox" checked={homeData.brands.linkBrands} onChange={(event) => updateBrands({ linkBrands: event.target.checked })} />
            Link logos and names to their brand pages
          </label>
          <div className="md:col-span-2"><TextArea label="Introduction" value={homeData.brands.text} onChange={(value) => updateBrands({ text: value })} /></div>
          <Link href="/brands" className="admin-btn-secondary w-fit">Manage brand pages</Link>
        </div>
      </SectionCard>

      {([
        { key: 'trust', title: 'Trust strip', description: 'Set the short promises shown below the hero.', itemLabel: 'Trust points', icon: ShieldCheck },
        { key: 'bookingGuide', title: 'How booking works', description: 'Explain the request, confirmation and repair steps in order.', itemLabel: 'Booking steps', icon: ListChecks },
        { key: 'faq', title: 'Booking FAQs', description: 'Answer common questions people have before they send a request.', itemLabel: 'Questions and answers', icon: FileText },
      ] as const).map(({ key, title, description, itemLabel, icon }) => (
        <SectionCard key={key} title={title} description={description} icon={icon}>
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Heading" value={homeData[key].heading} onChange={(value) => updateContent(key, { heading: value })} />
            <TextArea label="Introduction" value={homeData[key].text} onChange={(value) => updateContent(key, { text: value })} rows={2} />
            <PairEditor label={itemLabel} rows={homeData[key].items} onChange={(items) => updateContent(key, { items })} maxRows={8} />
          </div>
        </SectionCard>
      ))}

      <SectionCard title="Testimonials" description="Pick exactly which review_sources entries appear on the homepage, instead of an automatic, uncurated selection." icon={Star}>
        <HomepageTestimonialPicker
          selectedIds={homeData.testimonials.selectedReviewIds}
          onChange={updateTestimonialIds}
        />
      </SectionCard>

      <SectionCard title="Blog Section" description="Controls blog section heading/subtext/CTA text. Posts themselves come from the posts table." icon={FileText}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Blog Heading" value={homeData.blog.heading} onChange={(value) => updateBlog({ heading: value })} />
          <Field label="Blog CTA Label" value={homeData.blog.ctaLabel} onChange={(value) => updateBlog({ ctaLabel: value })} />
          <div className="md:col-span-2"><TextArea label="Blog Subtext" value={homeData.blog.subtext} onChange={(value) => updateBlog({ subtext: value })} rows={3} /></div>
        </div>
      </SectionCard>

      <SectionCard title="Contact and urgent support" description="Edit the contact section copy. Phone, WhatsApp and email are managed in Site Settings." icon={Phone}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Heading" value={homeData.contact.heading} onChange={(value) => updateContact({ heading: value })} />
          <div className="md:col-span-2"><TextArea label="Subtext" value={homeData.contact.subtext} onChange={(value) => updateContact({ subtext: value })} rows={4} /></div>
        </div>
      </SectionCard>

      <SectionCard title="Generated page_data Preview" description="Read-only preview of the JSON that will be saved to seo_pages.page_data." icon={FileText}>
        <textarea value={safeJson(pageData)} readOnly rows={18} className="admin-input font-mono text-xs resize-y" />
      </SectionCard>
    </div>
  )
}
