'use client'

import { useEffect, useState } from 'react'
import { EditInput } from '@/components/brand-pages/BrandPageBuilder'
import { listLocationTemplates, saveLocationTemplate } from '@/lib/locationServiceBuilderActions'
import { rawLocationLayout, type LocationLayout, type LocationTemplate } from '@/lib/locationServiceBuilder'

export function LocationTemplateLibrary({ layout, onApply }: { layout: LocationLayout; onApply: (layout: LocationLayout) => void }) {
  const [templates, setTemplates] = useState<LocationTemplate[]>([])
  const [name, setName] = useState('')
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null)

  useEffect(() => {
    let active = true
    listLocationTemplates().then((result) => {
      if (!active) return
      if ('templates' in result) setTemplates(result.templates)
      else setStatus({ text: result.error, error: true })
    }).catch(() => {
      if (active) setStatus({ text: 'The templates could not be loaded.', error: true })
    }).finally(() => {
      if (active) setBusy(false)
    })
    return () => { active = false }
  }, [])

  async function save() {
    setBusy(true)
    setStatus(null)
    try {
      const result = await saveLocationTemplate(name, rawLocationLayout(layout))
      if ('template' in result) {
        setTemplates((current) => [result.template, ...current])
        setSelected(result.template.key)
        setName('')
        setStatus({ text: 'Template saved. It is available on other location pages.' })
      } else setStatus({ text: result.error, error: true })
    } catch {
      setStatus({ text: 'The template could not be saved.', error: true })
    } finally {
      setBusy(false)
    }
  }

  const template = templates.find(({ key }) => key === selected)
  return <div className="space-y-2 border-t border-slate-700 pt-3">
    <h3 className="text-sm font-semibold">Saved templates</h3>
    <div className="flex flex-wrap gap-2">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Saved template</span>
        <select value={selected} onChange={(event) => setSelected(event.target.value)} disabled={busy} className="admin-input">
          <option value="">{busy ? 'Loading templates…' : 'Choose a template'}</option>
          {templates.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <button type="button" disabled={!template || busy} className="admin-btn-secondary disabled:opacity-40"
        onClick={() => {
          if (!template) return
          onApply(template.layout)
          setStatus({ text: 'Template applied to this draft. Preview it before publishing.' })
        }}>Apply to draft</button>
    </div>
    <p className="text-xs text-slate-400">Applying a template replaces the layout and custom widgets. It keeps this page’s location details and search metadata.</p>
    <EditInput label="New template name" value={name} maxLength={90} onChange={setName} />
    <button type="button" disabled={busy || !name.trim()} className="admin-btn-secondary disabled:opacity-40" onClick={save}>Save current layout as template</button>
    {status && <p role={status.error ? 'alert' : 'status'} className={status.error ? 'text-xs text-red-300' : 'text-xs text-green-300'}>{status.text}</p>}
  </div>
}
