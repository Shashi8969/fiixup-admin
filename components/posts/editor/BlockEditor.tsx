'use client'

import { useRef, useState } from 'react'
import { clsx } from 'clsx'
import {
  AlertTriangle, BarChart3, CheckSquare, ChevronDown, ChevronUp, Code2,
  Copy, FileText, Footprints, HelpCircle, Image as ImageIcon, LibraryBig, ListTree,
  LayoutGrid, Link2, List, Megaphone, Minus, Plus, Quote, Table,
  Trash2, Type, Video, PhoneCall, Route, Square,
} from 'lucide-react'
import type { Block } from '@/components/posts/editor/types'
import { defaultBlock, uid } from '@/utils/posts/blockUtils'
import { RichTextField } from '@/components/posts/editor/RichTextField'
import { MediaLibraryPickerModal, type PickedMedia } from '@/components/media/MediaLibraryPickerModal'
import { EDITORIAL_ICONS, editorialHeadingLevel, editorialRecord, editorialYoutubeId } from '@/lib/editorial-blocks'
import { TableBlockEditor } from './TableBlockEditor'
import { BreadcrumbFields } from './BreadcrumbFields'
import { ButtonGroupFields } from './ButtonGroupFields'
import { EditorialLibrary } from './EditorialLibrary'
import { RealReviewsPicker } from './RealReviewsPicker'
import { Star } from 'lucide-react'

const BLOCK_TYPES = [
  { type: 'heading',      icon: Type,          label: 'Heading',      color: 'text-purple-400' },
  { type: 'table_of_contents', icon: ListTree,  label: 'Table of contents', color: 'text-teal-400' },
  { type: 'button_group', icon: Link2,          label: 'Button group', color: 'text-blue-400' },
  { type: 'paragraph',    icon: FileText,       label: 'Paragraph',    color: 'text-blue-400'   },
  { type: 'list',         icon: List,           label: 'List',         color: 'text-green-400'  },
  { type: 'table',        icon: Table,          label: 'Table',        color: 'text-cyan-400'   },
  { type: 'tip',          icon: CheckSquare,    label: 'Tip',          color: 'text-amber-400'  },
  { type: 'warning',      icon: AlertTriangle,  label: 'Warning',      color: 'text-red-400'    },
  { type: 'image',        icon: ImageIcon,      label: 'Image',        color: 'text-pink-400'   },
  { type: 'video',        icon: Video,          label: 'YouTube video', color: 'text-red-400'  },
  { type: 'box',          icon: Square,         label: 'Content box',   color: 'text-blue-400' },
  { type: 'feature_grid', icon: LayoutGrid,     label: 'Icon cards',    color: 'text-cyan-400' },
  { type: 'booking_form', icon: PhoneCall,      label: 'Booking form',  color: 'text-green-400' },
  { type: 'breadcrumb_trail', icon: Route,      label: 'Breadcrumbs',   color: 'text-amber-400' },
  { type: 'quote',        icon: Quote,          label: 'Quote',        color: 'text-indigo-400' },
  { type: 'code',         icon: Code2,          label: 'Code',         color: 'text-green-300'  },
  { type: 'divider',      icon: Minus,          label: 'Divider',      color: 'text-gray-400'   },
  { type: 'cta',          icon: Megaphone,      label: 'CTA',          color: 'text-orange-400' },
  { type: 'faq',          icon: HelpCircle,     label: 'FAQ',          color: 'text-yellow-400' },
  { type: 'steps',        icon: Footprints,     label: 'Steps',        color: 'text-teal-400'   },
  { type: 'link',         icon: Link2,          label: 'Link',         color: 'text-blue-300'   },
  { type: 'service_card', icon: LayoutGrid,     label: 'Service Card', color: 'text-violet-400' },
  { type: 'pros_cons',    icon: BarChart3,      label: 'Pros / Cons',  color: 'text-emerald-400'},
  { type: 'comparison',   icon: Table,          label: 'Comparison',   color: 'text-rose-400'   },
] as const

