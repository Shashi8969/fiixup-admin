'use client'
// components/areas/editor/AreaPageLayoutEditor.tsx
// Elementor-style visual section controller for Fiixup area hub pages.
// Keeps section ids in sync with fiixup_nextjs/lib/areaPageSections.ts.

import { useEffect, useMemo, useState } from 'react'
import {
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Loader2,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Smartphone,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react'
import { clsx } from 'clsx'
import { getBrowserClient } from '@/lib/supabase'
import { Toggle } from '@/components/location-services/editor/shared'

export type SectionSpacing = 'compact' | 'normal' | 'spacious'
export type SectionBackground = 'default' | 'white' | 'muted'
export type ServicesDefaultTab = 'emergency' | 'all' | 'car' | 'bike'

export type PageLayoutRow = {
  id: string
  visible: boolean
  heading: string | null
  subheading?: string | null
  badge?: string | null
  spacing?: SectionSpacing | null
  background?: SectionBackground | null
  mobileVisible?: boolean | null
  desktopVisible?: boolean | null
  defaultTab?: ServicesDefaultTab | null
  showCarBrands?: boolean | null
  showBikeBrands?: boolean | null
  selectedBrands?: string[] | null
}

type BrandOption = {
  brand_name: string
  slug: string
  vehicle_type: 'car' | 'bike'
}

type SectionMeta = {
  id: string
  label: string
  description: string
  headingHint: string
  subheadingHint?: string
  badgeHint?: string
  noHeading?: boolean
  linkedTabHint?: string
}

const SECTION_REGISTRY: SectionMeta[] = [
  {
    id: 'trust_marquee',
    label: 'Trust Marquee',
    description: 'Scrolling bar with ETA, token & warranty disclosures.',
    headingHint: '(scrolling strip — no heading)',
    noHeading: true,
  },
  {
    id: 'services',
    label: 'Services Available',
    description: 'Mobile-first shadcn-ui cards with Emergency / All / Car / Bike tabs.',
    headingHint: 'Doorstep Car & Bike Services in {Area}, {City}',
    subheadingHint: 'Showing urgent services first for faster booking in {Area}.',
    badgeHint: 'Available Right Now',
  },
  {
    id: 'about',
    label: 'About & Local Tips',
    description: 'Local insight, city driving tips, driver checklist & verified rates.',
    headingHint: '(edit via About tab → About Heading)',
    noHeading: true,
    linkedTabHint: 'Edit copy in Details / About / Stats & Trust tabs.',
  },
  {
    id: 'brands',
    label: 'Car & Bike Brands',
    description: 'Brand logo cards linking to /brands/* pages with per-brand filtering.',
    headingHint: 'Car & Bike Brands Serviced in {Area}, {City}',
    subheadingHint: 'Doorstep jump-start, puncture, towing, and repairs for popular brands.',
    badgeHint: 'Supported Brands',
  },
  {
    id: 'testimonials',
    label: 'Customer Reviews',
    description: 'Verified neighborhood reviews rolled up or pinned for this area.',
    headingHint: 'Customer Reviews for Doorstep Repairs in {Area}',
    badgeHint: 'Customer Reviews',
    linkedTabHint: 'Pin or manage reviews in the Testimonials tab.',
  },
  {
    id: 'seo_content',
    label: 'SEO Editorial Blocks',
    description: 'Rich content blocks, tables, checklists & long-form local guides.',
    headingHint: '(uses SEO Content tab headings)',
    noHeading: true,
    linkedTabHint: 'Edit blocks and tables in the SEO Content tab.',
  },
  {
    id: 'faqs',
    label: 'Local FAQs',
    description: 'Accordion Q&As with FAQPage schema markup.',
    headingHint: 'Common Car & Bike Repair Questions in {Area}',
    subheadingHint: 'Straight answers on pricing, parking, puncture checks, and towing.',
    badgeHint: 'Local FAQs · {Area}',
    linkedTabHint: 'Add or edit Q&As in the FAQs tab.',
  },
  {
    id: 'related_posts',
    label: 'Related Blog Guides',
    description: 'Helpful guides for local vehicle owners.',
    headingHint: 'Maintenance & Breakdown Guides for {Area} Drivers',
    badgeHint: 'Local Guides',
    linkedTabHint: 'Curate posts in SEO Content → Related Posts.',
  },
  {
    id: 'nearby_areas',
    label: 'Nearby Areas',
    description: 'Smart internal links to neighboring active hubs.',
    headingHint: 'Doorstep Car & Bike Mechanics Near {Area}, {City}',
    badgeHint: 'Nearby Coverage',
  },
]

const PRESETS: { id: string; label: string; apply: () => PageLayoutRow[] }[] = [
  {
    id: 'full_seo',
    label: 'Full SEO',
    apply: () => SECTION_REGISTRY.map((s) => ({
      id: s.id,
      visible: true,
      heading: null,
      mobileVisible: true,
      desktopVisible: true,
      spacing: 'normal',
      background: 'default',
      ...(s.id === 'services' ? { defaultTab: 'emergency' as const } : {}),
      ...(s.id === 'brands' ? { showCarBrands: true, showBikeBrands: true, selectedBrands: [] } : {}),
    })),
  },
  {
    id: 'mobile_emergency',
    label: 'Mobile Emergency First',
    apply: () => {
      const order = ['trust_marquee', 'services', 'faqs', 'brands', 'about', 'testimonials', 'nearby_areas', 'seo_content', 'related_posts']
      return order.map((id) => ({
        id,
        visible: true,
        heading: null,
        mobileVisible: id !== 'related_posts',
        desktopVisible: true,
        spacing: 'compact' as const,
        background: 'default' as const,
        ...(id === 'services' ? { defaultTab: 'emergency' as const } : {}),
        ...(id === 'brands' ? { showCarBrands: true, showBikeBrands: true, selectedBrands: [] } : {}),
      }))
    },
  },
  {
    id: 'minimal_convert',
    label: 'Minimal Fast Convert',
    apply: () => {
      const hidden = new Set(['related_posts', 'seo_content'])
      return SECTION_REGISTRY.map((s) => ({
        id: s.id,
        visible: !hidden.has(s.id),
        heading: null,
        mobileVisible: !hidden.has(s.id),
        desktopVisible: !hidden.has(s.id),
        spacing: 'compact' as const,
        background: 'default' as const,
        ...(s.id === 'services' ? { defaultTab: 'emergency' as const } : {}),
        ...(s.id === 'brands' ? { showCarBrands: true, showBikeBrands: true, selectedBrands: [] } : {}),
      }))
    },
  },
]

function seedRows(value: PageLayoutRow[]): PageLayoutRow[] {
  if (value.length) {
    const known = new Set(value.map((r) => r.id))
    const missing = SECTION_REGISTRY
      .filter((s) => !known.has(s.id))
      .map((s) => ({
        id: s.id,
        visible: true,
        heading: null,
        ...(s.id === 'services' ? { defaultTab: 'emergency' as const } : {}),
        ...(s.id === 'brands' ? { showCarBrands: true, showBikeBrands: true, selectedBrands: [] } : {}),
      }))
    return [...value, ...missing]
  }
  return PRESETS[0].apply()
}

export function AreaPageLayoutEditor({
  value,
  onSave,
  saving,
  liveUrl,
  areaName,
}: {
  value: PageLayoutRow[]
  onSave: (rows: PageLayoutRow[]) => void
  saving: boolean
  liveUrl?: string
  areaName?: string
}) {
  const [rows, setRows] = useState<PageLayoutRow[]>(() => seedRows(value))
  const [selectedId, setSelectedId] = useState<string>(() => seedRows(value)[0]?.id ?? 'services')
  const [inspectorTab, setInspectorTab] = useState<'content' | 'widget' | 'style'>('content')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)

  // Live preview drawer state
  const [showPreview, setShowPreview] = useState(false)
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('mobile')
  const [previewKey, setPreviewKey] = useState(0)

  // Brand picker state (loaded lazily from Supabase brand_pages)
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [loadingBrands, setLoadingBrands] = useState(false)
  const [brandSearch, setBrandSearch] = useState('')

  useEffect(() => {
    let active = true
    const loadBrands = async () => {
      setLoadingBrands(true)
      const sb = getBrowserClient()
      const { data } = await sb
        .from('brand_pages')
        .select('brand_name, slug, vehicle_type')
        .eq('is_active', true)
        .order('sort_order')
        .order('brand_name')
      if (active && data) {
        setBrands(
          data.filter((b): b is BrandOption => b.vehicle_type === 'car' || b.vehicle_type === 'bike')
        )
      }
      if (active) setLoadingBrands(false)
    }
    loadBrands()
    return () => { active = false }
  }, [])

  const selectedIndex = Math.max(0, rows.findIndex((r) => r.id === selectedId))
  const selectedRow = rows[selectedIndex]
  const selectedMeta = SECTION_REGISTRY.find((s) => s.id === selectedRow?.id)

  const updateRow = (index: number, patch: Partial<PageLayoutRow>) => {
    setRows((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], ...patch }
      return next
    })
    setDirty(true)
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length || from === to) return
    setRows((prev) => {
      const next = [...prev]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return next
    })
    setDirty(true)
  }

  const applyPreset = (presetRows: PageLayoutRow[]) => {
    setRows(presetRows)
    setDirty(true)
  }

  const handleSave = () => {
    onSave(rows)
    setDirty(false)
  }

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase()
    if (!q) return brands
    return brands.filter(
      (b) => b.brand_name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)
    )
  }, [brandSearch, brands])

  const toggleBrandSlug = (slug: string) => {
    if (!selectedRow) return
    const current = Array.isArray(selectedRow.selectedBrands) ? selectedRow.selectedBrands : []
    const exists = current.includes(slug)
    const next = exists ? current.filter((item) => item !== slug) : [...current, slug]
    updateRow(selectedIndex, { selectedBrands: next })
  }

  const h2Len = (selectedRow?.heading ?? '').trim().length

  return (
    <div className="space-y-4">
      {/* Top Elementor-style toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2a2d3e] bg-[#0f1117] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-400">
            <Wand2 className="w-3.5 h-3.5" />
            Visual Builder
          </span>
          <span className="text-[#2a2d3e]">|</span>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.apply())}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2a2d3e] bg-[#1a1d27] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-blue-500/60 hover:text-white transition-colors"
              >
                <Sparkles className="w-3 h-3 text-amber-400" />
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setRows(seedRows(value)); setDirty(false) }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2a2d3e] px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8] hover:text-white transition-colors"
              title="Revert unsaved edits"
            >
              <RotateCcw className="w-3 h-3" />
              Revert
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {liveUrl && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={clsx(
                'admin-btn-secondary text-xs',
                showPreview && 'border-blue-500 text-blue-300'
              )}
            >
              <Monitor className="w-3.5 h-3.5" />
              {showPreview ? 'Hide Preview' : 'Live Preview'}
            </button>
          )}
          {dirty && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              Unsaved changes
            </span>
          )}
          <button onClick={handleSave} disabled={saving} className="admin-btn-primary text-xs">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Save Builder Layout
          </button>
        </div>
      </div>

      {/* Main 2-panel workspace: Navigator + Inspector */}
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        {/* Left: Drag-and-Drop Section Navigator */}
        <div className="rounded-xl border border-[#2a2d3e] bg-[#0f1117] p-3 space-y-2">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
              <Layers className="w-3.5 h-3.5" />
              Navigator ({rows.length})
            </span>
            <span className="text-[11px] text-[#6b7280]">Drag or click</span>
          </div>

          <div className="space-y-1.5">
            {rows.map((row, i) => {
              const meta = SECTION_REGISTRY.find((s) => s.id === row.id)
              const isSelected = row.id === selectedRow?.id
              const mobileOn = row.mobileVisible !== false
              const desktopOn = row.desktopVisible !== false
              const isDropTarget = dropIndex === i && dragIndex !== null && dragIndex !== i

              return (
                <div
                  key={row.id}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dropIndex !== i) setDropIndex(i)
                  }}
                  onDragEnd={() => {
                    if (dragIndex !== null && dropIndex !== null) move(dragIndex, dropIndex)
                    setDragIndex(null)
                    setDropIndex(null)
                  }}
                  onClick={() => {
                    setSelectedId(row.id)
                    if (row.id === 'services' || row.id === 'brands') setInspectorTab('widget')
                  }}
                  className={clsx(
                    'flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer transition-all',
                    isSelected
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-[#2a2d3e] bg-[#1a1d27] hover:border-[#3e4359]',
                    !row.visible && 'opacity-60',
                    isDropTarget && 'ring-2 ring-amber-400'
                  )}
                >
                  <GripVertical className="w-4 h-4 shrink-0 text-[#4b5563] cursor-grab active:cursor-grabbing" />

                  <div className="flex flex-col shrink-0">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); move(i, i - 1) }}
                      disabled={i === 0}
                      className="text-[#6b7280] hover:text-white disabled:opacity-20"
                      aria-label={`Move ${meta?.label ?? row.id} up`}
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); move(i, i + 1) }}
                      disabled={i === rows.length - 1}
                      className="text-[#6b7280] hover:text-white disabled:opacity-20"
                      aria-label={`Move ${meta?.label ?? row.id} down`}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#e2e8f0]">
                      {meta?.label ?? row.id}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      {!row.visible && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">Hidden</span>
                      )}
                      {row.heading && (
                        <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">Custom H2</span>
                      )}
                      {row.id === 'services' && row.defaultTab && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {row.defaultTab}
                        </span>
                      )}
                      {row.id === 'brands' && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {row.showCarBrands === false && row.showBikeBrands === false
                            ? 'off'
                            : Array.isArray(row.selectedBrands) && row.selectedBrands.length > 0
                              ? `${row.selectedBrands.length} picked`
                              : 'all active'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick device + visibility toggles */}
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => updateRow(i, { desktopVisible: !desktopOn })}
                      title={desktopOn ? 'Visible on desktop' : 'Hidden on desktop'}
                      className={clsx(
                        'rounded p-1 transition-colors',
                        desktopOn ? 'text-blue-400 hover:bg-blue-500/20' : 'text-[#4b5563] hover:text-white'
                      )}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRow(i, { mobileVisible: !mobileOn })}
                      title={mobileOn ? 'Visible on mobile' : 'Hidden on mobile'}
                      className={clsx(
                        'rounded p-1 transition-colors',
                        mobileOn ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-[#4b5563] hover:text-white'
                      )}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRow(i, { visible: !row.visible })}
                      title={row.visible ? 'Hide section' : 'Show section'}
                      className={clsx(
                        'rounded p-1 transition-colors',
                        row.visible ? 'text-[#cbd5e1] hover:bg-[#2a2d3e]' : 'text-red-400 hover:bg-red-500/20'
                      )}
                    >
                      {row.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right: Elementor-style Inspector Panel */}
        {selectedRow && (
          <div className="rounded-xl border border-[#2a2d3e] bg-[#0f1117] overflow-hidden flex flex-col">
            <div className="border-b border-[#2a2d3e] bg-[#1a1d27] px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedMeta?.label ?? selectedRow.id}</h3>
                  <p className="text-xs text-[#94a3b8] mt-0.5">{selectedMeta?.description}</p>
                </div>
                <Toggle
                  value={selectedRow.visible}
                  onChange={(v) => updateRow(selectedIndex, { visible: v })}
                  label="Enabled"
                />
              </div>

              {/* Inspector sub-tabs */}
              <div className="mt-3 flex gap-1">
                {[
                  { id: 'content' as const, label: 'Content & SEO', icon: Type },
                  { id: 'widget' as const, label: 'Widget Controls', icon: Settings2 },
                  { id: 'style' as const, label: 'Style & Mobile', icon: Palette },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInspectorTab(id)}
                    className={clsx(
                      'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                      inspectorTab === id
                        ? 'bg-blue-600 text-white'
                        : 'text-[#94a3b8] hover:bg-[#2a2d3e] hover:text-white'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 space-y-4 flex-1">
              {inspectorTab === 'content' && (
                <div className="space-y-4">
                  {selectedMeta?.noHeading ? (
                    <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-4 text-xs text-[#94a3b8]">
                      <p className="font-semibold text-[#e2e8f0] mb-1">Heading managed elsewhere</p>
                      <p>{selectedMeta.headingHint}</p>
                      {selectedMeta.linkedTabHint && (
                        <p className="mt-2 text-blue-300">{selectedMeta.linkedTabHint}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                          Eyebrow Badge (small pill above H2)
                        </label>
                        <input
                          className="admin-input w-full text-sm"
                          value={selectedRow.badge ?? ''}
                          onChange={(e) => updateRow(selectedIndex, { badge: e.target.value || null })}
                          placeholder={`Default: "${selectedMeta?.badgeHint ?? ''}"`}
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-semibold text-[#cbd5e1]">
                            Section H2 Heading (SEO)
                          </label>
                          {h2Len > 0 && (
                            <span
                              className={clsx(
                                'text-[11px] font-mono font-semibold',
                                h2Len >= 25 && h2Len <= 68 ? 'text-emerald-400' : 'text-amber-400'
                              )}
                            >
                              {h2Len} chars
                            </span>
                          )}
                        </div>
                        <input
                          className="admin-input w-full text-sm"
                          value={selectedRow.heading ?? ''}
                          onChange={(e) => updateRow(selectedIndex, { heading: e.target.value || null })}
                          placeholder={`Default: "${selectedMeta?.headingHint ?? ''}"`}
                        />
                        <p className="mt-1 text-[11px] text-[#6b7280]">
                          Include the area/city name naturally. Leave blank to keep the smart SEO default.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                          Section Subheading (optional)
                        </label>
                        <textarea
                          rows={2}
                          className="admin-input w-full text-sm"
                          value={selectedRow.subheading ?? ''}
                          onChange={(e) => updateRow(selectedIndex, { subheading: e.target.value || null })}
                          placeholder={selectedMeta?.subheadingHint ? `Default: "${selectedMeta.subheadingHint}"` : 'Optional 1-line intro below the H2'}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              {inspectorTab === 'widget' && (
                <div className="space-y-5">
                  {selectedRow.id === 'services' && (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[#cbd5e1]">Default Service Tab (Mobile-First)</p>
                      <p className="text-[11px] text-[#6b7280]">
                        Opening on <strong>Emergency</strong> keeps mobile pages short and focused on puncture, jump-start, towing &amp; breakdown calls.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'emergency', label: 'Emergency', hint: 'Recommended' },
                            { id: 'all', label: 'All Services', hint: 'Show everything' },
                            { id: 'car', label: 'Car Only', hint: 'Filter car' },
                            { id: 'bike', label: 'Bike Only', hint: 'Filter bike' },
                          ] as const
                        ).map((opt) => {
                          const active = (selectedRow.defaultTab ?? 'emergency') === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateRow(selectedIndex, { defaultTab: opt.id })}
                              className={clsx(
                                'rounded-xl border p-3 text-left transition-all',
                                active
                                  ? 'border-blue-500 bg-blue-500/15 text-white'
                                  : 'border-[#2a2d3e] bg-[#1a1d27] text-[#94a3b8] hover:border-[#3e4359]'
                              )}
                            >
                              <p className="text-xs font-bold">{opt.label}</p>
                              <p className="text-[10px] opacity-75 mt-0.5">{opt.hint}</p>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {selectedRow.id === 'brands' && (
                    <div className="space-y-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-3.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-xs font-bold text-[#e2e8f0]">
                            <Car className="w-4 h-4 text-blue-400" />
                            Show Car Brands
                          </span>
                          <Toggle
                            value={selectedRow.showCarBrands !== false}
                            onChange={(v) => updateRow(selectedIndex, { showCarBrands: v })}
                            label=""
                          />
                        </div>
                        <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-3.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-xs font-bold text-[#e2e8f0]">
                            <Bike className="w-4 h-4 text-amber-400" />
                            Show Bike Brands
                          </span>
                          <Toggle
                            value={selectedRow.showBikeBrands !== false}
                            onChange={(v) => updateRow(selectedIndex, { showBikeBrands: v })}
                            label=""
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[#cbd5e1]">
                              Pick Specific Brands (optional)
                            </p>
                            <p className="text-[11px] text-[#6b7280]">
                              Leave none selected to automatically show all active brands in enabled categories.
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateRow(selectedIndex, { selectedBrands: brands.map((b) => b.slug) })}
                              className="rounded-lg border border-[#2a2d3e] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:bg-[#2a2d3e]"
                            >
                              Select all
                            </button>
                            <button
                              type="button"
                              onClick={() => updateRow(selectedIndex, { selectedBrands: [] })}
                              className="rounded-lg border border-[#2a2d3e] px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8] hover:bg-[#2a2d3e]"
                            >
                              Clear (auto all)
                            </button>
                          </div>
                        </div>

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            className="admin-input w-full pl-8 text-xs"
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            placeholder="Filter car or bike brands..."
                          />
                        </div>

                        {loadingBrands ? (
                          <div className="flex items-center gap-2 text-xs text-[#94a3b8] py-4">
                            <Loader2 className="w-4 h-4 animate-spin" /> Loading live brand catalog...
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                            {filteredBrands.map((brand) => {
                              const picked = Array.isArray(selectedRow.selectedBrands)
                                ? selectedRow.selectedBrands.includes(brand.slug)
                                : false
                              return (
                                <button
                                  key={brand.slug}
                                  type="button"
                                  onClick={() => toggleBrandSlug(brand.slug)}
                                  className={clsx(
                                    'flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-all',
                                    picked
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                                      : 'border-[#2a2d3e] bg-[#1a1d27] text-[#cbd5e1] hover:border-[#3e4359]'
                                  )}
                                >
                                  <span className="truncate">{brand.brand_name}</span>
                                  <span className="shrink-0 text-[10px] uppercase opacity-60">
                                    {brand.vehicle_type}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedRow.id !== 'services' && selectedRow.id !== 'brands' && (
                    <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-4 text-xs text-[#94a3b8] space-y-2">
                      <p className="font-semibold text-[#e2e8f0]">No extra widget controls for this section</p>
                      <p>
                        {selectedMeta?.linkedTabHint ||
                          'Use Content & SEO for headings/badges and Style & Mobile for padding, background, and device visibility.'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'style' && (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-[#cbd5e1] mb-2">Section Vertical Spacing</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'compact', label: 'Compact', desc: 'Tight mobile rhythm' },
                          { id: 'normal', label: 'Normal', desc: 'Balanced default' },
                          { id: 'spacious', label: 'Spacious', desc: 'Generous breathing room' },
                        ] as const
                      ).map((opt) => {
                        const active = (selectedRow.spacing ?? 'normal') === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateRow(selectedIndex, { spacing: opt.id })}
                            className={clsx(
                              'rounded-xl border p-3 text-left transition-all',
                              active
                                ? 'border-blue-500 bg-blue-500/15 text-white'
                                : 'border-[#2a2d3e] bg-[#1a1d27] text-[#94a3b8] hover:border-[#3e4359]'
                            )}
                          >
                            <p className="text-xs font-bold">{opt.label}</p>
                            <p className="text-[10px] opacity-75 mt-0.5">{opt.desc}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#cbd5e1] mb-2">Background Surface</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'default', label: 'Default', swatch: 'bg-gradient-to-br from-white to-slate-100' },
                          { id: 'white', label: 'Clean White', swatch: 'bg-white' },
                          { id: 'muted', label: 'Soft Slate', swatch: 'bg-slate-100' },
                        ] as const
                      ).map((opt) => {
                        const active = (selectedRow.background ?? 'default') === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateRow(selectedIndex, { background: opt.id })}
                            className={clsx(
                              'rounded-xl border p-3 flex items-center gap-2.5 text-left transition-all',
                              active
                                ? 'border-blue-500 bg-blue-500/15 text-white'
                                : 'border-[#2a2d3e] bg-[#1a1d27] text-[#94a3b8] hover:border-[#3e4359]'
                            )}
                          >
                            <span className={clsx('h-5 w-5 rounded-md border border-slate-300 shrink-0', opt.swatch)} />
                            <span className="text-xs font-bold">{opt.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#cbd5e1] mb-2">Responsive Device Visibility</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-3.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-[#e2e8f0]">
                          <Monitor className="w-4 h-4 text-blue-400" />
                          Show on Desktop
                        </span>
                        <Toggle
                          value={selectedRow.desktopVisible !== false}
                          onChange={(v) => updateRow(selectedIndex, { desktopVisible: v })}
                          label=""
                        />
                      </div>
                      <div className="rounded-xl border border-[#2a2d3e] bg-[#1a1d27] p-3.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-[#e2e8f0]">
                          <Smartphone className="w-4 h-4 text-emerald-400" />
                          Show on Mobile
                        </span>
                        <Toggle
                          value={selectedRow.mobileVisible !== false}
                          onChange={(v) => updateRow(selectedIndex, { mobileVisible: v })}
                          label=""
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline responsive preview drawer */}
      {showPreview && liveUrl && (
        <div className="rounded-xl border border-[#2a2d3e] bg-[#0f1117] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2d3e] bg-[#1a1d27] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#e2e8f0]">
              Live preview{areaName ? ` — ${areaName}` : ''} <span className="text-[#6b7280]">(save first, then reload)</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={clsx(
                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold',
                  previewDevice === 'mobile' ? 'bg-blue-600 text-white' : 'text-[#94a3b8] hover:bg-[#2a2d3e]'
                )}
              >
                <Smartphone className="w-3.5 h-3.5" /> Mobile 390px
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={clsx(
                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold',
                  previewDevice === 'desktop' ? 'bg-blue-600 text-white' : 'text-[#94a3b8] hover:bg-[#2a2d3e]'
                )}
              >
                <Monitor className="w-3.5 h-3.5" /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2a2d3e] px-2.5 py-1 text-xs font-semibold text-[#cbd5e1] hover:bg-[#2a2d3e]"
              >
                <RefreshCw className="w-3 h-3" /> Reload
              </button>
            </div>
          </div>
          <div className="flex justify-center bg-[#080a0f] p-4">
            <iframe
              key={previewKey}
              src={liveUrl}
              title={`Preview of ${areaName ?? 'area page'}`}
              className={clsx(
                'h-[640px] rounded-xl border border-[#2a2d3e] bg-white transition-all duration-200',
                previewDevice === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
              )}
            />
          </div>
        </div>
      )}
    </div>
  )
}
