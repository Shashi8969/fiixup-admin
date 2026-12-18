'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical, ImageIcon, Monitor, Plus, Smartphone, Trash2 } from 'lucide-react'
import {
  BRAND_ALIGNMENTS, BRAND_BACKGROUNDS, BRAND_BLOCK_LABELS, BRAND_SPACING, BRAND_THEMES, BRAND_WIDTHS,
  MAX_BRAND_BLOCKS, MAX_BRAND_ITEMS, applySharedBrandBlocks, isDirectoryGrid, itemOf, newBrandBlock,
  type BrandBlock, type BrandBlockType, type BrandItem, type BrandLayout,
} from '@/lib/brand-layout'

import { MediaLibraryPickerModal, type PickedMedia } from '@/components/media/MediaLibraryPickerModal'

type Choice = { value: string; label: string; vehicleType?: 'car' | 'bike' }
type BuilderMode = 'brand' | 'directory' | 'shared'
type PreviewBrand = { slug: string; brandName: string; vehicleType: 'car' | 'bike'; logoUrl: string; logoAlt: string; logoTitle?: string }
const kinds = Object.keys(BRAND_BLOCK_LABELS) as BrandBlockType[]
const singular: Record<BrandBlockType, string> = {
  badges: 'Badge', models: 'Model', issues: 'Issue', services: 'Service', cities: 'City',
  about: 'Link', text: 'Link', image: 'Image', process: 'Step', testimonials: 'Testimonial',
  faq: 'FAQ', benefits: 'Benefit', related: 'Brand', booking: 'Button', carGrid: 'Car brand', bikeGrid: 'Bike brand',
}

export function EditInput({ label, value, onChange, multiline = false, maxLength = 240, list }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; maxLength?: number; list?: string
}) {
  return <label className="block space-y-1.5">
    <span className="admin-label">{label}</span>
    {multiline
      ? <textarea className="admin-textarea" rows={3} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />
      : <input className="admin-input" value={value} maxLength={maxLength} list={list} onChange={(event) => onChange(event.target.value)} />}
  </label>
}

function SelectField<T extends string>({ label, value, options, onChange, labels }: {
  label: string; value: T; options: readonly T[]; onChange: (value: T) => void; labels?: Partial<Record<T, string>>
}) {
  return <label className="block space-y-1.5">
    <span className="admin-label">{label}</span>
    <select className="admin-input" value={value} onChange={(event) => onChange(event.target.value as T)}>
      {options.map((option) => <option key={option} value={option}>{labels?.[option] || option[0].toUpperCase() + option.slice(1)}</option>)}
    </select>
  </label>
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return <label className="inline-flex items-center gap-2 text-sm text-slate-200">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{children}
  </label>
}

function move<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function MoveButtons({ index, count, label, onMove }: { index: number; count: number; label: string; onMove: (next: number) => void }) {
  return <>
    <button className="admin-btn-secondary px-2 disabled:opacity-35" type="button" aria-label={`Move ${label} up`} title="Move up" disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp className="h-4 w-4" /></button>
    <button className="admin-btn-secondary px-2 disabled:opacity-35" type="button" aria-label={`Move ${label} down`} title="Move down" disabled={index === count - 1} onClick={() => onMove(index + 1)}><ArrowDown className="h-4 w-4" /></button>
  </>
}