export function BlockEditor({ blocks, onChange, serviceTools = false, maxBlocks = Infinity }: {
  blocks: Block[]; onChange: (b: Block[]) => void; serviceTools?: boolean; maxBlocks?: number;
}) {
  const [showPicker, setShowPicker] = useState<number | null>(null)
  const [libraryTarget, setLibraryTarget] = useState<{ blockId?: string }>()
  const [showReviewsPicker, setShowReviewsPicker] = useState(false)
  const libraryTop = useRef<HTMLDivElement>(null)
  const remaining = Math.max(0, maxBlocks - blocks.length)

  function insert(newBlocks: Block[], afterIndex: number) {
    if (newBlocks.length > remaining) return
    const next = [...blocks]
    next.splice(afterIndex + 1, 0, ...newBlocks)
    onChange(next)
    setShowPicker(null)
  }
  const addBlock = (type: string, afterIndex: number) => insert([{ ...defaultBlock(type), _id: uid() } as Block], afterIndex)
  const updateBlock = (i: number, b: Block) => { const n = [...blocks]; n[i] = b; onChange(n) }
  const removeBlock = (i: number) => onChange(blocks.filter((_, idx) => idx !== i))
  const moveBlock   = (i: number, dir: -1|1) => {
    const n = [...blocks], t = i + dir
    if (t < 0 || t >= n.length) return
    ;[n[i], n[t]] = [n[t], n[i]]; onChange(n)
  }

  return (
    <div className="space-y-2">
      <div ref={libraryTop} className="flex scroll-mt-20 flex-wrap gap-2">
        <button type="button" className="admin-btn-secondary" aria-expanded={Boolean(libraryTarget)}
          onClick={() => setLibraryTarget(libraryTarget ? undefined : {})}><LibraryBig size={14} /> Block library</button>
        {!serviceTools && (
          <>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 9}
              onClick={() => insert(blogSeoStarter(), blocks.length - 1)}>
              <Plus size={14} /> SEO blog starter
            </button>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 16}
              onClick={() => insert(cityGuideStarter(), blocks.length - 1)}>
              <Route size={14} /> City guide starter (2027)
            </button>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 1}
              onClick={() => insert([priceTablePreset()], blocks.length - 1)}>
              <Table size={14} /> Price table
            </button>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 1}
              onClick={() => insert([comparisonPreset()], blocks.length - 1)}>
              <BarChart3 size={14} /> Comparison
            </button>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 1}
              onClick={() => insert([symptomTablePreset()], blocks.length - 1)}>
              <AlertTriangle size={14} /> Symptom table
            </button>
            <button type="button" className="admin-btn-secondary" disabled={remaining < 1}
              onClick={() => setShowReviewsPicker((v) => !v)}>
              <Star size={14} className="text-amber-400" /> Real reviews
            </button>
          </>
        )}
        {serviceTools && <button type="button" className="admin-btn-secondary" disabled={remaining < 8}
          onClick={() => insert(serviceGuideStarter(), blocks.length - 1)}>
          <Plus size={14} /> Add service guide starter
        </button>}
      </div>
      {showReviewsPicker && (
        <RealReviewsPicker
          onClose={() => setShowReviewsPicker(false)}
          onInsert={(picked) => {
            insert([{
              _id: uid(),
              type: 'reviews',
              items: picked.map(({ name, area, vehicle, rating, body, source }) => ({
                name, area, vehicle, rating, body, source,
              })),
            } as Block], blocks.length - 1)
            setShowReviewsPicker(false)
          }}
        />
      )}
      {libraryTarget && <EditorialLibrary
        selection={libraryTarget.blockId ? blocks.filter(({ _id }) => _id === libraryTarget.blockId) : blocks}
        serviceTools={serviceTools} available={remaining}
        onInsert={(entries) => { insert(entries, blocks.length - 1); setLibraryTarget(undefined) }}
        onClose={() => setLibraryTarget(undefined)} />}
      {remaining > 0 && <AddBlockRow serviceTools={serviceTools} onAdd={(t) => addBlock(t, -1)} open={showPicker === -1} onToggle={() => setShowPicker(showPicker === -1 ? null : -1)} />}
      {!remaining && <p className="text-xs text-slate-400">This section has reached its block limit.</p>}
      {blocks.length === 0 && (
        <div className="admin-card p-10 text-center text-[#6b7280] text-sm">
          No blocks yet. Click <strong>+ Add Block</strong> above to start writing.
        </div>
      )}
      {blocks.map((block, i) => (
        <div key={block._id}>
          <BlockCard block={block} index={i} total={blocks.length} minimumHeadingLevel={serviceTools ? 3 : 2}
            onUpdate={(b) => updateBlock(i, b)}
            onDuplicate={remaining ? () => insert([{ ...block, _id: uid() }], i) : undefined}
            onSaveTemplate={() => {
              setLibraryTarget({ blockId: block._id })
              libraryTop.current?.scrollIntoView({ block: 'start' })
            }}
            onRemove={() => removeBlock(i)}
            onMove={(dir) => moveBlock(i, dir)} />
          {remaining > 0 && <AddBlockRow serviceTools={serviceTools} onAdd={(t) => addBlock(t, i)} open={showPicker === i} onToggle={() => setShowPicker(showPicker === i ? null : i)} />}
        </div>
      ))}
    </div>
  )
}

