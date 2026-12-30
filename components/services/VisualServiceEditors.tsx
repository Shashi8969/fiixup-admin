'use client'
// components/services/VisualServiceEditors.tsx
// Visual, zero-JSON builders for Services: Pricing Rows (with confirmed-rate guardrails),
// Features Checklist, Benefits Cards, and Car/Bike Brand Chip Picker.

import { useState } from 'react'
import { clsx } from 'clsx'
import { AlertTriangle, Check, Loader2, Plus, Save, Star, Trash2 } from 'lucide-react'

const CONFIRMED_SLUGS = new Set([
  'bike-puncture-repair-near-me',
  'car-puncture-repair-near-me',
  'bike-battery-jumpstart-near-me',
  'car-battery-jumpstart-near-me',
  'bike-towing-service-near-me',
  'car-towing-service-near-me',
])

const POPULAR_CAR_BRANDS = [
  'Maruti Suzuki', 'Hyundai', 'Tata', 'Mahindra', 'Honda', 'Toyota',
  'Kia', 'MG', 'Skoda', 'Volkswagen', 'Renault', 'Nissan', 'Ford',
]

const POPULAR_BIKE_BRANDS = [
  'Honda', 'Hero', 'Bajaj', 'TVS', 'Royal Enfield', 'Yamaha',
  'Suzuki', 'KTM', 'Ather', 'Ola Electric', 'Jawa', 'Triumph',
]

type PriceRow = { label: string; priceFrom: number; priceTo?: number; note?: string; highlight?: boolean }
type BenefitRow = { heading: string; text: string }