export function BrandImageButton({ onSelect }: { onSelect: (item: PickedMedia) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="admin-btn-secondary" onClick={() => setOpen(true)}><ImageIcon className="h-4 w-4" /> Browse media library</button>
    {open && <MediaLibraryPickerModal onClose={() => setOpen(false)} onSelect={(item) => { onSelect(item); setOpen(false) }} />}
  </>
}

function ItemFields({ items, onChange, kind }: { items: BrandItem[]; onChange: (items: BrandItem[]) => void; kind: BrandBlockType }) {
  const label = singular[kind]
  const hasLink = ['about', 'text', 'image', 'cities', 'booking'].includes(kind)
  const hasBody = ['issues', 'cities', 'image', 'process', 'testimonials', 'faq', 'benefits'].includes(kind)
  const titleLabels: Partial<Record<BrandBlockType, string>> = { faq: 'Question', image: 'Alt text', testimonials: 'Attribution', booking: 'Button label', cities: 'City name' }
  const titleLabel = titleLabels[kind] || label
  const bodyLabel = kind === 'faq' ? 'Answer' : kind === 'image' ? 'Caption' : kind === 'testimonials' ? 'Quote' : 'Description'
  const hrefLabel = kind === 'cities' ? 'Published city page' : kind === 'image' ? 'Image URL' : 'Destination'
  const limit = kind === 'image' ? 1 : kind === 'booking' ? 3 : MAX_BRAND_ITEMS

  return <div className="space-y-3">
    {items.map((item, index) => {
      const set = (patch: Partial<BrandItem>) => onChange(items.map((entry, position) => position === index ? { ...entry, ...patch } : entry))
      return <div key={index} className="space-y-2 rounded-lg border border-slate-700 p-3">
        <EditInput label={titleLabel} value={item.title} onChange={(title) => set({ title })} />
        {hasBody && <EditInput label={bodyLabel} value={item.body} onChange={(body) => set({ body })} multiline maxLength={2500} />}
        {hasLink && <EditInput label={hrefLabel} value={item.href} onChange={(href) => set({ href })} maxLength={1000} list={kind === 'cities' ? 'brand-city-paths' : undefined} />}
        <div className="flex gap-2">
          {items.length > 1 && <MoveButtons index={index} count={items.length} label={`${label.toLowerCase()} ${index + 1}`} onMove={(next) => onChange(move(items, index, next))} />}
          <button type="button" className="admin-btn-secondary" aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} onClick={() => onChange(items.filter((_, position) => index !== position))}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    })}
    {kind === 'image' && <BrandImageButton onSelect={(image) => onChange([itemOf(image.alt_text || image.title || '', items[0]?.body || '', image.public_url)])} />}
    <button type="button" className="admin-btn-secondary disabled:opacity-50" disabled={items.length >= limit} onClick={() => onChange([...items, itemOf()])}>
      <Plus className="h-4 w-4" /> Add {label.toLowerCase()}
    </button>
  </div>
}

function StyleFields({ value, onChange }: {
  value: Pick<BrandBlock, 'alignment' | 'background' | 'spacing'>; onChange: (patch: Partial<Pick<BrandBlock, 'alignment' | 'background' | 'spacing'>>) => void
}) {
  return <div className="grid gap-2 sm:grid-cols-3">
    <SelectField label="Alignment" value={value.alignment} options={BRAND_ALIGNMENTS} onChange={(alignment) => onChange({ alignment })} />
    <SelectField label="Background" value={value.background} options={BRAND_BACKGROUNDS} onChange={(background) => onChange({ background })} />
    <SelectField label="Spacing" value={value.spacing} options={BRAND_SPACING} onChange={(spacing) => onChange({ spacing })} />
  </div>
}

function CatalogPicker({ block, picks, onChange }: { block: BrandBlock; picks: Choice[]; onChange: (selection: string[] | null) => void }) {
  return <div className="space-y-2">
    <Toggle checked={block.selection === null} onChange={(checked) => onChange(checked ? null : [])}>
      {block.type === 'services' ? 'Show all linked services' : isDirectoryGrid(block.type) ? 'Show all published brands in this group' : 'Show up to six matching brands'}
    </Toggle>
    {block.selection !== null && <div className="grid gap-2 rounded-lg border border-slate-700 p-3">
      {picks.map(({ value, label }) => <Toggle key={value} checked={block.selection?.includes(value) ?? false} onChange={(checked) => {
        const previous = block.selection ?? []
        onChange(checked ? [...previous, value] : previous.filter((slug) => value !== slug))
      }}>{label}</Toggle>)}
      {!picks.length && <p className="text-sm text-slate-400">No published entries are available.</p>}
    </div>}
  </div>
}