function cityGuideStarter(): Block[] {
  return [
    { type: 'feature_grid', columns: 4, theme: 'blue', items: [
      { icon: 'IndianRupee', title: '₹299–₹399 Token', content: 'Distance & time based booking token' },
      { icon: 'Clock', title: '20 Min Target ETA', content: 'Varies by live traffic & availability' },
      { icon: 'Phone', title: '24/7 Support', content: 'Call +91 8197459732' },
      { icon: 'Shield', title: 'Upfront Quotes', content: 'Extra work approved before repair' },
    ] },
    { type: 'box', theme: 'blue', icon: 'Info', title: 'Before You Book', content: 'Replace this line with your city summary and link directly to /{city}, /{city}/car-mechanic-near-me, and /contact.' },
    { type: 'table_of_contents', label: "Inside This City Driver's Guide" },
    { type: 'heading', level: 2, content: '1. Why Drivers in [City] Choose Doorstep Repair' },
    { type: 'paragraph', content: 'Describe local traffic, apartment basements, weather, and parking conditions honestly.' },
    { type: 'heading', level: 2, content: '2. Local Breakdown Triggers & Warning Signs' },
    { type: 'feature_grid', columns: 2, theme: 'amber', items: [
      { icon: 'CloudRain', title: 'Rain & Waterlogging', content: 'Add flooded stretches or underpasses.' },
      { icon: 'AlertTriangle', title: 'Potholes & Tyre Wear', content: 'Add major expressways or arterial roads.' },
      { icon: 'BatteryCharging', title: 'Battery & Electricals', content: 'Traffic, heat, or humidity battery drain.' },
      { icon: 'Thermometer', title: 'AC & Overheating', content: 'Crawling jams & cooling-fan stress.' },
    ] },
    { type: 'heading', level: 2, content: '3. 2027 Verified Starting Rates' },
    priceTablePreset(),
    { type: 'heading', level: 2, content: "4. Breakdown Do's & Costly Mistakes to Avoid" },
    { type: 'pros_cons', pros: ['Park safely with hazards on before calling.', 'Confirm the ₹299–₹399 token & estimated repair quote first.', 'Share a photo or short video on WhatsApp for faster diagnosis.'], cons: ['Never crank a stalled vehicle inside standing water.', 'Avoid driving on a completely flat tyre or overheating engine.', 'Do not accept unitemized lump-sum parts quotes.'] },
    { type: 'heading', level: 2, content: '5. Neighborhood Coverage Across [City]' },
    { type: 'feature_grid', columns: 2, theme: 'slate', items: [
      { icon: 'MapPin', title: 'Zone 1 — [Suburbs]', content: 'List key localities & landmarks.' },
      { icon: 'MapPin', title: 'Zone 2 — [IT Corridor]', content: 'List key localities & landmarks.' },
    ] },
    { type: 'heading', level: 2, content: '6. How Doorstep Service Works (Step-by-Step)' },
    { type: 'steps', items: [
      { title: 'Share Vehicle Model & Location Pin', description: 'Call +91 8197459732 or book online at fiixup.in/contact.' },
      { title: 'Fault-Led On-Site Diagnosis', description: 'Technician inspects voltage, tyres, leaks, or warning lights first.' },
      { title: 'Approve Quote Before Work', description: 'Repair scope, parts, and charges are confirmed before paid work.' },
      { title: 'Repair Check or Towing Recovery', description: 'Completed on-site, or safe towing arranged if workshop gear is needed.' },
    ] },
    { type: 'heading', level: 2, content: '7. Frequently Asked Questions' },
    { type: 'faq', items: [
      { question: 'What is the booking token amount?', answer: 'Bookings start with a ₹299 or ₹399 token depending on distance and time. Repair or part charges are separate and confirmed before work begins.' },
      { question: 'What is the typical arrival time?', answer: 'Our average target ETA is 20 minutes, though actual arrival depends on traffic, weather, and technician availability.' },
    ] },
    { type: 'cta', heading: 'Need a Mechanic in [City] Right Now?', subtext: 'Call +91 8197459732 · 20-min target ETA · ₹299–₹399 booking token.', buttonText: 'Call +91 8197459732', buttonHref: 'tel:+918197459732' },
  ].map((entry) => ({ ...entry, _id: uid() }))
}

function blogSeoStarter(): Block[] {
  return [
    { type: 'box', theme: 'blue', icon: 'Sparkles', title: 'Quick Answer', content: 'Write a 2–3 sentence direct answer so readers and Google AI Overviews understand the takeaway immediately.' },
    { type: 'table_of_contents', label: 'In this guide' },
    { type: 'heading', level: 2, content: 'Key Causes / Checklist' },
    { type: 'feature_grid', columns: 3, theme: 'blue', items: [
      { icon: 'Wrench', title: 'Check 1', content: 'Short practical check.' },
      { icon: 'BatteryCharging', title: 'Check 2', content: 'Short practical check.' },
      { icon: 'Clock', title: 'Check 3', content: 'Short practical check.' },
    ] },
    { type: 'heading', level: 2, content: 'Doorstep vs Garage Comparison' },
    comparisonPreset(),
    { type: 'heading', level: 2, content: 'Frequently Asked Questions' },
    { type: 'faq', items: [{ question: 'How much does it cost?', answer: 'Bike puncture ₹599, car puncture ₹699, bike jumpstart ₹699, car jumpstart ₹799, bike towing ₹799+, car towing ₹1,299+. Booking token ₹299–₹399.' }] },
    { type: 'cta', heading: 'Need Doorstep Help Today?', subtext: '20-min target ETA (varies by traffic). Book with ₹299–₹399 token.', buttonText: 'Book Now', buttonHref: '/contact#contact-form' },
  ].map((entry) => ({ ...entry, _id: uid() }))
}

