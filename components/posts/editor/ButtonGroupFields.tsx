'use client'

import { useId } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { MAX_EDITORIAL_BUTTONS, readEditorialButtons } from '@/lib/editorial-blocks'
import { useLinkOptions } from './LinkOptionsContext'
import type { Block } from './types'

type Button = ReturnType<typeof readEditorialButtons>[number]

export function ButtonGroupFields({ block, onUpdate }: { block: Block; onUpdate: (block: Block) => void }) {
  const options = useLinkOptions()
  const destinations = useId()
  const items = readEditorialButtons(block.items)
  const setItems = (items: Button[]) => onUpdate({ ...block, items })
  const update = (index: number, patch: Partial<Button>) => setItems(items.map((item, i) => i === index ? { ...item, ...patch } : item))

  return <div className="space-y-3">
    <label className="block text-xs">Alignment
      <select className="admin-input" value={String(block.align ?? 'start')} onChange={(event) => onUpdate({ ...block, align: event.target.value })}>
        <option value="start">Start</option><option value="center">Centre</option><option value="end">End</option>
      </select>
    </label>
    <datalist id={destinations}>{options.map((option, index) => <option key={index} value={option.href}>{option.label}</option>)}</datalist>
    {items.map((item, index) => <fieldset key={index} className="grid gap-2 rounded-lg border border-slate-700 p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs">Button {index + 1}</legend>
      <label className="text-xs">Label
        <input className="admin-input" value={item.label} maxLength={90} onChange={(event) => update(index, { label: event.target.value })} />
      </label>
      <label className="text-xs">Style
        <select className="admin-input" value={item.variant} onChange={(event) => update(index, { variant: event.target.value === 'secondary' ? 'secondary' : 'primary' })}>
          <option value="primary">Filled</option><option value="secondary">Outlined</option>
        </select>
      </label>
      <label className="text-xs sm:col-span-2">Link
        <input className="admin-input" value={item.href} list={destinations} maxLength={500}
          placeholder="/services, https://… or tel:…" onChange={(event) => update(index, { href: event.target.value })} />
      </label>
      <button className="admin-btn-secondary w-fit" type="button" onClick={() => setItems(items.filter((_, i) => i !== index))}>
        <Trash2 size={14} /> Remove button
      </button>
    </fieldset>)}
    <button type="button" className="admin-btn-secondary" disabled={items.length >= MAX_EDITORIAL_BUTTONS}
      onClick={() => setItems([...items, { label: '', href: '', variant: 'secondary' }])}><Plus size={14} /> Add button</button>
  </div>
}