function ServiceCardFields({ block, services, onChange }: { block: BrandBlock; services: Choice[]; onChange: (patch: Partial<BrandBlock>) => void }) {
  const [slug, setSlug] = useState('')
  const href = '/services/' + slug
  const item = block.items.find((entry) => entry.href === href)
  function setCopy(patch: Partial<BrandItem>) {
    const next = { ...(item ?? itemOf('', '', href)), ...patch }
    const items = block.items.filter((entry) => entry.href !== href)
    onChange({ items: next.title || next.body ? [...items, next] : items })
  }

  return <div className="space-y-3 border-t border-slate-700 pt-3">
    <div className="flex flex-wrap gap-3">
      <Toggle checked={block.showPrices !== false} onChange={(showPrices) => onChange({ showPrices })}>Show prices</Toggle>
      <Toggle checked={block.showDurations !== false} onChange={(showDurations) => onChange({ showDurations })}>Show durations</Toggle>
    </div>
    {services.length > 0 && <label className="block space-y-1.5">
      <span className="admin-label">Edit a card?s copy</span>
      <select className="admin-input" value={slug} onChange={(event) => setSlug(event.target.value)}>
        <option value="">Choose a service</option>
        {services.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    {slug && <>
      <EditInput label="Card title" value={item?.title ?? ''} onChange={(title) => setCopy({ title })} />
      <EditInput label="Card description" value={item?.body ?? ''} multiline onChange={(body) => setCopy({ body })} maxLength={2500} />
      <p className="text-xs text-slate-400">Blank fields use the service catalog copy. <a href={href} target="_blank" rel="noreferrer" className="text-blue-300 underline">Edit catalog prices and duration</a></p>
    </>}
  </div>
}

function DraftPreview({ base, brand, layout, section }: { base: string; brand: PreviewBrand; layout: BrandLayout; section: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [connected, setConnected] = useState(false)
  const [reload, setReload] = useState(0)
  const url = new URL(`/admin-preview/brand/${brand.slug}`, base)
  const origin = url.origin
  const payload = useRef({ brand, layout, section })

  useEffect(() => {
    const handle = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type !== 'fiixup-brand-preview-ready' || event.data.slug !== brand.slug) return
      frame.current?.contentWindow?.postMessage({ type: 'fiixup-brand-preview', slug: brand.slug, ...payload.current }, origin)
      setConnected(true)
    }
    window.addEventListener('message', handle)
    return () => window.removeEventListener('message', handle)
  }, [brand.slug, origin])

  useEffect(() => {
    payload.current = { brand, layout, section }
    frame.current?.contentWindow?.postMessage({ type: 'fiixup-brand-preview', slug: brand.slug, ...payload.current }, origin)
  }, [brand, layout, origin, section])

  return <section className="admin-card min-w-0 overflow-hidden xl:sticky xl:top-4 xl:self-start" aria-label="Draft preview">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-3">
      <div><h2 className="text-sm font-semibold text-white">Draft preview</h2><p className="text-xs text-slate-400">{connected ? 'Shows your edits before publishing' : 'Waiting for the public preview page'}</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="admin-btn-secondary" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}><Monitor className="h-4 w-4" /> Desktop</button>
        <button type="button" className="admin-btn-secondary" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}><Smartphone className="h-4 w-4" /> Mobile</button>
        <button type="button" className="admin-btn-secondary" onClick={() => { setConnected(false); setReload(reload + 1) }}>Reload</button>
      </div>
    </div>
    <iframe key={`${url.href}-${reload}`} ref={frame} src={url.href} title="Brand page draft preview"
      className={`mx-auto block h-[72vh] min-h-[420px] bg-white ${device === 'mobile' ? 'w-full max-w-[390px]' : 'w-full'}`}
      sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
  </section>
}

