'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Block } from './types'
import {
  MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, TABLE_PRESETS, editorialContrast, editorialRecord, readTableDesign, readTableMatrix, writeTableMatrix,
} from '@/lib/editorial-blocks'

type Props = { block: Block; onUpdate: (block: Block) => void }

export function TableBlockEditor({ block, onUpdate }: Props) {
  const comparison = block.type === 'comparison'
  const minColumns = comparison ? 2 : 1
  const { headers, rows } = readTableMatrix(block, minColumns)
  const rawDesign = editorialRecord(block.design)
  const design = readTableDesign(rawDesign)
  const [paste, setPaste] = useState('')
  const [error, setError] = useState('')
  const change = (nextHeaders: string[], nextRows: string[][]) =>
    onUpdate({ ...block, ...writeTableMatrix(block.type, nextHeaders, nextRows) })
  const designChange = (patch: Record<string, unknown>) => onUpdate({ ...block, design: { ...rawDesign, ...patch } })

  function importGrid() {
    const [header, ...body] = paste.replace(/(?:\r?\n)+$/, '').split(/\r?\n/).map((line) => line.split('\t'))
    const width = Math.max(header.length, ...body.map((row) => row.length))
    if (!paste.includes('\t') || width < minColumns || width > MAX_TABLE_COLUMNS || body.length > MAX_TABLE_ROWS) {
      setError(`Paste tab-separated cells with up to ${MAX_TABLE_COLUMNS} columns and ${MAX_TABLE_ROWS} rows.`)
      return
    }
    const pad = (row: string[]) => Array.from({ length: width }, (_, index) => row[index] ?? '')
    change(pad(header), body.map(pad))
    setPaste('')
    setError('')
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <button type="button" className="admin-btn-secondary" disabled={headers.length >= MAX_TABLE_COLUMNS}
        onClick={() => change([...headers, `${comparison ? 'Option' : 'Column'} ${comparison ? headers.length : headers.length + 1}`],
          rows.map((row) => [...row, '']))}><Plus size={14} /> Add column</button>
      <button type="button" className="admin-btn-secondary" disabled={rows.length >= MAX_TABLE_ROWS}
        onClick={() => change(headers, [...rows, headers.map(() => '')])}><Plus size={14} /> Add row</button>
      <label className="min-w-40 flex-1 text-xs">Table caption
        <input className="admin-input" value={String(block.caption ?? '')}
          onChange={(event) => onUpdate({ ...block, caption: event.target.value })} />
      </label>
    </div>
    <div className="overflow-x-auto">
      <table aria-label={comparison ? 'Comparison cells' : 'Table cells'} className="min-w-full text-xs">
        <thead><tr style={design.headerColor ? { backgroundColor: design.headerColor, color: editorialContrast(design.headerColor) } : undefined}>
          {headers.map((header, col) => <th key={col} scope="col" className="min-w-40 p-1">
            <div className="flex gap-1">
              <input aria-label={`Column ${col + 1} heading`} className="admin-input min-w-0" value={header}
                onChange={(event) => change(headers.map((cell, index) => index === col ? event.target.value : cell), rows)} />
              {headers.length > minColumns && (!comparison || col > 0) && <button type="button" className="admin-btn-secondary px-1"
                aria-label={`Remove column ${col + 1}`} onClick={() => change(headers.filter((_, index) => index !== col),
                  rows.map((row) => row.filter((_, index) => index !== col)))}><Trash2 size={13} /></button>}
            </div>
          </th>)}
          <th scope="col"><span className="sr-only">Row actions</span></th>
        </tr></thead>
        <tbody>{rows.map((row, position) => <tr key={position}
          style={{ backgroundColor: position % 2 && design.striped ? design.alternateColor || design.rowColor : design.rowColor }}>
          {row.map((cell, col) => <td key={col} className="p-1">
            <input aria-label={`Row ${position + 1}, column ${col + 1}`} className="admin-input" value={cell}
              onChange={(event) => change(headers, rows.map((other, ri) => ri === position
                ? other.map((current, ci) => ci === col ? event.target.value : current) : other))} />
          </td>)}
          <td className="p-1"><button type="button" className="admin-btn-secondary px-1" aria-label={`Remove row ${position + 1}`}
            onClick={() => change(headers, rows.filter((_, index) => index !== position))}><Trash2 size={13} /></button></td>
        </tr>)}</tbody>
      </table>
    </div>
    <details className="rounded-md border border-slate-700 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Table colors and layout</summary>
      <div className="mt-3 flex flex-wrap items-end gap-3 text-xs">
        <label>Header preset
          <select className="admin-input" value={design.theme ?? ''}
            onChange={(event) => designChange({ theme: event.target.value || undefined, headerColor: undefined })}>
            <option value="">Default</option>
            {Object.keys(TABLE_PRESETS).map((theme) => <option key={theme} value={theme}>{theme[0].toUpperCase() + theme.slice(1)}</option>)}
          </select>
        </label>
        {Object.entries({ headerColor: 'Header', rowColor: 'Rows', alternateColor: 'Alternate rows', borderColor: 'Borders' })
          .map(([key, label]) => <div key={key} className="flex items-end gap-1">
            <label>{label}
              <input type="color" className="block h-8 w-12"
                value={design[key as 'headerColor' | 'rowColor' | 'alternateColor' | 'borderColor'] || (key === 'headerColor' ? '#0f172a' : '#ffffff')}
                onChange={(event) => designChange({ [key]: event.target.value })} />
            </label>
            <button type="button" className="admin-btn-secondary px-1" aria-label={`Reset ${label.toLowerCase()} color`}
              disabled={!rawDesign[key]} onClick={() => designChange({ [key]: undefined })}>Reset</button>
          </div>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        <label className="flex items-center gap-1"><input type="checkbox" checked={design.striped}
          onChange={(event) => designChange({ striped: event.target.checked })} /> Alternate row colors</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={design.compact}
          onChange={(event) => designChange({ compact: event.target.checked })} /> Compact cells</label>
        {!comparison && <label className="flex items-center gap-1"><input type="checkbox" checked={design.rowHeaders}
          onChange={(event) => designChange({ rowHeaders: event.target.checked })} /> First column labels each row</label>}
      </div>
    </details>
    <details className="rounded-md border border-slate-700 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Paste from a spreadsheet</summary>
      <label className="mt-2 block text-xs">Cells with the headings on the first row
        <textarea className="admin-input" rows={4} value={paste} onChange={(event) => setPaste(event.target.value)} />
      </label>
      <button type="button" disabled={!paste.trim()} className="admin-btn-secondary mt-2" onClick={importGrid}>Replace table cells</button>
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    </details>
  </div>
}
