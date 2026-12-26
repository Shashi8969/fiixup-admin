'use client'
// app/(admin)/city-service-pages/[id]/page.tsx
// COMPLETE CSP editor — all related tables:
// city_service_pages + csp_pricing_rows + csp_testimonials
// csp_faqs + csp_related_services + service_categories + seo_pages

import { useEffect, useState, useCallback } from 'react'
import { useParams }        from 'next/navigation'
import Link                 from 'next/link'
import { getBrowserClient } from '@/lib/supabase'
import { Field }            from '@/components/ui/Field'
import { ImagePickerField } from '@/components/media/ImagePickerField'
import { SeoMetaPanel }     from '@/components/seo/SeoMetaPanel'
import { SchemaMultiSelector } from '@/components/schema/SchemaMultiSelector'
import { AdminBackButton }  from '@/components/navigation/AdminBackButton'
import { LivePagePreview } from '@/components/preview/LivePagePreview'
import { ReviewLibraryPicker, CspRelatedServicePicker } from '@/components/location-services/editor/LocationServiceContentPickers'
import { publicSiteUrl } from '@/lib/public-site'
import type { SchemaEntityType } from '@/utils/schema/schemaTypes'
import { showToast }        from '@/components/ui/Toast'
import { BlockEditor }      from '@/components/posts/editor/BlockEditor'
import { ImportContentModal } from '@/components/posts/editor/ImportContentModal'
import { LinkOptionsProvider } from '@/components/posts/editor/LinkOptionsContext'
import type { Block }       from '@/components/posts/editor/types'
import { toBlocks, stripIds } from '@/utils/posts/blockUtils'
import {
  saveCityServicePage,
  saveCspPricingRow,   addCspPricingRow,   deleteCspPricingRow,
  saveCspFaq,          addCspFaq,          deleteCspFaq,
} from '@/lib/actions'
import {
  ArrowLeft, Globe, Layers, Loader2, RefreshCw,
  ExternalLink, Plus, Trash2, Save,
  ChevronDown, ChevronRight, ClipboardPaste,
} from 'lucide-react'
import { clsx } from 'clsx'
import { JsonArrayBuilder } from '@/components/ui/JsonArrayBuilder'
import {
  AddRowBtn,
  ChildRow,
  Empty,
  SectionHeader,
  Toggle,
  s,
} from '@/components/city-service-pages/editor/CityServicePageEditorParts'

// ── Tabs — covers every table ──────────────────────────────────────────────────
const TABS = [
  { id: 'seo',         label: 'SEO'          },
  { id: 'preview',     label: 'Preview'      },
  { id: 'hero',        label: 'Hero'         },
  { id: 'schema',      label: 'Schema'       },
  { id: 'about',       label: 'About'        },
  { id: 'json',        label: 'JSON Fields'  },
  { id: 'pricing',     label: 'Pricing'      },
  { id: 'testimonials',label: 'Testimonials' },
  { id: 'faqs',        label: 'FAQs'         },
  { id: 'related',     label: 'Related'      },
  { id: 'seo_content', label: 'SEO Content'  },
  { id: 'category',    label: 'Category Info'},
] as const
type TabId = typeof TABS[number]['id']

type Row = Record<string, unknown>

