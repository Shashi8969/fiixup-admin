'use client'

import { useId } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useLinkOptions } from './LinkOptionsContext'

type Crumb = { name: string; url: string }

export function BreadcrumbFields({ items, onChange }: { items: Crumb[]; onChange: (items: Crumb[]) => void }) {
  const options = useLinkOptions()
  const id = useId()
  const sites = [...new Map(options.filter(({ href }) => /^\/(?!\/)[^?#\s\\]*$/.test(href))
    .map((item) => [item.href, item])).values()]
  const change = (index: number, patch: Partial<Crumb>) =>
    onChange(items.map((item, position) => position === index ? { ...item, ...patch } : item))
  function move(index: number, next: number) {
    const order = [...items]
    const [item] = order.splice(index, 1)
    order.splice(next, 0, item)
    onChange(order)
  }

  return <div className="space-y-2">
    <datalist id={id}>
      <option value="/">Home</option>
      {sites.filter(({ href }) => href !== '/').map(({ href, label }) => <option key={href} value={href}>{label}</option>)}
    </datalist>
    {items.map((item, index) => <div key={index} className="grid gap-1 rounded-lg border border-slate-700 p-2 text-xs sm:grid-cols-2">
      <label>Label <input className="admin-input" value={item.name} maxLength={120}
        onChange={(event) => change(index, { name: event.target.value })} /></label>
      <label>Choose a page or type a path
        <input className="admin-input" value={item.url} maxLength={500} list={id} placeholder="/services"
          onChange={(event) => {
            const url = event.target.value
            const label = url === '/' ? 'Home' : sites.find(({ href }) => href === url)?.label
            change(index, { url, name: item.name || label || '' })
          }} />
      </label>
      <div className="flex gap-1">
        <button type="button" disabled={index === 0} aria-label={`Move breadcrumb ${index + 1} up`} className="admin-btn-secondary px-2"
          onClick={() => move(index, index - 1)}><ArrowUp size={14} /></button>
        <button type="button" disabled={index === items.length - 1} aria-label={`Move breadcrumb ${index + 1} down`} className="admin-btn-secondary px-2"
          onClick={() => move(index, index + 1)}><ArrowDown size={14} /></button>
        <button type="button" aria-label={`Remove breadcrumb ${index + 1}`} className="admin-btn-secondary px-2"
          onClick={() => onChange(items.filter((_, position) => position !== index))}><Trash2 size={14} /></button>
      </div>
    </div>)}
    <button type="button" className="admin-btn-secondary" disabled={items.length >= 12}
      onClick={() => onChange([...items, { name: '', url: '' }])}><Plus size={14} /> Add breadcrumb</button>
    <p className="text-xs text-slate-400">The last item is the current page. Its path is optional.</p>
  </div>
}
