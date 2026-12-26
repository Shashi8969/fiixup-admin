'use client'

import { useEffect, useState } from 'react'
import { LibraryBig, Plus, Save, X } from 'lucide-react'
import type { Block } from './types'
import { listEditorialTemplates, saveComposerTemplate } from '@/lib/page-composition-actions'
import { EMPTY_COMPOSITION } from '@/lib/page-composition'
import { MAX_EDITORIAL_SECTION_BLOCKS } from '@/lib/editorial-blocks'
import { stripIds, toBlocks } from '@/utils/posts/blockUtils'

type Entry = { key: string; name: string; blocks: Record<string, unknown>[] }

export function EditorialLibrary({ selection, serviceTools, available, onInsert, onClose }: {
  selection: Block[]
  serviceTools: boolean
  available: number
  onInsert: (blocks: Block[]) => void
  onClose: () => void
}) {
  const [templates, setTemplates] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    listEditorialTemplates().then((result) => {
      if (cancelled) return
      if (result.success) setTemplates(result.templates)
      else setError(result.error)
    }).catch(() => { if (!cancelled) setError('The block library could not be loaded.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const visible = templates.filter((template) =>
    template.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (serviceTools || template.blocks.every(({ type }) => type !== 'booking_form' && type !== 'breadcrumb_trail')))

  async function save() {
    if (!name.trim() || !selection.length || selection.length > MAX_EDITORIAL_SECTION_BLOCKS) return
    setSaving(true)
    setError('')
    try {
      const result = await saveComposerTemplate(name, {
        ...EMPTY_COMPOSITION, blocks: [{ id: 'editorial', kind: 'editorial', editorialBlocks: stripIds(selection) }],
      })
      if (!result.success) { setError(result.error); return }
      const { key, name: label, layout } = result.template
      setTemplates((current) => [{ key, name: label || name.trim(), blocks: layout.blocks[0].editorialBlocks ?? [] }, ...current])
      setName('')
      setSearch('')
    } catch { setError('The block template could not be saved.') }
    finally { setSaving(false) }
  }

  return <section className="admin-card space-y-3 p-3" aria-label="Block library">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><LibraryBig size={16} /> Block library</h3>
      <button type="button" className="admin-btn-secondary" aria-label="Close block library" onClick={onClose}><X size={15} /></button>
    </div>
    {selection.length > 0 && <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-40 flex-1 text-xs">
        Name for {selection.length} {selection.length === 1 ? 'block' : 'blocks'}
        <input className="admin-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
      </label>
      <button type="button" className="admin-btn-secondary"
        disabled={loading || saving || !name.trim() || selection.length > MAX_EDITORIAL_SECTION_BLOCKS} onClick={save}>
        <Save size={14} /> Save to library
      </button>
      {selection.length > MAX_EDITORIAL_SECTION_BLOCKS && <p className="w-full text-xs text-slate-400">Save a smaller set of blocks.</p>}
    </div>}
    <label className="block text-xs">Find a saved template
      <input className="admin-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
    </label>
    {loading ? <p role="status" className="text-xs text-slate-400">Loading templates…</p> : visible.length ? (
      <ul className="max-h-52 space-y-1 overflow-y-auto">
        {visible.map(({ key, name: label, blocks }) => <li key={key} className="flex items-center justify-between gap-2 rounded-md border border-slate-700 px-2 py-1">
          <span className="min-w-0 break-words text-sm">{label} <small className="text-slate-400">({blocks.length})</small></span>
          <button type="button" className="admin-btn-secondary shrink-0" disabled={blocks.length > available} onClick={() => onInsert(toBlocks(blocks))}>
            <Plus size={14} /> Insert
          </button>
        </li>)}
      </ul>
    ) : <p className="text-xs text-slate-400">No matching templates for this editor.</p>}
    {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
  </section>
}