function priceTablePreset(): Block {
  return {
    _id: uid(),
    type: 'table',
    caption: 'Fiixup Verified Starting Prices (2026)',
    headers: ['Service', 'Starting Price', 'Notes'],
    rows: [
      ['Bike Tyre Puncture', '₹599', 'Tubeless & tube-type doorstep'],
      ['Car Tyre Puncture', '₹699', 'Extra damage quoted upfront'],
      ['Bike Jumpstart', '₹699', '24/7 doorstep battery boost'],
      ['Car Jumpstart', '₹799', '24/7 doorstep battery boost'],
      ['Bike Towing', '₹799+', 'Depends on km distance'],
      ['Car Towing', '₹1,299+', 'Depends on km distance'],
    ],
    design: { theme: 'slate', striped: true },
  }
}

function comparisonPreset(): Block {
  return {
    _id: uid(),
    type: 'comparison',
    featureHeading: 'Factor',
    headers: ['Doorstep Mechanic', 'Traditional Garage'],
    rows: [
      { label: 'Convenience', values: ['Home, office, or roadside', 'Drop-off & pickup needed'] },
      { label: 'Best for', values: ['Puncture, battery, basic service, diagnosis', 'Heavy engine, lift, paint & body work'] },
      { label: 'Target ETA', values: ['~20 min target (varies by traffic)', 'Appointment / queue wait'] },
    ],
    design: { theme: 'blue', striped: true },
  }
}

function symptomTablePreset(): Block {
  return {
    _id: uid(),
    type: 'table',
    caption: 'Quick Symptom → Cause → Action Guide',
    headers: ['Symptom', 'Likely Cause', 'Recommended Action'],
    rows: [
      ['Dashboard dim, clicks on start', 'Weak / drained battery', 'Book doorstep jumpstart'],
      ['Flat tyre after overnight park', 'Nail puncture or valve leak', 'Do not drive on flat; book puncture repair'],
      ['Engine overheating / smoke', 'Coolant leak or fan failure', 'Stop safely and request towing'],
    ],
    design: { theme: 'amber', striped: true },
  }
}

function serviceGuideStarter(): Block[] {
  return [
    { type: 'heading', level: 3, eyebrow: 'Service overview', content: 'What this service includes' },
    { type: 'feature_grid', columns: 3, theme: 'blue', items: [{ icon: 'Wrench', title: 'Service features', content: '' }] },
    { type: 'heading', level: 3, content: 'How it works' },
    { type: 'steps', items: [{ title: 'Share the issue', description: '' }, { title: 'Inspection and service', description: '' }] },
    { type: 'box', theme: 'amber', icon: 'AlertTriangle', title: 'When to seek help', content: '' },
    { type: 'table', caption: 'Troubleshooting guide', headers: ['Symptom / reading', 'What it may mean', 'Recommended action'],
      rows: [['', '', '']], design: { theme: 'slate', striped: true } },
    { type: 'heading', level: 3, content: 'Frequently asked questions' },
    { type: 'faq', items: [] },
  ].map((entry) => ({ ...entry, _id: uid() }))
}