export function BrandPageBuilder({ layout, onChange, brand, base, services, related, cityPaths, publishing, mode = 'brand', shared }: {
  layout: BrandLayout; onChange: (layout: BrandLayout) => void; brand: PreviewBrand; base: string
  services: Choice[]; related: Choice[]; cityPaths: string[]; publishing: boolean
  mode?: BuilderMode; shared?: BrandLayout
}) {
  const [selected, setSelected] = useState('hero')
  const [addType, setAddType] = useState<BrandBlockType>('text')
  const [dragged, setDragged] = useState<string | null>(null)
  const block = layout.blocks.find((item) => item.id === selected)
  const displayName = layout.displayName || brand.brandName
  const previewLayout = mode === 'shared'
    ? applySharedBrandBlocks({ ...layout, hero: { ...layout.hero, inheritButtons: true }, blocks: layout.blocks.map((item) => ({ ...item, inherit: true })) }, layout, displayName)
    : shared ? applySharedBrandBlocks(layout, shared, mode === 'directory' ? 'Fiixup' : displayName) : layout
  const sharedBlock = block && shared?.blocks.find((item) => item.type === block.type)
  const inherited = !!(mode !== 'shared' && block?.inherit && sharedBlock)
  const sectionTypes = kinds.filter((type) => mode === 'directory'
    ? !['about', 'models', 'issues', 'services', 'related'].includes(type)
    : !isDirectoryGrid(type))
  const choices = block?.type === 'services' ? services : isDirectoryGrid(block?.type ?? 'text')
    ? related.filter((item) => item.vehicleType === (block?.type === 'carGrid' ? 'car' : 'bike')) : related
  const setHero = (patch: Partial<BrandLayout['hero']>) => onChange({ ...layout, hero: { ...layout.hero, ...patch } })
  const setBlock = (patch: Partial<BrandBlock>) => onChange({ ...layout, blocks: layout.blocks.map((item) => item.id === selected ? { ...item, ...patch } : item) })
  const moveBlock = (from: number, to: number) => onChange({ ...layout, blocks: move(layout.blocks, from, to) })

  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
    <fieldset disabled={publishing} className="min-w-0 space-y-4">
      <div className="admin-card space-y-3 p-4">
        <h2 className="admin-section-title">Page sections</h2>
        <button type="button" aria-pressed={selected === 'hero'} className={`w-full rounded-lg border p-2 text-left text-sm ${selected === 'hero' ? 'border-blue-400 bg-blue-950' : 'border-slate-700'}`} onClick={() => setSelected('hero')}>{mode === 'shared' ? 'Hero buttons' : 'Hero'}</button>
        <ol className="max-h-[40vh] space-y-2 overflow-y-auto">
          {layout.blocks.map((item, index) => <li key={item.id} className={`flex items-center gap-1 rounded-lg border p-1 ${selected === item.id ? 'border-blue-400 bg-blue-950' : 'border-slate-700'} ${dragged === item.id ? 'opacity-55' : ''}`}
            onDragOver={(event) => { if (mode !== 'shared' && dragged && dragged !== item.id) event.preventDefault() }}
            onDrop={(event) => { event.preventDefault(); moveBlock(layout.blocks.findIndex((entry) => entry.id === dragged), index); setDragged(null) }}>
            {mode !== 'shared' && <span className="cursor-grab px-1 text-slate-400" draggable={!publishing} aria-hidden="true"
              onDragStart={(event) => { setDragged(item.id); event.dataTransfer.setData('text/plain', item.id); event.dataTransfer.effectAllowed = 'move' }}
              onDragEnd={() => setDragged(null)}><GripVertical className="h-4 w-4" /></span>}
            <button type="button" aria-pressed={selected === item.id} className="min-w-0 flex-1 px-1 py-2 text-left text-sm" onClick={() => setSelected(item.id)}>
              <span className="block truncate">{item.heading || BRAND_BLOCK_LABELS[item.type]}</span>
              {!item.enabled && <span className="text-xs text-slate-400">Hidden</span>}
              {mode !== 'shared' && item.inherit && <span className="ml-2 text-xs text-blue-300">Shared</span>}
            </button>
            {mode !== 'shared' && <MoveButtons index={index} count={layout.blocks.length} label={item.heading || BRAND_BLOCK_LABELS[item.type]} onMove={(next) => moveBlock(index, next)} />}
          </li>)}
        </ol>
        {mode !== 'shared' && <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><SelectField label="Section type" value={addType} options={sectionTypes} labels={BRAND_BLOCK_LABELS} onChange={setAddType} /></div>
          <button type="button" className="admin-btn-secondary disabled:opacity-50" disabled={layout.blocks.length >= MAX_BRAND_BLOCKS} onClick={() => {
            const id = crypto.randomUUID()
            onChange({ ...layout, blocks: [...layout.blocks, newBrandBlock(addType, id, displayName)] })
            setSelected(id)
          }}><Plus className="h-4 w-4" /> Add section</button>
        </div>}
      </div>
      <div className="admin-card space-y-3 p-4">
        <h2 className="admin-section-title">{block ? BRAND_BLOCK_LABELS[block.type] : mode === 'shared' ? 'Hero buttons' : 'Hero'}</h2>
        {block ? <>
          <Toggle checked={block.enabled} onChange={(enabled) => setBlock({ enabled })}>Show section</Toggle>
          {mode !== 'shared' && sharedBlock && <Toggle checked={inherited} onChange={(inherit) => {
            const resolved = previewLayout.blocks.find((item) => item.id === block.id)
            setBlock(inherit ? { inherit: true } : { ...resolved, enabled: block.enabled, inherit: false })
          }}>Use shared section</Toggle>}
          {inherited ? <p className="text-sm text-slate-400">Edit the shared copy and style in <a className="text-blue-300 underline" href="/brands/shared-sections" target="_blank" rel="noreferrer">Shared sections</a>, or turn this off to customise this page.</p> : <>
          <EditInput label="Heading" value={block.heading} onChange={(heading) => setBlock({ heading })} />
          <EditInput label={block.type === 'badges' ? 'Note beneath badges' : 'Section text'} value={block.body} onChange={(body) => setBlock({ body })} multiline maxLength={2500} />
          <StyleFields value={block} onChange={setBlock} />
          <SelectField label="Content width" value={block.width} options={BRAND_WIDTHS} onChange={(width) => setBlock({ width })} />
          {block.type === 'services' || block.type === 'related' || isDirectoryGrid(block.type) ? <CatalogPicker block={block} picks={choices} onChange={(selection) => setBlock({ selection })} />
            : <ItemFields key={block.id} kind={block.type} items={block.items} onChange={(items) => setBlock({ items })} />}
          {block.type === 'services' && <ServiceCardFields key={block.id} block={block} services={services} onChange={setBlock} />}
          </>}
          {mode !== 'shared' && <button type="button" className="admin-btn-secondary text-red-300" onClick={() => {
            onChange({ ...layout, blocks: layout.blocks.filter((item) => item.id !== block.id) })
            setSelected('hero')
          }}><Trash2 className="h-4 w-4" /> Remove section</button>}
        </> : <>
          {mode !== 'shared' && <>
          {mode === 'brand' && <EditInput label="Public brand name" value={layout.displayName ?? ''} maxLength={120} onChange={(displayName) => onChange({ ...layout, displayName })} />}
          <EditInput label="Main heading" value={layout.hero.heading} onChange={(heading) => setHero({ heading })} />
          <EditInput label="Hero badge" value={layout.hero.badge} onChange={(badge) => setHero({ badge })} maxLength={120} />
          <EditInput label="Hero text" value={layout.hero.body} onChange={(body) => setHero({ body })} multiline maxLength={2500} />
          <SelectField label="Page colour" value={layout.theme} options={BRAND_THEMES} onChange={(theme) => onChange({ ...layout, theme })} />
          <StyleFields value={layout.hero} onChange={setHero} />
          <div className="flex flex-wrap gap-3">
            {mode === 'brand' && <Toggle checked={layout.hero.showLogo} onChange={(showLogo) => setHero({ showLogo })}>Show logo</Toggle>}
            <Toggle checked={layout.hero.showBreadcrumbs} onChange={(showBreadcrumbs) => setHero({ showBreadcrumbs })}>Show breadcrumb</Toggle>
          </div>
          </>}
          {mode !== 'shared' && shared && <Toggle checked={layout.hero.inheritButtons === true} onChange={(inheritButtons) => setHero({
            inheritButtons, buttons: inheritButtons ? layout.hero.buttons : previewLayout.hero.buttons,
          })}>Use shared hero buttons</Toggle>}
          {!(mode !== 'shared' && shared && layout.hero.inheritButtons) && <ItemFields kind="booking" items={layout.hero.buttons} onChange={(buttons) => setHero({ buttons })} />}
        </>}
      </div>
      <datalist id="brand-city-paths">{cityPaths.map((path) => <option key={path} value={path} />)}</datalist>
    </fieldset>
    <DraftPreview base={base} brand={{ ...brand, brandName: displayName }} layout={previewLayout} section={selected} />
  </div>
}
