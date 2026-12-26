'use client'

import { useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, Copy, GripVertical, Loader2, Monitor, Plus, Redo2, Smartphone, Tablet, Trash2, Undo2 } from 'lucide-react'
import { BrandImageButton, EditInput } from '@/components/brand-pages/BrandPageBuilder'
import { toImageMeta } from '@/components/media/types'
import {
  LOCATION_BREAKPOINTS, LOCATION_DEVICE_GROUPS, LOCATION_FEATURES, LOCATION_FLOATING_BUTTONS, LOCATION_HERO_LAYOUTS, LOCATION_ICONS, LOCATION_LIST_KEYS, LOCATION_SECTIONS,
  LOCATION_RESPONSIVE_STYLES, LOCATION_STYLES, LOCATION_THEMES, MAX_LOCATION_ROWS, MAX_LOCATION_ITEMS,
  locationDeviceSelection, newLocationSection, normalizeLocationPatch, objectValue, rawLocationLayout, readLocationLayout, writeLocationLayout,
  type LocationBreakpoint, type LocationDesign, type LocationDevice, type LocationLayout, type LocationSection,
} from '@/lib/locationServiceBuilder'
import { publishLocationDesign, publishSharedLocationDesign } from '@/lib/locationServiceBuilderActions'
import { publicSiteUrl } from '@/lib/public-site'
import { LocationTemplateLibrary } from './LocationTemplateLibrary'
import { BlockEditor } from '@/components/posts/editor/BlockEditor'
import { BreadcrumbFields } from '@/components/posts/editor/BreadcrumbFields'
import { LinkOptionsProvider } from '@/components/posts/editor/LinkOptionsContext'
import { editableBlocks } from '@/utils/posts/blockUtils'

type Draft = { layout: LocationLayout; fields: Record<string, unknown> }
type History = { past: Draft[]; current: Draft; future: Draft[] }
type Action = { type: 'change' | 'reset'; draft: Draft } | { type: 'undo' | 'redo' }
type Props = {
  row: Record<string, unknown>; path: string; shared?: boolean
  onSaved?: (patch: Record<string, unknown>) => void
  openDetails?: (tab: string) => void
}

const COPY: Record<string, Partial<Record<keyof LocationDesign['copy'], string>>> = {
  hero: {
    eyebrow: 'Text above the hero heading', heroHeadingNote: 'Text below the hero heading',
    heroBookingTitle: 'Hero booking form heading', heroBookingText: 'Hero booking form description',
    primaryLabel: 'Primary button label', primaryHref: 'Primary button destination', secondaryLabel: 'Call button label',
    secondaryHref: 'Call button destination', availabilityLabel: 'Availability caption', arrivalLabel: 'Arrival caption', warrantyLabel: 'Warranty caption', arrivalNote: 'Arrival note',
  },
  pricing: { pricingIntro: 'Pricing introduction', pricingButton: 'Quote button label', pricingHref: 'Quote button destination' },
  faqs: { faqIntro: 'FAQ introduction' },
  nearby_areas: { nearbyCityLabel: 'City-wide link label' },
  related_services: { relatedButton: 'Service card link label' },
  towing_guide: { guideHeading: 'Guide heading', guideSecondaryHeading: 'Details heading', guideBody: 'Details introduction' },
  booking: {
    bookingHeading: 'Booking heading', bookingBody: 'Booking text', bookingPrimaryLabel: 'Primary button label', bookingPrimaryHref: 'Primary destination',
    bookingSecondaryLabel: 'Call button label', bookingSecondaryHref: 'Call destination',
  },
}
const TEXT: Record<string, Record<string, string>> = {
  hero: {
    service_name: 'Service display name', hero_heading: 'Main heading', hero_subheading: 'Hero description',
    hero_badge_text: 'Coverage badge', hero_image_url: 'Image URL', hero_image_alt: 'Image alt text',
    availability: 'Availability', arrival_time: 'Arrival estimate', warranty: 'Warranty or price label',
  },
  about: { about_heading: 'About heading', about_para1: 'Opening paragraph', about_para2: 'Second paragraph' },
  seo_content: { seo_intro_heading: 'Intro heading', seo_intro_body: 'Introduction', seo_conclusion: 'Conclusion' },
  pricing: { pricing_disclaimer: 'Pricing disclaimer' },
}
const LISTS: Record<string, Record<string, string>> = {
  about: { about_bullets: 'About bullets', service_highlights: 'Service highlights' },
  why_choose: { why_choose_points: 'Benefits' },
  how_it_works: { process_steps: 'Booking steps' },
  faqs: { faqs: 'FAQs' },
  seo_content: { seo_sections: 'Editorial sections' },
}
const DETAILS: Record<string, { tab: string; label: string }> = {
  pricing: { tab: 'pricing', label: 'Edit catalog prices and packages' },
  testimonials: { tab: 'review', label: 'Choose reviews and testimonials' },
  faqs: { tab: 'faqs', label: 'Open the FAQ library' },
  nearby_areas: { tab: 'nearby', label: 'Choose nearby areas' },
  related_services: { tab: 'related', label: 'Choose related services' },
  seo_content: { tab: 'seo_content', label: 'Edit rich content and tables' },
  hero: { tab: 'images', label: 'Open image settings' },
}
const STYLE_LABELS: Record<keyof typeof LOCATION_STYLES, string> = {
  background: 'Background', spacing: 'Vertical spacing', width: 'Content width', align: 'Heading alignment',
  phoneColumns: 'Phone columns', desktopColumns: 'Desktop columns', device: 'Show on',
}
const FEATURE_LABELS: Record<keyof LocationDesign['style'], string> = {
  breadcrumbs: 'Breadcrumbs', eyebrow: 'Hero eyebrow', coverageBadge: 'Coverage badge', stats: 'Service statistics',
  arrivalNote: 'Arrival note', rating: 'Hero review badge', heroPrimary: 'Primary hero button', heroSecondary: 'Hero call button',
  pricingButton: 'Quote button', bookingPrimary: 'Primary booking button', bookingSecondary: 'Booking call button',
  heroImage: 'Hero image',
}
const GRID_SECTIONS = new Set(['about', 'why_choose', 'how_it_works', 'testimonials', 'related_services'])
const WIDGET_LABELS: Record<NonNullable<LocationSection['widget']>, string> = {
  text: 'Text', cards: 'Cards', image: 'Image', buttons: 'Buttons', accordion: 'Accordion',
  checklist: 'Checklist', divider: 'Divider', video: 'YouTube video', html: 'Custom HTML',
  cities: 'City coverage', 'booking-form': 'Booking form',
  editorial: 'Rich content blocks',
}
const SCREEN_LABELS = { phone: 'Phone', tablet: 'Tablet', desktop: 'Desktop' }
const PREVIEW_WIDTH = { phone: 390, tablet: 820, desktop: 1280 }
const PREVIEW_ICON = { phone: Smartphone, tablet: Tablet, desktop: Monitor }