export function VisualPricingBuilder({
  serviceSlug,
  value,
  onSave,
}: {
  serviceSlug: string
  value: unknown
  onSave: (pricingObj: { rows: PriceRow[]; disclaimer?: string } | null) => Promise<void>
}) {
  const initialObj = (value && typeof value === 'object' && !Array.isArray(value))
    ? (value as { rows?: PriceRow[]; disclaimer?: string })
    : null
  const [rows, setRows] = useState<PriceRow[]>(Array.isArray(initialObj?.rows) ? initialObj!.rows! : [])
  const [disclaimer, setDisclaimer] = useState(initialObj?.disclaimer ?? '')
  const [saving, setSaving] = useState(false)
  const isConfirmed = CONFIRMED_SLUGS.has(serviceSlug)

  const addRow = () => setRows((p) => [...p, { label: '', priceFrom: 0, note: '', highlight: false }])
  const updateRow = (i: number, patch: Partial<PriceRow>) => setRows((p) => p.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  const removeRow = (i: number) => setRows((p) => p.filter((_, idx) => idx !== i))

  const save = async () => {
    setSaving(true)
    const cleanRows = rows.filter((r) => r.label.trim())
    await onSave(cleanRows.length > 0 ? { rows: cleanRows, disclaimer: disclaimer.trim() || undefined } : null)
    setSaving(false)
  }

  return (
    <div className="admin-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="admin-section-title">Visual Pricing Builder</h2>
          <p className="text-xs text-[#94a3b8] mt-0.5">Leave empty to show &quot;On inspection&quot; on the live site.</p>
        </div>
        <button type="button" onClick={addRow} className="admin-btn-secondary text-xs">
          <Plus className="w-3.5 h-3.5" /> Add Price Row
        </button>
      </div>

      {!isConfirmed && rows.length > 0 && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-start gap-2.5 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p>
            <strong>Fiixup Pricing Guardrail:</strong> This service is not on the confirmed fixed-rate list (puncture ₹599/₹699, jump-start ₹699/₹799, towing ₹799+/₹1,299+). Confirm rates before publishing fixed rupee prices.
          </p>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#2a2d3e] p-6 text-center text-xs text-[#6b7280]">
          No fixed pricing rows — displays &quot;On inspection&quot; with ₹299–₹399 booking token note.
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r, i) => (
            <div key={i} className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-3 grid sm:grid-cols-[1.5fr_0.6fr_0.6fr_1.3fr_auto] gap-2.5 items-center">
              <input value={r.label} onChange={(e) => updateRow(i, { label: e.target.value })} placeholder="Service item label" className="admin-input text-xs py-1.5" />
              <input type="number" value={r.priceFrom} onChange={(e) => updateRow(i, { priceFrom: Number(e.target.value) || 0 })} placeholder="From ₹" className="admin-input text-xs py-1.5" />
              <input type="number" value={r.priceTo ?? ''} onChange={(e) => updateRow(i, { priceTo: e.target.value ? Number(e.target.value) : undefined })} placeholder="To ₹ (opt)" className="admin-input text-xs py-1.5" />
              <input value={r.note ?? ''} onChange={(e) => updateRow(i, { note: e.target.value })} placeholder="Note (e.g. varies by km)" className="admin-input text-xs py-1.5" />
              <div className="flex items-center gap-1.5">
                <button type="button" title="Highlight" onClick={() => updateRow(i, { highlight: !r.highlight })} className={clsx('p-1.5 rounded-lg border', r.highlight ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'border-[#2a2d3e] text-[#6b7280]')}>
                  <Star className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => removeRow(i)} className="p-1.5 rounded-lg text-[#6b7280] hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="admin-label">Pricing Disclaimer</label>
        <input value={disclaimer} onChange={(e) => setDisclaimer(e.target.value)} placeholder="e.g. Final quote depends on inspection and parts before paid work starts." className="admin-input text-xs" />
      </div>

      <button type="button" onClick={save} disabled={saving} className="admin-btn-primary text-xs">
        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
        Save Pricing
      </button>
    </div>
  )
}

export function VisualFeaturesBuilder({
  features,
  benefits,
  onSaveFeatures,
  onSaveBenefits,
}: {
  features: unknown
  benefits: unknown
  onSaveFeatures: (list: string[]) => Promise<void>
  onSaveBenefits: (list: BenefitRow[]) => Promise<void>
}) {
  const [featList, setFeatList] = useState<string[]>(Array.isArray(features) ? features.map(String) : [])
  const [newFeat, setNewFeat] = useState('')
  const [benList, setBenList] = useState<BenefitRow[]>(
    Array.isArray(benefits)
      ? (benefits as Array<Record<string, unknown>>).map((b) => ({
          heading: String(b.heading ?? b.title ?? ''),
          text: String(b.text ?? b.description ?? ''),
        }))
      : [],
  )
  const [savingF, setSavingF] = useState(false)
  const [savingB, setSavingB] = useState(false)

  return (
    <div className="space-y-5">
      <div className="admin-card p-6 space-y-4">
        <h2 className="admin-section-title">Features Checklist ({featList.length})</h2>
        <div className="flex gap-2">
          <input
            value={newFeat}
            onChange={(e) => setNewFeat(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newFeat.trim()) {
                setFeatList((p) => [...p, newFeat.trim()])
                setNewFeat('')
              }
            }}
            placeholder="Add a feature (press Enter)…"
            className="admin-input text-xs"
          />
          <button type="button" onClick={() => { if (newFeat.trim()) { setFeatList((p) => [...p, newFeat.trim()]); setNewFeat('') } }} className="admin-btn-secondary text-xs shrink-0">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
        <div className="space-y-1.5">
          {featList.map((item, i) => (
            <div key={i} className="flex items-center gap-2 bg-[#0f1117] border border-[#2a2d3e] rounded-lg px-3 py-2">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <input value={item} onChange={(e) => setFeatList((p) => p.map((x, idx) => (idx === i ? e.target.value : x)))} className="flex-1 bg-transparent text-xs text-white outline-none" />
              <button type="button" onClick={() => setFeatList((p) => p.filter((_, idx) => idx !== i))} className="text-[#6b7280] hover:text-red-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <button type="button" disabled={savingF} onClick={async () => { setSavingF(true); await onSaveFeatures(featList.filter((x) => x.trim())); setSavingF(false) }} className="admin-btn-primary text-xs">
          {savingF ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Features
        </button>
      </div>

      <div className="admin-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="admin-section-title">Benefits Cards ({benList.length})</h2>
          <button type="button" onClick={() => setBenList((p) => [...p, { heading: '', text: '' }])} className="admin-btn-secondary text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Benefit
          </button>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          {benList.map((b, i) => (
            <div key={i} className="rounded-xl bg-[#0f1117] border border-[#2a2d3e] p-3.5 space-y-2">
              <div className="flex items-center gap-2">
                <input value={b.heading} onChange={(e) => setBenList((p) => p.map((x, idx) => (idx === i ? { ...x, heading: e.target.value } : x)))} placeholder="Benefit heading" className="admin-input text-xs py-1.5" />
                <button type="button" onClick={() => setBenList((p) => p.filter((_, idx) => idx !== i))} className="text-[#6b7280] hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea rows={2} value={b.text} onChange={(e) => setBenList((p) => p.map((x, idx) => (idx === i ? { ...x, text: e.target.value } : x)))} placeholder="Short explanation…" className="admin-textarea text-xs" />
            </div>
          ))}
        </div>
        <button type="button" disabled={savingB} onClick={async () => { setSavingB(true); await onSaveBenefits(benList.filter((x) => x.heading.trim())); setSavingB(false) }} className="admin-btn-primary text-xs">
          {savingB ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Benefits
        </button>
      </div>
    </div>
  )
}

export function VisualBrandsPicker({
  carBrands,
  bikeBrands,
  onSaveCar,
  onSaveBike,
}: {
  carBrands: unknown
  bikeBrands: unknown
  onSaveCar: (list: string[]) => Promise<void>
  onSaveBike: (list: string[]) => Promise<void>
}) {
  const [cars, setCars] = useState<string[]>(Array.isArray(carBrands) ? carBrands.map(String) : [])
  const [bikes, setBikes] = useState<string[]>(Array.isArray(bikeBrands) ? bikeBrands.map(String) : [])
  const [saving, setSaving] = useState<'car' | 'bike' | null>(null)

  const toggle = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, brand: string) => {
    setList((prev) => (prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]))
  }

  return (
    <div className="space-y-5">
      <div className="admin-card p-6 space-y-4">
        <h2 className="admin-section-title">Car Brands ({cars.length} selected)</h2>
        <div className="flex flex-wrap gap-2">
          {Array.from(new Set([...POPULAR_CAR_BRANDS, ...cars])).map((brand) => {
            const active = cars.includes(brand)
            return (
              <button key={brand} type="button" onClick={() => toggle(cars, setCars, brand)}
                className={clsx('px-3 py-1.5 rounded-full text-xs font-semibold border transition-all',
                  active ? 'bg-blue-600/20 border-blue-500 text-blue-300' : 'bg-[#0f1117] border-[#2a2d3e] text-[#94a3b8] hover:text-white')}>
                {active && '✓ '}{brand}
              </button>
            )
          })}
        </div>
        <button type="button" disabled={saving === 'car'} onClick={async () => { setSaving('car'); await onSaveCar(cars); setSaving(null) }} className="admin-btn-primary text-xs">
          {saving === 'car' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Car Brands
        </button>
      </div>

      <div className="admin-card p-6 space-y-4">
        <h2 className="admin-section-title">Bike Brands ({bikes.length} selected)</h2>
        <div className="flex flex-wrap gap-2">
          {Array.from(new Set([...POPULAR_BIKE_BRANDS, ...bikes])).map((brand) => {
            const active = bikes.includes(brand)
            return (
              <button key={brand} type="button" onClick={() => toggle(bikes, setBikes, brand)}
                className={clsx('px-3 py-1.5 rounded-full text-xs font-semibold border transition-all',
                  active ? 'bg-red-600/20 border-red-500 text-red-300' : 'bg-[#0f1117] border-[#2a2d3e] text-[#94a3b8] hover:text-white')}>
                {active && '✓ '}{brand}
              </button>
            )
          })}
        </div>
        <button type="button" disabled={saving === 'bike'} onClick={async () => { setSaving('bike'); await onSaveBike(bikes); setSaving(null) }} className="admin-btn-primary text-xs">
          {saving === 'bike' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Bike Brands
        </button>
      </div>
    </div>
  )
}