export default function CspEditorPage() {
  const { id: cspId } = useParams() as { id: string }
  const sb = getBrowserClient()

  const [csp,      setCsp]      = useState<Row | null>(null)
  const [cat,      setCat]      = useState<Row | null>(null)
  const [seoPage,  setSeoPage]  = useState<Row | null>(null)
  const [pricing,  setPricing]  = useState<Row[]>([])
  const [tests,    setTests]    = useState<Row[]>([])
  const [faqs,     setFaqs]     = useState<Row[]>([])
  const [related,  setRelated]  = useState<Row[]>([])
  const [tab,      setTab]      = useState<TabId>('seo')
  const [loading,  setLoading]  = useState(true)
  const [blocks,   setBlocks]   = useState<Block[]>([])
  const [savingBlocks, setSavingBlocks] = useState(false)
  const [showImport, setShowImport] = useState(false)

  // ── Fetch ALL ──────────────────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    setLoading(true)
    const { data } = await sb
      .from('city_service_pages')
      .select('*, service_categories(*), cities(name,phone,slug)')
      .eq('id', cspId)
      .single()
    if (!data) { setLoading(false); return }
    setCsp(data)
    setCat(data.service_categories as Row ?? null)
    setBlocks(toBlocks(data.content_blocks))

    const [p, t, f, r, sp] = await Promise.all([
      sb.from('csp_pricing_rows')   .select('*').eq('city_service_page_id', cspId).order('sort_order'),
      sb.from('csp_testimonials')   .select('*').eq('city_service_page_id', cspId).order('sort_order'),
      sb.from('csp_faqs')           .select('*').eq('city_service_page_id', cspId).order('sort_order'),
      sb.from('csp_related_services').select('*').eq('city_service_page_id', cspId).order('sort_order'),
      sb.from('seo_pages')          .select('url_path,page_type,is_active,is_indexed,updated_at')
        .eq('city_service_page_id', cspId).single(),
    ])

    setPricing(p.data ?? [])
    setTests  (t.data ?? [])
    setFaqs   (f.data ?? [])
    setRelated(r.data ?? [])
    setSeoPage(sp.data ?? null)
    setLoading(false)
  }, [cspId])

  useEffect(() => { fetchAll() }, [fetchAll])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
    </div>
  )
  if (!csp) return <div className="text-red-400 p-8">CSP not found: {cspId}</div>

  const citySlug     = s(csp.city_slug)
  const categorySlug = s(csp.category_slug)
  const liveUrl      = publicSiteUrl(`/${citySlug}/services/${categorySlug}`)

  // ── Save helpers ───────────────────────────────────────────────────────────
  const save = (field: string) => async (val: unknown) => {
    const r = await saveCityServicePage(cspId, citySlug, categorySlug, { [field]: val })
    if (r.success) { setCsp(p => p ? { ...p, [field]: val } : p); showToast('success', r.message) }
    else showToast('error', r.error)
    return r
  }
  const saveNum = (field: string) => async (val: string) => {
    const n = parseFloat(val) || 0
    const r = await saveCityServicePage(cspId, citySlug, categorySlug, { [field]: n })
    if (r.success) { setCsp(p => p ? { ...p, [field]: n } : p); showToast('success', r.message) }
    else showToast('error', r.error)
    return r
  }
  const saveBool = async (field: string, val: boolean) => {
    const r = await saveCityServicePage(cspId, citySlug, categorySlug, { [field]: val })
    if (r.success) { setCsp(p => p ? { ...p, [field]: val } : p); showToast('success', r.message) }
    else showToast('error', r.error)
  }
  const savePatch = async (patch: Record<string, unknown>) => {
    const r = await saveCityServicePage(cspId, citySlug, categorySlug, patch)
    if (r.success) setCsp(p => p ? { ...p, ...patch } : p)
    return r
  }

  const saveContentBlocks = async (bl: Block[]) => {
    setSavingBlocks(true)
    const stripped = stripIds(bl)
    const r = await saveCityServicePage(cspId, citySlug, categorySlug, { content_blocks: stripped })
    setSavingBlocks(false)
    if (!r.success) { showToast('error', r.error); return }
    setBlocks(bl)
    setCsp(p => p ? { ...p, content_blocks: stripped } : p)
    showToast('success', 'Content blocks saved')
  }

  const saveJson = (field: string) => async (val: string) => {
    try {
      const parsed = JSON.parse(val)
      const r = await saveCityServicePage(cspId, citySlug, categorySlug, { [field]: parsed })
      if (r.success) { setCsp(p => p ? { ...p, [field]: parsed } : p); showToast('success', r.message) }
      else showToast('error', r.error)
      return r
    } catch { return { success: false as const, error: 'Invalid JSON' } }
  }

  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <AdminBackButton fallbackHref={`/cities/${citySlug}`}
            className="p-2 rounded-lg hover:bg-[#2a2d3e] text-[#6b7280] hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </AdminBackButton>
          <div>
            <h1 className="admin-page-title flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              {s(cat?.title ?? categorySlug)}
              <span className="text-[#6b7280] font-normal text-sm">in {s((csp.cities as Row)?.name ?? citySlug)}</span>
            </h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-xs bg-[#2a2d3e] text-[#94a3b8] px-2 py-0.5 rounded-full">
                /{citySlug}/services/{categorySlug}
              </span>
              <Toggle value={Boolean(csp.is_active)}    onChange={v => saveBool('is_active', v)}    label="Active"       />
              <Toggle value={Boolean(csp.ai_generated)} onChange={v => saveBool('ai_generated', v)} label="AI Generated" />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchAll} className="admin-btn-secondary">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="admin-btn-secondary">
            <ExternalLink className="w-4 h-4" /> View Live
          </a>
        </div>
      </div>

      {/* ── Stats strip ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: 'Pricing Rows',  count: pricing.length  },
          { label: 'Testimonials',  count: tests.length    },
          { label: 'FAQs',          count: faqs.length     },
          { label: 'Related Svcs',  count: related.length  },
        ].map(item => (
          <div key={item.label} className="admin-card px-3 py-2 text-center">
            <p className="text-lg font-bold text-[#e2e8f0]">{item.count}</p>
            <p className="text-xs text-[#6b7280]">{item.label}</p>
          </div>
        ))}
      </div>

      {/* ── SEO page status ── */}
      {seoPage && (
        <div className="admin-card px-4 py-3 flex items-center gap-4 flex-wrap text-xs">
          <Globe className="w-4 h-4 text-blue-400 flex-shrink-0" />
          <span className="font-mono text-[#6b7280]">{s(seoPage.url_path)}</span>
          <span className={clsx('px-2 py-0.5 rounded-full font-semibold',
            seoPage.is_active ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400')}>
            {seoPage.is_active ? '✓ Active' : '✗ Inactive'}
          </span>
          <span className={clsx('px-2 py-0.5 rounded-full font-semibold',
            seoPage.is_indexed ? 'bg-blue-500/10 text-blue-400' : 'bg-yellow-500/10 text-yellow-400')}>
            {seoPage.is_indexed ? '✓ Indexed' : '✗ No-index'}
          </span>
          <span className="text-[#6b7280]">
            Updated: {new Date(s(seoPage.updated_at)).toLocaleDateString('en-IN')}
          </span>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 bg-[#1a1d27] border border-[#2a2d3e] rounded-xl p-1 flex-wrap">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={clsx('px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              tab === t.id ? 'tab-active' : 'tab-inactive')}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ════════════ SEO ════════════ */}
      {tab === 'seo' && (
        <SeoMetaPanel
          title={s(csp.meta_title)}
          description={s(csp.meta_description)}
          keywords={s(csp.meta_keywords)}
          urlPath={`/${citySlug}/services/${categorySlug}`}
          onSaveTitle={save('meta_title')}
          onSaveDescription={save('meta_description')}
          onSaveKeywords={save('meta_keywords')}
          extraFields={
            <>
              <Field label="Canonical URL" value={s(csp.canonical_url)} onSave={save('canonical_url')} />
              <ImagePickerField label="OG Image URL" value={s(csp.og_image_url)} onSave={save('og_image_url')} />
              <div className="grid grid-cols-2 gap-4">
                <Field label="Schema Rating"       value={s(csp.schema_aggregate_rating)} numeric onSave={saveNum('schema_aggregate_rating')} />
                <Field label="Schema Review Count" value={s(csp.schema_review_count)}     numeric onSave={saveNum('schema_review_count')} />
              </div>
            </>
          }
        />
      )}

      {/* ════════════ PREVIEW ════════════ */}
      {tab === 'preview' && (
        <LivePagePreview
          title={`City service preview — ${s(csp.category_title) || categorySlug}`}
          url={liveUrl}
          description="Loads the real Fiixup city-service category frontend page. Save changes first, then reload the preview to check the frontend design."
        />
      )}

      {/* ════════════ PREVIEW ════════════ */}
      {tab === 'preview' && (
        <LivePagePreview
          title={`City service preview — ${s(csp.category_title) || categorySlug}`}
          url={liveUrl}
          description="Loads the real Fiixup city-service category frontend page. Save changes first, then reload the preview to check the frontend design."
        />
      )}

      {/* ════════════ SCHEMA ════════════ */}
      {tab === 'schema' && (
        <SchemaMultiSelector
          kind="cityServicePage"
          record={csp}
          urlPath={`/${citySlug}/services/${categorySlug}`}
          faqs={faqs}
          blocks={blocks}
          selectedTypes={(Array.isArray(csp.schema_types) ? csp.schema_types : undefined) as SchemaEntityType[] | undefined}
          overrides={(csp.schema_overrides && typeof csp.schema_overrides === 'object' ? csp.schema_overrides : {}) as Record<string, unknown>}
          onSave={savePatch}
        />
      )}

      {/* ════════════ HERO ════════════ */}
      {tab === 'hero' && (
        <div className="admin-card p-6 space-y-4">
          <h2 className="admin-section-title">Hero Section</h2>
          <Field label="Hero Heading"    value={s(csp.hero_heading)}    onSave={save('hero_heading')} multiline rows={2} />
          <Field label="Hero Subheading" value={s(csp.hero_subheading)} onSave={save('hero_subheading')} multiline rows={3} />
          <Field label="Hero Badge Text" value={s(csp.hero_badge_text)} onSave={save('hero_badge_text')} />
        </div>
      )}

      {/* ════════════ ABOUT ════════════ */}
      {tab === 'about' && (
        <div className="admin-card p-6 space-y-4">
          <h2 className="admin-section-title">About Section</h2>
          <Field label="About Heading"    value={s(csp.about_heading)} onSave={save('about_heading')} />
          <Field label="About Paragraph 1" value={s(csp.about_para1)} onSave={save('about_para1')} multiline rows={5} />
          <Field label="About Paragraph 2" value={s(csp.about_para2)} onSave={save('about_para2')} multiline rows={5} />
          <div className="border-t border-[#2a2d3e] pt-4 space-y-4">
            <Field label="Pricing Intro"       value={s(csp.pricing_intro)}       onSave={save('pricing_intro')} multiline rows={2} />
            <Field label="Pricing Disclaimer"  value={s(csp.pricing_disclaimer)}  onSave={save('pricing_disclaimer')} multiline rows={2} />
          </div>
        </div>
      )}

      {/* ════════════ JSON FIELDS ════════════ */}
      {tab === 'json' && (
        <div className="space-y-4">
          <div className="admin-card p-4">
            <p className="text-xs text-[#6b7280] mb-4">
              These fields store structured data as JSON arrays. Edit carefully — invalid JSON will not save.
              Changes trigger the <code className="text-blue-400">trg_fn_csp_seo_page()</code> trigger automatically.
            </p>
          </div>
          {[
            {
              field: 'about_bullets', label: 'About Bullets', itemNoun: 'bullet',
              fields: [{ key: 'heading', label: 'Heading' }, { key: 'text', label: 'Text', type: 'textarea' as const }],
            },
            {
              field: 'service_highlights', label: 'Service Highlights', itemNoun: 'highlight',
              fields: [{ key: 'title', label: 'Title' }, { key: 'description', label: 'Description', type: 'textarea' as const }],
            },
            {
              field: 'why_choose_points', label: 'Why Choose Points', itemNoun: 'point',
              fields: [{ key: 'icon', label: 'Icon (lucide name)' }, { key: 'title', label: 'Title' }, { key: 'desc', label: 'Description', type: 'textarea' as const }],
            },
            {
              field: 'process_steps', label: 'Process Steps', itemNoun: 'step',
              fields: [{ key: 'step', label: 'Step Number/Label' }, { key: 'title', label: 'Title' }, { key: 'desc', label: 'Description', type: 'textarea' as const }],
            },
          ].map(({ field, label, itemNoun, fields }) => (
            <div key={field} className="admin-card p-5">
              <JsonArrayBuilder
                label={label}
                itemNoun={itemNoun}
                fields={fields}
                value={csp[field]}
                onSave={saveJson(field)}
              />
            </div>
          ))}
        </div>
      )}

      {/* ════════════ PRICING ════════════ */}
      {tab === 'pricing' && (
        <div className="space-y-4">
          <SectionHeader title="Pricing Rows" count={pricing.length}>
            <AddRowBtn
              fields={[
                { key: 'label',      label: 'Label',          type: 'text',    required: true },
                { key: 'price_from', label: 'Price From (₹)', type: 'number',  required: true },
                { key: 'price_to',   label: 'Price To (₹)',   type: 'number'  },
                { key: 'note',       label: 'Note',           type: 'text'    },
                { key: 'highlight',  label: 'Highlight (true/false)', type: 'text' },
                { key: 'sort_order', label: 'Sort Order',     type: 'number'  },
              ]}
              onAdd={async data => {
                const r = await addCspPricingRow(cspId, citySlug, categorySlug, data)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
            />
          </SectionHeader>
          {pricing.length === 0 && <Empty>No pricing rows yet.</Empty>}
          {pricing.map(row => (
            <ChildRow key={s(row.id)} row={row}
              preview={`${s(row.label)} — ₹${s(row.price_from)}${row.price_to ? `–₹${s(row.price_to)}` : '+'}`}
              fields={[
                { key: 'label',      label: 'Label',          type: 'text'   },
                { key: 'price_from', label: 'Price From (₹)', type: 'number' },
                { key: 'price_to',   label: 'Price To (₹)',   type: 'number' },
                { key: 'note',       label: 'Note',           type: 'textarea'},
                { key: 'highlight',  label: 'Highlight',      type: 'boolean'},
                { key: 'sort_order', label: 'Sort Order',     type: 'number' },
              ]}
              onSave={async (rowId, data) => {
                const r = await saveCspPricingRow(rowId, cspId, citySlug, categorySlug, data)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
              onDelete={async rowId => {
                const r = await deleteCspPricingRow(rowId, cspId, citySlug, categorySlug)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
            />
          ))}
        </div>
      )}

      {/* ════════════ TESTIMONIALS ════════════ */}
      {/* Picked from the shared review_sources library only — no free-text entry. */}
      {tab === 'testimonials' && (
        <ReviewLibraryPicker
          target={{
            table: 'csp_testimonials',
            idColumn: 'city_service_page_id',
            id: cspId,
            locationField: 'area',
            scopeLabel: 'category page',
          }}
          existing={tests}
          onRefresh={fetchAll}
        />
      )}

      {/* ════════════ FAQs ════════════ */}
      {tab === 'faqs' && (
        <div className="space-y-4">
          <SectionHeader title="FAQs" count={faqs.length}>
            <AddRowBtn
              fields={[
                { key: 'question',   label: 'Question',   type: 'textarea', required: true },
                { key: 'answer',     label: 'Answer',     type: 'textarea', required: true },
                { key: 'sort_order', label: 'Sort Order', type: 'number'  },
              ]}
              onAdd={async data => {
                const r = await addCspFaq(cspId, citySlug, categorySlug, data)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
            />
          </SectionHeader>
          {faqs.length === 0 && <Empty>No FAQs yet.</Empty>}
          {faqs.map(row => (
            <ChildRow key={s(row.id)} row={row}
              preview={s(row.question).slice(0, 80)}
              fields={[
                { key: 'question',   label: 'Question',   type: 'textarea'},
                { key: 'answer',     label: 'Answer',     type: 'textarea'},
                { key: 'sort_order', label: 'Sort Order', type: 'number'  },
              ]}
              onSave={async (rowId, data) => {
                const r = await saveCspFaq(rowId, cspId, citySlug, categorySlug, data)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
              onDelete={async rowId => {
                const r = await deleteCspFaq(rowId, cspId, citySlug, categorySlug)
                if (r.success) { fetchAll(); showToast('success', r.message) }
                else showToast('error', r.error)
                return r
              }}
            />
          ))}
        </div>
      )}

      {/* ════════════ RELATED SERVICES ════════════ */}
      {/* Picked from the live services catalog only — no free-text slug entry. */}
      {tab === 'related' && (
        <div className="space-y-4">
          <p className="text-xs text-[#6b7280] px-1">
            These appear as related service cards on /{citySlug}/services/{categorySlug}
          </p>
          <CspRelatedServicePicker
            cityServicePageId={cspId}
            existing={related}
            onRefresh={fetchAll}
          />
        </div>
      )}

      {/* ════════════ SEO CONTENT ════════════ */}
      {tab === 'seo_content' && (
        <div className="space-y-5">
          <LinkOptionsProvider>
            <div className="admin-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="admin-section-title">Content Blocks (recommended)</h2>
                  <p className="text-xs text-[#6b7280] mt-1">
                    Same paste/import + block editor as blog posts and location services — paste an
                    article and it&apos;s auto-converted into blocks below.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setShowImport(true)} className="admin-btn-secondary text-xs">
                    <ClipboardPaste className="w-4 h-4" /> Paste / Import Content
                  </button>
                  <button onClick={() => saveContentBlocks(blocks)} disabled={savingBlocks} className="admin-btn-primary text-xs">
                    {savingBlocks ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Save Content Blocks
                  </button>
                </div>
              </div>

              {showImport && (
                <ImportContentModal
                  hasExistingBlocks={blocks.length > 0}
                  onClose={() => setShowImport(false)}
                  onInsert={(newBlocks, mode) => {
                    setBlocks(mode === 'replace' ? newBlocks : [...blocks, ...newBlocks])
                    setShowImport(false)
                  }}
                />
              )}

              <BlockEditor serviceTools blocks={blocks} onChange={setBlocks} />

              <div className="flex justify-end">
                <button onClick={() => saveContentBlocks(blocks)} disabled={savingBlocks} className="admin-btn-primary">
                  {savingBlocks ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Save Content Blocks
                </button>
              </div>
            </div>
          </LinkOptionsProvider>

          <div className="admin-card p-6 space-y-4">
            <h2 className="admin-section-title">Legacy Fields (still supported)</h2>
            <Field label="SEO Intro Heading" value={s(csp.seo_intro_heading)} onSave={save('seo_intro_heading')} />
            <Field label="SEO Intro Body"    value={s(csp.seo_intro_body)}    onSave={save('seo_intro_body')} multiline rows={6} />
            <Field label="SEO Conclusion"    value={s(csp.seo_conclusion)}    onSave={save('seo_conclusion')} multiline rows={4} />
            <JsonArrayBuilder
              label="SEO Sections" itemNoun="section"
              fields={[{ key: 'heading', label: 'Heading' }, { key: 'body', label: 'Body', type: 'textarea' }]}
              value={csp.seo_sections}
              onSave={saveJson('seo_sections')}
            />
          </div>
        </div>
      )}

      {/* ════════════ CATEGORY INFO ════════════ */}
      {tab === 'category' && (
        <div className="space-y-4">
          {cat ? (
            <div className="admin-card p-6 space-y-4">
              <h2 className="admin-section-title">Linked Service Category</h2>
              <p className="text-xs text-[#6b7280]">
                This CSP is linked to <code className="text-blue-400">service_categories.id = {s(csp.service_category_id)}</code>.
                Editing here updates the global category (affects all cities). For city-specific content use the other tabs.
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Slug',        s(cat.slug)        ],
                  ['Title',       s(cat.title)       ],
                  ['Color',       s(cat.color)       ],
                  ['Icon',        s(cat.icon)        ],
                  ['Category Slug', s(cat.category_slug)],
                  ['Description', s(cat.description) ],
                ].map(([label, val]) => (
                  <div key={label} className="bg-[#0f1117] rounded-xl p-3">
                    <p className="text-xs text-[#6b7280] mb-1">{label}</p>
                    <p className="text-[#e2e8f0] text-sm font-medium truncate">{val || '—'}</p>
                  </div>
                ))}
              </div>
              <div className="border-t border-[#2a2d3e] pt-4">
                <p className="text-xs text-[#6b7280] mb-3">JSON fields on category (global):</p>
                {['benefits','pricing_summary','brands'].map(field => (
                  <div key={field} className="mb-4">
                    <label className="admin-label">{field}</label>
                    <pre className="bg-[#0f1117] rounded-lg p-3 text-xs text-[#6b7280] overflow-auto max-h-32">
                      {JSON.stringify(cat[field], null, 2) || '[]'}
                    </pre>
                  </div>
                ))}
                <Link
                  href={`/services`}
                  className="admin-btn-secondary inline-flex text-xs mt-2"
                >
                  Edit global service categories →
                </Link>
              </div>
            </div>
          ) : (
            <Empty>No category linked.</Empty>
          )}
        </div>
      )}
    </div>
  )
}

// ── Helpers ────────────────────────────────────────────────────────────────────