function AddBlockRow({ onAdd, open, onToggle, serviceTools }: {
  onAdd: (t: string) => void; open: boolean; onToggle: () => void; serviceTools: boolean;
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const options = BLOCK_TYPES.filter(({ type, label }) => (serviceTools || type !== 'booking_form' && type !== 'breadcrumb_trail')
    && (label.toLowerCase().includes(query) || type.replaceAll('_', ' ').includes(query)))
  return (
    <div className="relative">
      <div className="flex items-center gap-2 py-1">
        <button type="button" aria-expanded={open} onClick={() => { if (!open) setSearch(''); onToggle() }}
          className="flex items-center gap-1 text-xs text-[#6b7280] hover:text-blue-400 transition-colors px-2 py-1 rounded-lg hover:bg-[#2a2d3e]">
          <Plus className="w-3.5 h-3.5" /> Add Block
        </button>
        <div className="flex-1 h-px bg-[#2a2d3e]" />
      </div>
      {open && (
        <div className="absolute top-8 left-0 z-20 w-[22rem] sm:w-[27rem] max-w-full rounded-2xl border border-[#2a2d3e] bg-[#1a1d27] p-3 shadow-xl">
          <input className="admin-input mb-2" type="search" aria-label="Search block types" placeholder="Search 24 rich UI blocks…" value={search}
            onChange={(event) => setSearch(event.target.value)} />
          {!options.length && <p className="text-xs text-slate-400">No matching blocks.</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
            {options.map(({ type, icon: Icon, label, color }) => (
              <button type="button" key={type} onClick={() => onAdd(type)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#2a2d3e] text-left transition-colors">
                <Icon className={clsx('w-4 h-4 shrink-0', color)} />
                <span className="text-xs text-[#e2e8f0]">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function BlockCard({ block, index, total, minimumHeadingLevel, onUpdate, onRemove, onMove, onDuplicate, onSaveTemplate }: {
  block: Block; index: number; total: number
  minimumHeadingLevel: number
  onUpdate: (b: Block) => void; onRemove: () => void; onMove: (dir: -1|1) => void
  onDuplicate?: () => void; onSaveTemplate: () => void
}) {
  const meta = BLOCK_TYPES.find(b => b.type === block.type)
  const Icon = meta?.icon ?? FileText
  return (
    <div className="admin-card border border-[#2a2d3e] hover:border-[#3a3d4e] transition-colors">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#2a2d3e] bg-[#1a1d27] rounded-t-xl">
        <Icon className={clsx('w-4 h-4 shrink-0', meta?.color ?? 'text-gray-400')} />
        <span className="text-xs font-semibold text-[#9ca3af] uppercase tracking-wider flex-1">
          {meta?.label ?? block.type}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Move block up" onClick={() => onMove(-1)} disabled={index === 0}
            className="p-1 rounded hover:bg-[#2a2d3e] text-[#6b7280] hover:text-white disabled:opacity-30 transition-colors">
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" aria-label="Move block down" onClick={() => onMove(1)} disabled={index === total - 1}
            className="p-1 rounded hover:bg-[#2a2d3e] text-[#6b7280] hover:text-white disabled:opacity-30 transition-colors">
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button type="button" aria-label="Duplicate block" title="Duplicate block" disabled={!onDuplicate} onClick={onDuplicate}
            className="rounded p-1 text-slate-400 hover:bg-[#2a2d3e] hover:text-white disabled:opacity-30"><Copy size={14} /></button>
          <button type="button" aria-label="Save block as a template" title="Save block as a template" onClick={onSaveTemplate}
            className="rounded p-1 text-slate-400 hover:bg-[#2a2d3e] hover:text-white"><LibraryBig size={14} /></button>
          <button type="button" aria-label="Remove block" onClick={onRemove}
            className="p-1 rounded hover:bg-red-500/10 text-[#6b7280] hover:text-red-400 transition-colors ml-1">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="p-4">
        <BlockFields block={block} onUpdate={onUpdate} minimumHeadingLevel={minimumHeadingLevel} />
      </div>
    </div>
  )
}

function BlockFields({ block, onUpdate, minimumHeadingLevel }: { block: Block; onUpdate: (b: Block) => void; minimumHeadingLevel: number }) {
  const set = (k: string, v: unknown) => onUpdate({ ...block, [k]: v })
  const [showMediaPicker, setShowMediaPicker] = useState(false)

  switch (block.type) {
    case 'table_of_contents':
      return <div className="space-y-2">
        <PlainField label="Contents label" value={block.label} onChange={(value) => set('label', value)} />
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={block.mainOnly === true}
          onChange={(event) => set('mainOnly', event.target.checked)} />Show main headings only</label>
        <p className="text-xs text-slate-400">Links update automatically from the Heading blocks in this section.</p>
      </div>
    case 'button_group':
      return <ButtonGroupFields block={block} onUpdate={onUpdate} />
    case 'heading':
      return (
        <div className="space-y-3">
          <select aria-label="Heading level" value={String(editorialHeadingLevel(block.level, minimumHeadingLevel))} onChange={(e) => set('level', +e.target.value)} className="admin-input w-24 text-sm">
            {[2,3,4,5,6].filter((level) => level >= minimumHeadingLevel).map(n => <option key={n} value={n}>H{n}</option>)}
          </select>
          <PlainField label="Text above heading" value={block.eyebrow} onChange={(value) => set('eyebrow', value)} />
          <PlainField label="Heading" value={block.content} onChange={(value) => set('content', value)} />
          <PlainField label="Text below heading" value={block.supportingText} onChange={(value) => set('supportingText', value)} multiline />
          <IconPicker value={block.icon} onChange={(value) => set('icon', value)} />
        </div>
      )
    case 'paragraph':
      return <RichTextField value={String(block.content ?? '')} onChange={(html) => set('content', html)} placeholder="Paragraph…" />
    case 'list':
      return (
        <div className="space-y-3">
          <select value={String(block.style ?? 'bullet')} onChange={(e) => set('style', e.target.value)} className="admin-input w-36 text-sm">
            <option value="bullet">Bullet list</option>
            <option value="numbered">Numbered list</option>
          </select>
          <ListItemsEditor items={Array.isArray(block.items) ? block.items.map(String) : []} onChange={(it) => set('items', it)} />
        </div>
      )
    case 'table':
    case 'comparison':
      return <TableBlockEditor block={block} onUpdate={onUpdate} />
    case 'video':
      return <div className="space-y-2">
        <PlainField label="YouTube link or video ID" value={block.url} onChange={(value) => set('url', value)} />
        <PlainField label="Video title" value={block.title} onChange={(value) => set('title', value)} />
        <PlainField label="Caption" value={block.caption} onChange={(value) => set('caption', value)} />
        {block.url && !editorialYoutubeId(block.url) ? <p role="status" className="text-xs text-amber-300">Enter a valid YouTube video, Shorts or share link.</p> : null}
      </div>
    case 'box':
      return <BoxFields value={block} onChange={onUpdate} />
    case 'feature_grid':
      return <FeatureGrid block={block} onUpdate={onUpdate} />
    case 'booking_form':
      return <div className="space-y-2">
        <PlainField label="Form heading" value={block.title} onChange={(value) => set('title', value)} />
        <PlainField label="Form description" value={block.content} onChange={(value) => set('content', value)} multiline />
        <p className="text-xs text-slate-400">Uses Fiixup’s published booking cities and existing enquiry form.</p>
      </div>
    case 'breadcrumb_trail':
      return <BreadcrumbFields items={(Array.isArray(block.items) ? block.items : []).map(editorialRecord)
        .map((item) => ({ name: String(item.name ?? ''), url: String(item.url ?? '') }))} onChange={(value) => set('items', value)} />
    case 'tip':
    case 'warning':
      return (
        <div className="space-y-3">
          <input className="admin-input w-full" value={String(block.label ?? '')} onChange={(e) => set('label', e.target.value)} placeholder={block.type === 'tip' ? 'Label (e.g. Fiixup Tip)' : 'Label (e.g. Important)'} />
          <RichTextField value={String(block.content ?? '')} onChange={(html) => set('content', html)} placeholder="Content…" />
        </div>
      )
    case 'image':
      return (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input className="admin-input flex-1" value={String(block.url ?? '')} onChange={(e) => set('url', e.target.value)} placeholder="Image URL (Supabase storage or CDN)" />
            <button type="button" onClick={() => setShowMediaPicker(true)} className="admin-btn-secondary text-xs shrink-0">
              <ImageIcon className="w-3.5 h-3.5" /> Browse Library
            </button>
          </div>
          <input className="admin-input w-full" value={String(block.alt ?? '')} onChange={(e) => set('alt', e.target.value)} placeholder="Alt text (required for SEO)" />
          <input className="admin-input w-full" value={String(block.caption ?? '')} onChange={(e) => set('caption', e.target.value)} placeholder="Caption (optional)" />
          {String(block.url ?? '') && (
            <div className="rounded-lg overflow-hidden border border-[#2a2d3e] bg-[#0f1117] p-2">
              <img src={String(block.url)} alt={String(block.alt ?? '')} className="max-h-40 object-contain rounded" />
            </div>
          )}
          {showMediaPicker && (
            <MediaLibraryPickerModal
              onClose={() => setShowMediaPicker(false)}
              onSelect={(item: PickedMedia) => {
                onUpdate({
                  ...block,
                  url: item.public_url,
                  alt: block.alt ? block.alt : (item.alt_text || item.title || ''),
                  caption: block.caption ? block.caption : (item.caption || ''),
                })
                setShowMediaPicker(false)
              }}
            />
          )}
        </div>
      )
    case 'quote':
      return (
        <div className="space-y-3">
          <RichTextField value={String(block.content ?? '')} onChange={(html) => set('content', html)} placeholder="Quote text…" />
          <input className="admin-input w-full" value={String(block.author ?? '')} onChange={(e) => set('author', e.target.value)} placeholder="Author (optional)" />
        </div>
      )
    case 'code':
      return (
        <div className="space-y-3">
          <input className="admin-input w-48" value={String(block.language ?? '')} onChange={(e) => set('language', e.target.value)} placeholder="Language (e.g. javascript)" />
          <textarea className="admin-textarea w-full font-mono text-xs min-h-[120px]" value={String(block.content ?? '')} onChange={(e) => set('content', e.target.value)} placeholder="// code…" spellCheck={false} />
        </div>
      )
    case 'divider':
      return <p className="text-xs text-[#6b7280] italic">Horizontal divider — no fields to edit.</p>
    case 'cta':
      return (
        <div className="space-y-3">
          <input className="admin-input w-full" value={String(block.heading ?? '')} onChange={(e) => set('heading', e.target.value)} placeholder="CTA heading" />
          <input className="admin-input w-full" value={String(block.subtext ?? '')} onChange={(e) => set('subtext', e.target.value)} placeholder="Subtext (optional)" />
          <div className="grid grid-cols-2 gap-3">
            <input className="admin-input" value={String(block.buttonText ?? '')} onChange={(e) => set('buttonText', e.target.value)} placeholder="Button text" />
            <input className="admin-input" value={String(block.buttonHref ?? '')} onChange={(e) => set('buttonHref', e.target.value)} placeholder="/contact or tel:number" />
          </div>
        </div>
      )
    case 'faq':
      return <FaqEditor items={Array.isArray(block.items) ? block.items as any[] : []} onChange={(it) => set('items', it)} />
    case 'steps':
      return <StepsEditor items={Array.isArray(block.items) ? block.items as any[] : []} onChange={(it) => set('items', it)} />
    case 'link':
      return (
        <div className="space-y-3">
          <input className="admin-input w-full" value={String(block.text ?? '')} onChange={(e) => set('text', e.target.value)} placeholder="Link text" />
          <input className="admin-input w-full" value={String(block.href ?? '')} onChange={(e) => set('href', e.target.value)} placeholder="/page or https://…" />
          <label className="flex items-center gap-2 text-sm text-[#9ca3af] cursor-pointer">
            <input type="checkbox" checked={Boolean(block.external)} onChange={(e) => set('external', e.target.checked)} className="rounded" />
            Open in new tab
          </label>
        </div>
      )
    case 'service_card':
      return (
        <div className="space-y-3">
          <input className="admin-input w-full" value={String(block.title ?? '')} onChange={(e) => set('title', e.target.value)} placeholder="Service name" />
          <textarea className="admin-textarea w-full min-h-[70px]" value={String(block.description ?? '')} onChange={(e) => set('description', e.target.value)} placeholder="Short description" />
          <div className="grid grid-cols-2 gap-3">
            <input className="admin-input" value={String(block.price ?? '')} onChange={(e) => set('price', e.target.value)} placeholder="Starting price (₹499)" />
            <input className="admin-input" value={String(block.href ?? '')} onChange={(e) => set('href', e.target.value)} placeholder="Link URL (optional)" />
          </div>
        </div>
      )
    case 'pros_cons':
      return (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold text-green-400 mb-2">Pros</p>
            <ListItemsEditor items={Array.isArray(block.pros) ? block.pros.map(String) : []} onChange={(it) => set('pros', it)} placeholder="Add a pro…" />
          </div>
          <div>
            <p className="text-xs font-semibold text-red-400 mb-2">Cons</p>
            <ListItemsEditor items={Array.isArray(block.cons) ? block.cons.map(String) : []} onChange={(it) => set('cons', it)} placeholder="Add a con…" />
          </div>
        </div>
      )
    default:
      return <p className="text-xs text-[#6b7280] italic">Unknown block type: <code className="text-blue-400">{block.type}</code></p>
  }
}

function ListItemsEditor({ items, onChange, placeholder = 'Add item…' }: { items: string[]; onChange: (it: string[]) => void; placeholder?: string }) {
  const upd = (i: number, v: string) => { const n = [...items]; n[i] = v; onChange(n) }
  const rem = (i: number) => onChange(items.filter((_, idx) => idx !== i))
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input className="admin-input flex-1 text-sm" value={item} onChange={(e) => upd(i, e.target.value)} placeholder={placeholder} />
          <button onClick={() => rem(i)} className="p-1.5 rounded hover:bg-red-500/10 text-[#6b7280] hover:text-red-400 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))}
      <button onClick={() => onChange([...items, ''])} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add item</button>
    </div>
  )
}

function FaqEditor({ items, onChange }: { items: { question: string; answer: string }[]; onChange: (it: any[]) => void }) {
  const upd = (i: number, k: string, v: string) => { const n = items.map(x => ({...x})); n[i] = {...n[i], [k]: v}; onChange(n) }
  const rem = (i: number) => onChange(items.filter((_, idx) => idx !== i))
  return (
    <div className="space-y-4">
      {items.map((item, i) => (
        <div key={i} className="bg-[#1a1d27] rounded-xl p-4 space-y-2 border border-[#2a2d3e]">
          <div className="flex justify-between"><span className="text-xs text-[#6b7280] font-semibold">Q{i+1}</span>
            <button onClick={() => rem(i)} className="text-[#6b7280] hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button></div>
          <input className="admin-input w-full text-sm" value={item.question} onChange={(e) => upd(i, 'question', e.target.value)} placeholder="Question?" />
          <RichTextField value={item.answer} onChange={(html) => upd(i, 'answer', html)} placeholder="Answer…" compact />
        </div>
      ))}
      <button onClick={() => onChange([...items, { question: '', answer: '' }])} className="text-xs text-blue-400 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add FAQ item</button>
    </div>
  )
}

function StepsEditor({ items, onChange }: { items: { title: string; description: string }[]; onChange: (it: any[]) => void }) {
  const upd = (i: number, k: string, v: string) => { const n = items.map(x => ({...x})); n[i] = {...n[i], [k]: v}; onChange(n) }
  const rem = (i: number) => onChange(items.filter((_, idx) => idx !== i))
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="flex gap-3">
          <div className="shrink-0 w-7 h-7 bg-[#2a2d3e] rounded-full flex items-center justify-center text-xs font-bold text-[#9ca3af] mt-2">{i+1}</div>
          <div className="flex-1 space-y-2">
            <input className="admin-input w-full text-sm" value={item.title} onChange={(e) => upd(i, 'title', e.target.value)} placeholder="Step title" />
            <textarea className="admin-textarea w-full text-sm min-h-[60px]" value={item.description} onChange={(e) => upd(i, 'description', e.target.value)} placeholder="Step description" />
          </div>
          <button onClick={() => rem(i)} className="shrink-0 mt-2 text-[#6b7280] hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))}
      <button onClick={() => onChange([...items, { title: '', description: '' }])} className="text-xs text-blue-400 flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add step</button>
    </div>
  )
}

function PlainField({ label, value, onChange, multiline = false }: {
  label: string; value: unknown; onChange: (value: string) => void; multiline?: boolean;
}) {
  return <label className="block text-xs">{label}
    {multiline ? <textarea className="admin-textarea mt-1 w-full" rows={3} value={String(value ?? '')}
      onChange={(event) => onChange(event.target.value)} />
      : <input className="admin-input mt-1 w-full" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} />}
  </label>
}

function IconPicker({ value, onChange }: { value: unknown; onChange: (name: string) => void }) {
  return <label className="block text-xs">Icon
    <select className="admin-input mt-1" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
      <option value="">None</option>
      {EDITORIAL_ICONS.map((icon) => <option key={icon} value={icon}>{icon.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}
    </select>
  </label>
}

function ThemePicker({ value, onChange }: { value: unknown; onChange: (name: string) => void }) {
  return <label className="block text-xs">Box color
    <select className="admin-input mt-1" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
      <option value="">Use default</option>
      {['blue', 'green', 'amber', 'slate'].map((theme) => <option key={theme} value={theme}>{theme[0].toUpperCase() + theme.slice(1)}</option>)}
    </select>
  </label>
}

function BoxFields<T extends Record<string, unknown>>({ value, onChange }: { value: T; onChange: (input: T) => void }) {
  return <div className="space-y-2">
    <PlainField label="Title" value={value.title} onChange={(title) => onChange({ ...value, title })} />
    <PlainField label="Text" value={value.content} onChange={(content) => onChange({ ...value, content })} multiline />
    <div className="grid grid-cols-2 gap-2">
      <IconPicker value={value.icon} onChange={(icon) => onChange({ ...value, icon })} />
      <ThemePicker value={value.theme} onChange={(theme) => onChange({ ...value, theme })} />
    </div>
  </div>
}

function FeatureGrid({ block, onUpdate }: { block: Block; onUpdate: (value: Block) => void }) {
  const cards = (Array.isArray(block.items) ? block.items : []).map(editorialRecord)
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2">
      <label className="text-xs">Desktop columns
        <select className="admin-input mt-1" value={Number(block.columns) === 2 ? 2 : 3}
          onChange={(event) => onUpdate({ ...block, columns: Number(event.target.value) })}>
          <option value={2}>2</option><option value={3}>3</option>
        </select>
      </label>
      <ThemePicker value={block.theme} onChange={(theme) => onUpdate({ ...block, theme })} />
    </div>
    {cards.map((card, index) => <div key={index} className="space-y-2 rounded-md border border-slate-700 p-3">
      <BoxFields value={card} onChange={(next) => onUpdate({ ...block, items: cards.map((item, position) => position === index ? next : item) })} />
      <button type="button" className="admin-btn-secondary" onClick={() => onUpdate({ ...block, items: cards.filter((_, position) => position !== index) })}>
        <Trash2 size={14} /> Remove card
      </button>
    </div>)}
    <button type="button" className="admin-btn-secondary" disabled={cards.length >= 24}
      onClick={() => onUpdate({ ...block, items: [...cards, { title: '', content: '', icon: 'CheckCircle' }] })}>
      <Plus size={14} /> Add card
    </button>
  </div>
}