function history(state: History, action: Action): History {
  if (action.type === 'reset') return { past: [], current: action.draft, future: [] }
  if (action.type === 'change') return { past: [...state.past.slice(-39), state.current], current: action.draft, future: [] }
  if (action.type === 'undo' && state.past.length) return {
    past: state.past.slice(0, -1), current: state.past[state.past.length - 1], future: [state.current, ...state.future],
  }
  if (action.type === 'redo' && state.future.length) return {
    past: [...state.past, state.current], current: state.future[0], future: state.future.slice(1),
  }
  return state
}

function move<T>(items: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items
  const next = [...items]
  const [entry] = next.splice(from, 1)
  next.splice(to, 0, entry)
  return next
}

function Choice({ label, value, options, onChange, empty }: {
  label: string; value: string; options: Record<string, string>; onChange: (value: string) => void; empty?: string
}) {
  const id = useId()
  return <div className="space-y-1">
    <label htmlFor={id} className="admin-label">{label}</label>
    <select id={id} className="admin-input" value={value} onChange={(event) => onChange(event.target.value)}>
      {empty && <option value="">{empty}</option>}
      {Object.entries(options).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
  </div>
}

function DeviceVisibility({ value, onChange }: { value?: LocationDevice; onChange: (value: LocationDevice | undefined) => void }) {
  const shown: readonly LocationBreakpoint[] = LOCATION_DEVICE_GROUPS[value ?? 'all']
  return <fieldset className="space-y-2">
    <legend className="admin-label">Show section on</legend>
    <div className="flex flex-wrap gap-3">
      {LOCATION_BREAKPOINTS.map((device) => <label key={device} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={shown.includes(device)}
          onChange={(event) => onChange(locationDeviceSelection(value, device, event.target.checked))} />
        {SCREEN_LABELS[device]}
      </label>)}
    </div>
    {value && <button type="button" className="text-xs text-blue-300 underline" onClick={() => onChange(undefined)}>Use default visibility</button>}
  </fieldset>
}

function choices(values: readonly string[]) {
  return Object.fromEntries(values.map((value) => [value, value[0].toUpperCase() + value.slice(1)]))
}

function SectionColor({ label, value, fallback, onChange }: {
  label: string; value: string; fallback: string; onChange: (value: string) => void
}) {
  return <div className="flex items-end gap-2">
    <input type="color" aria-label={`Choose ${label.toLowerCase()}`}
      className="h-10 w-11 shrink-0 cursor-pointer rounded border border-slate-700 bg-slate-900 p-1"
      value={/^#[\da-f]{6}$/i.test(value) ? value : fallback} onChange={(event) => onChange(event.target.value)} />
    <div className="min-w-0 flex-1">
      <EditInput label={`${label} (hex)`} value={value} maxLength={7} onChange={onChange} />
    </div>
    <button type="button" disabled={!value} className="admin-btn-secondary disabled:opacity-40"
      aria-label={`Reset ${label.toLowerCase()}`} onClick={() => onChange('')}>Reset</button>
  </div>
}

function Toggle({ value, onChange, children }: { value: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />{children}</label>
}

function Arrows({ index, count, name, onMove }: { index: number; count: number; name: string; onMove: (next: number) => void }) {
  return <>
    <button type="button" className="admin-btn-secondary px-2 disabled:opacity-35" aria-label={'Move ' + name + ' up'} disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp className="h-4 w-4" /></button>
    <button type="button" className="admin-btn-secondary px-2 disabled:opacity-35" aria-label={'Move ' + name + ' down'} disabled={index + 1 >= count} onClick={() => onMove(index + 1)}><ArrowDown className="h-4 w-4" /></button>
  </>
}

const fieldNames: Record<string, string> = {
  q: 'Question', a: 'Answer', desc: 'Description', href: 'Destination', url: 'Page path', body: 'Text', step: 'Step number',
  title: 'Title', text: 'Text', heading: 'Heading', name: 'Label', label: 'Label', description: 'Description',
}
function Repeater({ label, value, keys, onChange, limit = MAX_LOCATION_ITEMS }: {
  label: string; value: unknown; keys: string[]; onChange: (next: Record<string, string>[]) => void; limit?: number
}) {
  const items = (Array.isArray(value) ? value : []) as Record<string, string>[]
  return <div className="space-y-2 border-t border-slate-700 pt-3">
    <h3 className="text-sm font-semibold text-slate-200">{label}</h3>
    {items.map((item, index) => <div key={index} className="space-y-2 rounded-lg border border-slate-700 p-3">
      {keys.map((key) => {
        const update = (entry: string) => onChange(items.map((value, position) => position === index ? { ...value, [key]: entry } : value))
        return key === 'icon'
          ? <Choice key={key} label="Icon" value={item.icon || ''} empty="Default" options={choices(LOCATION_ICONS)} onChange={update} />
          : <EditInput key={key} label={fieldNames[key] || key} value={String(item[key] ?? '')} maxLength={3000} multiline={['a', 'desc', 'body', 'description', 'text'].includes(key)} onChange={update} />
      })}
      <div className="flex gap-2">
        {items.length > 1 && <Arrows index={index} count={items.length} name={label + ' ' + (index + 1)} onMove={(next) => onChange(move(items, index, next))} />}
        <button type="button" className="admin-btn-secondary px-2" aria-label={'Remove ' + label + ' ' + (index + 1)} onClick={() => onChange(items.filter((_, position) => index !== position))}><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>)}
    {items.length < limit && <button type="button" className="admin-btn-secondary" onClick={() => onChange([...items, Object.fromEntries(keys.map((key) => [key, '']))])}><Plus className="h-4 w-4" /> Add item</button>}
  </div>
}

export function LocationDraftPreviewFrame({ path, draft, row, selected, shared, contentBlocks }: {
  path: string; draft: Draft; row: Props['row']; selected: string; shared: boolean; contentBlocks?: Record<string, unknown>[];
}) {
  const base = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_FIIXUP_SITE_URL ? 'http://localhost:3000' : publicSiteUrl()
  const url = new URL('/admin-preview/location-service' + path, base)
  const origin = url.origin
  const frame = useRef<HTMLIFrameElement>(null)
  const [view, setView] = useState<LocationBreakpoint>('desktop')
  const previewBox = useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = useState(PREVIEW_WIDTH.desktop)
  const [ready, setReady] = useState(false)
  const [reload, setReload] = useState(0)
  const payload = useRef({})
  const width = PREVIEW_WIDTH[view]
  const scale = Math.min(1, boxWidth / width)

  useEffect(() => {
    const box = previewBox.current
    if (!box) return
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width || PREVIEW_WIDTH.desktop))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow || event.data?.type !== 'fiixup-location-ready' || event.data.path !== path) return
      frame.current?.contentWindow?.postMessage(payload.current, origin)
      setReady(true)
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [origin, path])

  useEffect(() => {
    payload.current = { type: 'fiixup-location-edit', path, section: selected, layout: writeLocationLayout(draft.layout),
      fields: shared ? {} : { ...normalizeLocationPatch(row), ...draft.fields }, sharedPreview: shared, contentBlocks }
    frame.current?.contentWindow?.postMessage(payload.current, origin)
  }, [contentBlocks, draft, origin, path, row, selected, shared])

  return <aside className="admin-card min-w-0 overflow-hidden xl:sticky xl:top-3" aria-label="Draft preview">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-3">
      <div><h2 className="admin-section-title">Draft preview</h2><p className="text-xs text-slate-400">{ready ? 'Preview connected' : 'Waiting for the public preview'}</p></div>
      <div className="flex flex-wrap gap-2">
        {(['desktop', 'tablet', 'phone'] as const).map((device) => {
          const Screen = PREVIEW_ICON[device]
          return <button type="button" key={device} className="admin-btn-secondary px-2" aria-pressed={view === device}
            onClick={() => setView(device)}><Screen className="h-4 w-4" />{SCREEN_LABELS[device]}</button>
        })}
        <button type="button" className="admin-btn-secondary" onClick={() => { setReady(false); setReload((count) => count + 1) }}>Reload</button>
      </div>
    </div>
    <div ref={previewBox} className="overflow-hidden">
      <div className="relative mx-auto h-[74vh] min-h-[460px] overflow-hidden" style={{ width: width * scale }}>
        <iframe ref={frame} key={reload} src={url.href} title="Location service draft preview" referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin" className="absolute left-0 top-0 block max-w-none origin-top-left bg-white"
          style={{ width, height: `${100 / scale}%`, transform: `scale(${scale})` }} />
      </div>
    </div>
  </aside>
}

export function LocationVisualBuilder({ row, path, shared = false, onSaved, openDetails }: Props) {
  const first = useRef<Draft>({ layout: readLocationLayout(row.page_layout), fields: {} })
  const [state, dispatch] = useReducer(history, { past: [], current: first.current, future: [] })
  const [selected, setSelected] = useState('hero')
  const [samplePath, setSamplePath] = useState(path)
  const [panel, setPanel] = useState<'content' | 'style' | 'page'>('content')
  const [styleDevice, setStyleDevice] = useState<'base' | LocationBreakpoint>('base')
  const [widget, setWidget] = useState<NonNullable<LocationSection['widget']>>('text')
  const [dragged, setDragged] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [olderDraft, setOlderDraft] = useState<Draft | null>(null)
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null)
  const version = useRef(typeof row.updated_at === 'string' ? row.updated_at : null)
  const storage = 'fiixup-location-draft:' + (shared ? 'shared' : String(row.id))
  const draft = state.current
  const originalFields = useMemo(() => normalizeLocationPatch(row), [row])
  const { layout } = draft
  const item = layout.rows.find((section) => section.id === selected) ?? layout.rows[0]
  const index = layout.rows.indexOf(item)
  const dirty = JSON.stringify(draft) !== JSON.stringify(first.current)
  const towing = row.service_category === 'towing' || String(row.service_slug ?? '').includes('towing')
  const label = (section: LocationSection) => section.widget ? (section.heading || WIDGET_LABELS[section.widget]) : LOCATION_SECTIONS[section.id as keyof typeof LOCATION_SECTIONS]
  const update = (value: Draft) => dispatch({ type: 'change', draft: value })
  const updateLayout = (value: LocationLayout) => update({ ...draft, layout: value })
  const updateDesign = (value: Partial<LocationDesign>) => updateLayout({ ...layout, design: { ...layout.design, ...value } })
  const updateItem = (value: Partial<LocationSection>) => updateLayout({ ...layout, rows: layout.rows.map((section) => section.id === item.id ? { ...section, ...value } : section) })
  const updateField = (key: string, value: unknown) => update({ ...draft, fields: { ...draft.fields, [key]: value } })
  const moveRow = (from: number, to: number) => {
    if (from === 0 || to === 0) return
    updateLayout({ ...layout, rows: move(layout.rows, from, to) })
  }

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storage)
      if (stored) {
        const saved = objectValue(JSON.parse(stored))
        if (Array.isArray(saved.layout)) {
          const draft = { layout: readLocationLayout(saved.layout), fields: normalizeLocationPatch(saved.fields) }
          if (saved.version === version.current) {
            dispatch({ type: 'reset', draft })
            setStatus({ text: 'Draft restored from this browser.' })
          } else {
            setOlderDraft(draft)
          }
        }
      }
    } catch { /* A page remains editable when browser storage is unavailable. */ }
    setLoaded(true)
  }, [storage])

  useEffect(() => {
    if (!loaded || olderDraft) return
    try {
      if (dirty) sessionStorage.setItem(storage, JSON.stringify({ version: version.current, layout: writeLocationLayout(layout), fields: draft.fields }))
      else sessionStorage.removeItem(storage)
    } catch { /* A browser storage limit does not block publishing. */ }
  }, [dirty, draft.fields, layout, loaded, olderDraft, storage])

  async function publish() {
    setBusy(true)
    setStatus(null)
    const value = rawLocationLayout(layout)
    try {
      const result = shared
        ? await publishSharedLocationDesign(version.current, value)
        : await publishLocationDesign(String(row.id), version.current, value, draft.fields)
      if (!result.success) {
        setStatus({ text: result.error, error: true })
        return
      }
      version.current = result.updatedAt
      first.current = { layout: readLocationLayout(value), fields: {} }
      dispatch({ type: 'reset', draft: first.current })
      onSaved?.({ ...normalizeLocationPatch(draft.fields), page_layout: writeLocationLayout(layout), updated_at: result.updatedAt })
      setStatus({ text: result.refreshed ? 'Changes published.' : 'Changes saved. The public cache will refresh on its next update.' })
    } catch {
      setStatus({ text: 'The save did not complete. Reload the page to check the saved version before retrying.', error: true })
    } finally {
      setBusy(false)
    }
  }

  function addSection(duplicate?: LocationSection) {
    if (layout.rows.length >= MAX_LOCATION_ROWS) return
    const id = 'custom-' + crypto.randomUUID()
    const section = duplicate ? { ...duplicate, id, style: { ...duplicate.style, anchor: undefined } } : newLocationSection(id, widget)
    const rows = [...layout.rows]
    rows.splice(index + 1, 0, section)
    updateLayout({ ...layout, rows })
    setSelected(id)
    setPanel('content')
  }

  function applyPreset(compact: boolean) {
    updateLayout({ ...layout, rows: layout.rows.map((section) => ({
      ...section, style: { ...section.style, spacing: compact ? 'compact' : 'roomy', width: compact ? 'wide' : 'narrow' },
    })) })
  }

  function applyTemplate(template: LocationLayout) {
    const current = new Map(layout.rows.filter((section) => !section.widget).map((section) => [section.id, section]))
    updateLayout({
      design: { ...layout.design, theme: template.design.theme, heroLayout: template.design.heroLayout, heroImage: template.design.heroImage, heroPanel: template.design.heroPanel,
        style: template.design.style, featureDevices: template.design.featureDevices, inherit: false },
      rows: template.rows.map((section) => ({
        ...section,
        heading: current.get(section.id)?.heading ?? section.heading,
        style: { ...section.style, anchor: current.get(section.id)?.style.anchor ?? section.style.anchor },
      })),
    })
    setSelected('hero')
  }

  function insertTemplateSections(template: LocationLayout) {
    const rows = template.rows.filter((section) => section.widget)
    if (!rows.length || layout.rows.length + rows.length > MAX_LOCATION_ROWS) return false
    const inserted = rows.map((section) => ({
      ...section, id: 'custom-' + crypto.randomUUID(), style: { ...section.style, anchor: undefined },
    }))
    updateLayout({ ...layout, rows: [...layout.rows.slice(0, index + 1), ...inserted, ...layout.rows.slice(index + 1)] })
    setSelected(inserted[0].id)
    setPanel('content')
    return true
  }

  const features = LOCATION_FEATURES.filter((key) => item.id === 'hero' ? !key.startsWith('pricing') && !key.startsWith('booking')
    : item.id === 'pricing' ? key === 'pricingButton' : item.id === 'booking' && key.startsWith('booking'))
  const fields = shared ? {} : TEXT[item.id] ?? {}
  const lists = shared ? {} : LISTS[item.id] ?? {}
  const styleKeys = (Object.keys(LOCATION_STYLES) as (keyof typeof LOCATION_STYLES)[]).filter((key) =>
    ((key !== 'phoneColumns' && key !== 'desktopColumns') || GRID_SECTIONS.has(item.id) || item.widget === 'cards')
    && key !== 'device')
  const styleChoices = styleDevice === 'base' ? styleKeys : Object.keys(LOCATION_RESPONSIVE_STYLES) as (keyof typeof LOCATION_RESPONSIVE_STYLES)[]

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="admin-section-title">{shared ? 'Shared location service design' : 'Visual page builder'}</h2>
        <p className="text-xs text-slate-400">{dirty ? 'Unpublished changes' : 'Use {{service}}, {{location}} or {{city}} in section headings and shared copy.'}</p>
        {!shared && row.is_active === false && <p className="text-xs text-amber-300">This page is inactive. Use the Active switch when you are ready to make it public.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !state.past.length} onClick={() => dispatch({ type: 'undo' })} className="admin-btn-secondary disabled:opacity-40"><Undo2 className="h-4 w-4" /> Undo</button>
        <button type="button" disabled={busy || !state.future.length} onClick={() => dispatch({ type: 'redo' })} className="admin-btn-secondary disabled:opacity-40"><Redo2 className="h-4 w-4" /> Redo</button>
        <button type="button" className="admin-btn-primary disabled:opacity-40" disabled={busy || !dirty} onClick={publish}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{shared ? 'Publish shared design' : row.is_active === false ? 'Save page changes' : 'Publish changes'}
        </button>
      </div>
    </div>
    {olderDraft && <div className="admin-card flex flex-wrap items-center gap-3 p-3">
      <p className="text-sm text-slate-200">This browser has a draft from before the latest save.</p>
      <button type="button" className="admin-btn-secondary" onClick={() => {
        dispatch({ type: 'change', draft: olderDraft })
        setOlderDraft(null)
        setStatus({ text: 'Older draft restored. Review the preview before publishing.' })
      }}>Restore draft</button>
      <button type="button" className="admin-btn-secondary" onClick={() => setOlderDraft(null)}>Dismiss draft</button>
    </div>}
    {status && <p role={status.error ? 'alert' : 'status'} className={status.error ? 'text-sm text-red-300' : 'text-sm text-green-300'}>{status.text}</p>}
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(320px,410px)_minmax(0,1fr)]">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <legend className="sr-only">Location service builder controls</legend>
        <div className="admin-card space-y-3 p-3">
          <h3 className="admin-section-title">Sections</h3>
          <ol className="max-h-[42vh] space-y-1 overflow-y-auto">
            {layout.rows.map((section, position) => (!towing && !shared && section.id === 'towing_guide') ? null : <li key={section.id}
              className={'flex items-center gap-1 rounded-lg border p-1 ' + (item.id === section.id ? 'border-blue-500 bg-blue-950' : 'border-slate-700')}
              onDragOver={(event) => { if (dragged !== null && position > 0) event.preventDefault() }}
              onDrop={(event) => { event.preventDefault(); if (dragged !== null) moveRow(dragged, position); setDragged(null) }}>
              {!shared && position > 0 && <span draggable={!busy} className="cursor-grab p-1 text-slate-400" aria-hidden="true"
                onDragStart={(event) => { setDragged(position); event.dataTransfer.setData('text/plain', section.id) }} onDragEnd={() => setDragged(null)}><GripVertical className="h-4 w-4" /></span>}
              <button type="button" aria-pressed={item.id === section.id} className="min-w-0 flex-1 px-2 py-2 text-left text-sm" onClick={() => { setSelected(section.id); if (panel === 'page') setPanel('content') }}>
                <span className="block truncate">{label(section)}</span>
                {(!section.visible || section.style.device === 'none') && <span className="text-xs text-slate-400">Hidden</span>}
              </button>
              {!shared && position > 0 && <Arrows index={position - 1} count={layout.rows.length - 1} name={label(section)} onMove={(next) => moveRow(position, next + 1)} />}
            </li>)}
          </ol>
          {!shared && <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1"><Choice label="Widget type" value={widget} options={WIDGET_LABELS} onChange={(value) => setWidget(value as typeof widget)} /></div>
            <button type="button" disabled={layout.rows.length >= MAX_LOCATION_ROWS} onClick={() => addSection()} className="admin-btn-secondary"><Plus className="h-4 w-4" /> Add section</button>
          </div>}
        </div>
        <div className="admin-card space-y-3 p-3">
          <nav className="flex flex-wrap gap-2" aria-label="Builder controls">
            {(['content', 'style', 'page'] as const).map((tab) => <button type="button" key={tab} aria-pressed={panel === tab}
              onClick={() => setPanel(tab)} className={'admin-btn-secondary capitalize ' + (panel === tab ? 'border-blue-400 text-blue-300' : '')}>{tab === 'page' ? 'Page design' : tab}</button>)}
          </nav>
          {panel === 'page' && <>
            {shared && <Choice label="Preview example" value={samplePath} options={{ '/bangalore/bike-service-near-me': 'Bengaluru bike service', '/bangalore/hsr-layout/bike-towing-near-me': 'HSR Layout bike towing' }} onChange={setSamplePath} />}
            {!shared && <Toggle value={layout.design.inherit} onChange={(inherit) => updateDesign({ inherit })}>Use shared design</Toggle>}
            {!shared && <Link href="/location-services/shared-design" target="_blank" rel="noreferrer" className="text-sm text-blue-300 underline">Edit the shared design</Link>}
            <Choice label="Page theme" value={layout.design.theme ?? ''} options={choices(LOCATION_THEMES)} empty="Use default" onChange={(value) => updateDesign({ theme: (value || undefined) as LocationDesign['theme'] })} />
            <Choice label="Hero layout" value={layout.design.heroLayout ?? ''} options={choices(LOCATION_HERO_LAYOUTS)} empty="Use default" onChange={(value) => updateDesign({ heroLayout: (value || undefined) as LocationDesign['heroLayout'] })} />
            {!shared && <Choice label="Hero side panel" value={layout.design.heroPanel ?? 'image'}
              options={{ image: 'Service image', booking: 'Booking form' }}
              onChange={(value) => updateDesign({ heroPanel: value as LocationDesign['heroPanel'] })} />}
            {layout.design.heroPanel !== 'booking' && <Choice label="Hero image visibility" value={layout.design.heroImage ?? ''} options={{ desktop: 'Tablet and desktop', all: 'All devices', hidden: 'Hidden' }} empty="Use default" onChange={(value) => updateDesign({ heroImage: (value || undefined) as LocationDesign['heroImage'] })} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="admin-btn-secondary" onClick={() => applyPreset(true)}>Compact preset</button>
              <button type="button" className="admin-btn-secondary" onClick={() => applyPreset(false)}>Editorial preset</button>
            </div>
            {!shared && <>
              <fieldset className="space-y-2 border-t border-slate-700 pt-3">
                <legend className="text-sm font-semibold">Breadcrumb trail</legend>
                <Toggle value={layout.design.crumbs === null} onChange={(useDefault) => updateDesign({
                  crumbs: useDefault ? null : [{ name: 'Home', url: '/' }, { name: String(row.service_name ?? ''), url: '' }],
                })}>Use generated breadcrumbs</Toggle>
                {layout.design.crumbs !== null && <LinkOptionsProvider>
                  <BreadcrumbFields items={layout.design.crumbs} onChange={(crumbs) => updateDesign({ crumbs })} />
                </LinkOptionsProvider>}
              </fieldset>
              <fieldset className="space-y-2 border-t border-slate-700 pt-3">
                <legend className="text-sm font-semibold">Floating buttons</legend>
                {LOCATION_FLOATING_BUTTONS.map((button) => <Choice key={button}
                  label={{ call: 'Call', whatsapp: 'WhatsApp', chat: 'Milo chat' }[button]}
                  value={layout.design.floating?.[button] ?? ''} options={LOCATION_STYLES.device} empty="Use site settings"
                  onChange={(value) => updateDesign({ floating: { ...layout.design.floating, [button]: (value || undefined) as LocationDevice | undefined } })} />)}
              </fieldset>
              <LocationTemplateLibrary layout={layout} onApply={applyTemplate} onInsert={insertTemplateSections} />
              <h3 className="text-sm font-semibold">Search and social sharing</h3>
              {Object.entries({ meta_title: 'Search title', meta_description: 'Search description', meta_keywords: 'Meta keywords', og_image_url: 'Social image URL' }).map(([key, name]) =>
                <EditInput key={key} label={name} value={String(draft.fields[key] ?? row[key] ?? '')} maxLength={1000} onChange={(value) => updateField(key, value)} />)}
              <BrandImageButton onSelect={(media) => updateField('og_image_url', media.public_url)} />
            </>}
          </>}
          {panel === 'style' && <>
            <h3 className="admin-section-title">{label(item)}</h3>
            {styleDevice === 'base' && <>
              <SectionColor label="Background color" fallback="#ffffff" value={item.style.backgroundColor ?? ''}
                onChange={(backgroundColor) => updateItem({ style: { ...item.style, backgroundColor } })} />
              <SectionColor label="Heading color" fallback="#111827" value={item.style.headingColor ?? ''}
                onChange={(headingColor) => updateItem({ style: { ...item.style, headingColor } })} />
            </>}
            {item.id !== 'hero' && <DeviceVisibility value={item.style.device}
              onChange={(device) => updateItem({ style: { ...item.style, device } })} />}
            <Choice label="Edit styles for" value={styleDevice} options={{ base: 'All devices', ...SCREEN_LABELS }}
              onChange={(value) => setStyleDevice(value as typeof styleDevice)} />
            {styleChoices.map((key) => <Choice key={key} label={STYLE_LABELS[key]}
              value={(styleDevice === 'base' ? item.style[key] : item.style.responsive?.[styleDevice]?.[key as keyof typeof LOCATION_RESPONSIVE_STYLES]) ?? ''}
              empty={styleDevice === 'base' ? 'Use default' : 'Use inherited style'} options={LOCATION_STYLES[key]}
              onChange={(value) => {
                const patch = { [key]: value || undefined }
                updateItem({ style: styleDevice === 'base' ? { ...item.style, ...patch } : {
                  ...item.style, responsive: { ...item.style.responsive, [styleDevice]: { ...item.style.responsive?.[styleDevice], ...patch } },
                } })
              }} />)}
            {!shared && <EditInput label="Section anchor" value={item.style.anchor ?? ''} maxLength={64}
              onChange={(anchor) => updateItem({ style: { ...item.style, anchor } })} />}
          </>}
          {panel === 'content' && <>
            <h3 className="admin-section-title">{label(item)}</h3>
            {!shared && item.id !== 'hero' && <Toggle value={item.visible} onChange={(visible) => updateItem({ visible })}>Show section</Toggle>}
            {item.id !== 'hero' && item.widget !== 'divider' && <EditInput label="Section heading" value={item.heading} onChange={(heading) => updateItem({ heading })} />}
            {features.map((key) => <div key={key} className="grid grid-cols-2 items-center gap-2">
              <Toggle value={layout.design.style[key] !== false}
                onChange={(value) => updateDesign({ style: { ...layout.design.style, [key]: value } })}>Show {FEATURE_LABELS[key].toLowerCase()}</Toggle>
              <Choice label={FEATURE_LABELS[key] + ' devices'} value={layout.design.featureDevices?.[key] ?? ''} empty="Use default" options={LOCATION_STYLES.device}
                onChange={(value) => updateDesign({ featureDevices: { ...layout.design.featureDevices, [key]: (value || undefined) as LocationDevice | undefined } })} />
            </div>)}
            {Object.entries(fields).map(([key, name]) => <EditInput key={key} label={name} value={String(draft.fields[key] ?? row[key] ?? '')}
              multiline={/para|body|conclusion|subheading|disclaimer/.test(key)} maxLength={7000} onChange={(value) => updateField(key, value)} />)}
            {!shared && item.id === 'hero' && <BrandImageButton onSelect={(media) => update({ ...draft, fields: { ...draft.fields, hero_image_url: media.public_url, hero_image_alt: media.alt_text ?? media.title ?? '', hero_image_meta: toImageMeta(media) } })} />}
            {Object.entries(COPY[item.id] ?? {}).filter(([key]) => !key.startsWith('heroBooking') || layout.design.heroPanel === 'booking')
              .map(([key, name]) => <EditInput key={key} label={name} value={layout.design.copy[key as keyof LocationDesign['copy']] ?? ''}
                multiline={/Body|Note|Intro|BookingText/.test(key)} maxLength={2000} onChange={(value) => updateDesign({ copy: { ...layout.design.copy, [key]: value } })} />)}
            {Object.entries(lists).map(([key, name]) => <Repeater key={key} label={name} value={draft.fields[key] ?? originalFields[key]} keys={LOCATION_LIST_KEYS[key as keyof typeof LOCATION_LIST_KEYS]} onChange={(value) => updateField(key, value)} />)}
            {item.id === 'trust' && <>
              <Toggle value={layout.design.trust === null} onChange={(useDefault) => updateDesign({ trust: useDefault ? null : [] })}>Use default badges</Toggle>
              {layout.design.trust !== null && <Repeater label="Badges" value={layout.design.trust} keys={['label', 'icon']} onChange={(trust) => updateDesign({ trust: trust as LocationDesign['trust'] })} />}
            </>}
            {item.id === 'towing_guide' && <>
              <Toggle value={layout.design.guide === null} onChange={(useDefault) => updateDesign({ guide: useDefault ? null : [] })}>Use default towing rows</Toggle>
              {layout.design.guide !== null && <Repeater label="Towing rows" value={layout.design.guide} keys={['title', 'body']} onChange={(guide) => updateDesign({ guide: guide as LocationDesign['guide'] })} />}
              <Toggle value={layout.design.guideDetails === null} onChange={(useDefault) => updateDesign({ guideDetails: useDefault ? null : [] })}>Use default dispatch checklist</Toggle>
              {layout.design.guideDetails !== null && <Repeater label="Dispatch checklist" value={layout.design.guideDetails.map((label) => ({ label }))}
                keys={['label']} onChange={(value) => updateDesign({ guideDetails: value.map((entry) => entry.label) })} />}
            </>}
            {item.widget && <>
              {item.widget === 'cities' && <p className="text-xs text-slate-400">Uses the published city coverage from the homepage.</p>}
              {item.widget === 'booking-form' && <p className="text-xs text-slate-400">Uses the Fiixup booking form and published booking cities. Preview submissions are disabled.</p>}
              {item.widget === 'editorial' && <LinkOptionsProvider>
                <BlockEditor serviceTools blocks={editableBlocks(item.blocks)} onChange={(blocks) => updateItem({ blocks })} />
              </LinkOptionsProvider>}
              {item.widget !== 'divider' && <EditInput label={item.widget === 'html' ? 'HTML markup' : 'Section text'} value={item.body ?? ''} multiline
                maxLength={item.widget === 'html' ? 12000 : 4000} onChange={(body) => updateItem({ body })} />}
              {item.widget === 'html' && <p className="text-xs text-slate-400">Supports formatted text, links, tables and disclosure sections. Scripts, forms and inline CSS are removed.</p>}
              {item.widget === 'video' && <EditInput label="YouTube video URL or ID" value={item.items?.[0]?.href ?? ''} maxLength={1000}
                onChange={(href) => updateItem({ items: [{ title: item.heading, body: '', href }] })} />}
              {['image', 'cards', 'buttons', 'accordion', 'checklist'].includes(item.widget) &&
                <Repeater label={WIDGET_LABELS[item.widget]} value={item.items} keys={item.widget === 'buttons' ? ['title', 'href'] : item.widget === 'accordion' || item.widget === 'checklist' ? ['title', 'body'] : item.widget === 'cards' ? ['title', 'body', 'href', 'icon'] : ['title', 'body', 'href']}
                  limit={item.widget === 'image' ? 1 : MAX_LOCATION_ITEMS} onChange={(items) => updateItem({ items: items as LocationSection['items'] })} />}
              {item.widget === 'image' && <BrandImageButton onSelect={(media) => updateItem({ items: [{ title: media.alt_text ?? media.title ?? '', body: item.items?.[0]?.body ?? '', href: media.public_url }] })} />}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="admin-btn-secondary" disabled={layout.rows.length >= MAX_LOCATION_ROWS} onClick={() => addSection(item)}><Copy className="h-4 w-4" /> Duplicate</button>
                <button type="button" className="admin-btn-secondary text-red-300" onClick={() => { updateLayout({ ...layout, rows: layout.rows.filter((section) => section.id !== item.id) }); setSelected('hero') }}><Trash2 className="h-4 w-4" /> Remove section</button>
              </div>
            </>}
            {openDetails && DETAILS[item.id] && <button type="button" className="admin-btn-secondary" onClick={() => openDetails(DETAILS[item.id].tab)}>{DETAILS[item.id].label}</button>}
          </>}
        </div>
      </fieldset>
      <LocationDraftPreviewFrame key={samplePath} path={samplePath} row={row} draft={draft} selected={panel === 'page' ? 'hero' : item.id} shared={shared} />
    </div>
  </div>
}
