'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { publicSiteUrl } from '@/lib/public-site'
import { BlockEditor } from '@/components/posts/editor/BlockEditor'
import { LinkOptionsProvider } from '@/components/posts/editor/LinkOptionsContext'
import { editableBlocks } from '@/utils/posts/blockUtils'
import { MAX_EDITORIAL_SECTION_BLOCKS } from '@/lib/editorial-blocks'
import { publishComposerPage, readComposerPage, saveComposerTemplate } from '@/lib/page-composition-actions'
import {
  BUILDER_DEVICES, BUILDER_SPACING, BUILDER_WIDTHS, EMPTY_COMPOSITION, MAX_PAGE_BLOCKS, MAX_SECTION_SOURCES, PORTABLE_BLOCKS,
  compositionPath, isCustomPage, isPageBlockVisible, pageRecord, readPageComposition, resolvePageBlocks,
  type NativeSection, type PageBlock, type PageComposition, type PortableBlock,
} from '@/lib/page-composition'

type LoadedPage = Extract<Awaited<ReturnType<typeof readComposerPage>>, { success: true }>
const widths = { Desktop: 1280, Tablet: 820, Phone: 390 }

function sectionsFrom(value: unknown): NativeSection[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    const item = pageRecord(entry)
    return typeof item.id === 'string' && typeof item.label === 'string'
      ? [{ id: item.id, label: item.label, fixed: item.fixed === true, reusable: item.reusable !== false }]
      : []
  })
}

export function PageBuilder({ paths }: { paths: string[] }) {
  const [value, setValue] = useState('/')
  const [opened, setOpened] = useState<{ path: string; data: LoadedPage; revision: number }>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const path = compositionPath(value)
    if (!path) { setStatus('Enter a page path such as /about or /pages/new-page.'); return }
    setBusy(true)
    setStatus('')
    try {
      const data = await readComposerPage(path)
      if (!data.success) { setStatus(data.error); return }
      setOpened((old) => ({ path, data, revision: (old?.revision ?? 0) + 1 }))
    } catch { setStatus('The page editor could not be opened.') }
    finally { setBusy(false) }
  }

  return <>
    <form className="admin-card flex flex-wrap items-end gap-3 p-4" onSubmit={open}>
      <label className="min-w-48 flex-1 text-sm">
        <span className="mb-1 block">Page path</span>
        <input list="composer-paths" className="admin-input" value={value} onChange={(event) => setValue(event.target.value)} required />
      </label>
      <datalist id="composer-paths">{paths.map((path) => <option key={path} value={path} />)}</datalist>
      <button className="admin-btn-primary" type="submit" disabled={busy}>{busy ? 'Opening…' : 'Open page'}</button>
      <p className="w-full text-xs text-slate-400">Use /pages/your-page-name to start a new page.</p>
    </form>
    {status && <p role="alert" className="text-sm text-red-300">{status}</p>}
    {opened && <PageEditor key={opened.path + opened.revision} path={opened.path} initial={opened.data} paths={paths} />}
  </>
}

function PageEditor({ path, initial, paths }: { path: string; initial: LoadedPage; paths: string[] }) {
  const [layout, setLayout] = useState(initial.layout)
  const [saved, setSaved] = useState(initial.layout)
  const [version, setVersion] = useState(initial.version)
  const [sections, setSections] = useState<NativeSection[]>([])
  const [sources, setSources] = useState<Record<string, NativeSection[]>>({})
  const [sourceInput, setSourceInput] = useState('')
  const [sourcePath, setSourcePath] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [selected, setSelected] = useState('')
  const [kind, setKind] = useState<PortableBlock>('text')
  const [device, setDevice] = useState<keyof typeof widths>('Desktop')
  const [connectedUrl, setConnectedUrl] = useState('')
  const [templates, setTemplates] = useState(initial.templates)
  const [templateKey, setTemplateKey] = useState('')
  const [templateName, setTemplateName] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const [draftReady, setDraftReady] = useState(false)
  const custom = isCustomPage(path)
  const previewBase = process.env.NODE_ENV === 'development' && !process.env.NEXT_PUBLIC_FIIXUP_SITE_URL
    ? 'http://localhost:3000' : publicSiteUrl()
  const preview = new URL('/admin-preview/builder', previewBase)
  preview.searchParams.set('path', path)
  const references = [...new Set(layout.blocks.flatMap((block) => block.sourcePath ? [block.sourcePath] : []))]
  const browse = [...new Set([...references, ...(sourcePath ? [sourcePath] : [])])]
  if (browse.length) preview.searchParams.set('sources', browse.join(','))
  const url = preview.href
  const origin = preview.origin
  const connected = connectedUrl === url
  const rows = resolvePageBlocks(sections, layout)
  const dirty = JSON.stringify(layout) !== JSON.stringify(saved)
  const native = new Map(sections.map((section) => [section.id, section]))
  const item = rows.find((row) => row.id === selected) ?? rows[0]
  const fixed = item?.kind === 'native' && native.get(item.id)?.fixed
  const label = (row: PageBlock) => row.kind === 'native' ? native.get(row.id)?.label ?? row.id
    : row.kind === 'reference' ? sources[row.sourcePath ?? '']?.find(({ id }) => id === row.sourceId)?.label ?? row.sourceId
    : PORTABLE_BLOCKS[row.kind]

  useEffect(() => {
    try {
      const data = pageRecord(JSON.parse(sessionStorage.getItem('fiixup-page-draft:' + path) ?? 'null'))
      if (data.version === initial.version && data.layout) setLayout(readPageComposition(data.layout))
    } catch { /* Editing still works without browser storage. */ }
    setDraftReady(true)
  }, [initial.version, path])

  useEffect(() => {
    if (!draftReady) return
    const key = 'fiixup-page-draft:' + path
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify({ version, layout }))
      else sessionStorage.removeItem(key)
    } catch { /* Editing still works without browser storage. */ }
  }, [dirty, draftReady, layout, path, version])

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return
      const message = pageRecord(event.data)
      if (message.type !== 'fiixup-builder-ready' || message.path !== path) return
      setSections(sectionsFrom(message.sections))
      setSources(Object.fromEntries(Object.entries(pageRecord(message.sources)).map(([key, value]) => [key, sectionsFrom(value)])))
      setConnectedUrl(url)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [origin, path, url])

  useEffect(() => {
    if (connected) frame.current?.contentWindow?.postMessage({ type: 'fiixup-builder-edit', path, layout }, origin)
  }, [connected, layout, origin, path])

  const setRows = (blocks: PageBlock[]) => setLayout((current) => ({ ...current, blocks }))
  const edit = (changes: Partial<PageBlock>) => setRows(rows.map((row) => row.id === item?.id ? { ...row, ...changes } : row))

  function add(block: Omit<PageBlock, 'id'>, after?: string) {
    if (rows.length >= MAX_PAGE_BLOCKS) return
    if (block.sourcePath && !references.includes(block.sourcePath) && references.length >= MAX_SECTION_SOURCES) {
      setStatus('This page has reached the number of source pages it can reuse.')
      return
    }
    const id = 'block-' + crypto.randomUUID()
    const next = [...rows]
    const index = after ? rows.findIndex(({ id }) => id === after) : -1
    next.splice(index < 0 ? rows.length : index + 1, 0, { ...block, id })
    setRows(next)
    setSelected(id)
    setStatus('')
  }

  function move(id: string, step: number) {
    const index = rows.findIndex((row) => row.id === id)
    const other = rows[index + step]
    if (!other || native.get(id)?.fixed || native.get(other.id)?.fixed) return
    const next = [...rows]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    setRows(next)
  }

  async function publish() {
    setBusy(true)
    setStatus('')
    try {
      const payload = readPageComposition(layout)
      const result = await publishComposerPage(path, payload, version)
      if (!result.success) { setStatus(result.error); return }
      setVersion(result.version)
      setLayout((current) => current === layout ? payload : current)
      setSaved(payload)
      setStatus(result.refreshed ? 'Page published.' : 'Page saved. The public cache will refresh on its next update.')
    } catch { setStatus('The page could not be published. Reopen it to check the saved version.') }
    finally { setBusy(false) }
  }

  function templateBlocks(selection: PageBlock[]) {
    return selection.flatMap((row): PageBlock[] => {
      if (!isPageBlockVisible(row)) return []
      if (row.kind !== 'native') return [row]
      const section = native.get(row.id)
      if (!section || section.fixed || section.reusable === false) return []
      return [{ ...row, kind: 'reference', sourcePath: path, sourceId: row.id }]
    })
  }

  async function saveTemplate(mode: 'page' | 'section' | 'update') {
    const previous = mode === 'update' ? templates.find(({ key }) => key === templateKey) : undefined
    if (mode === 'update' && !previous) return
    const blocks = templateBlocks(mode === 'section' && item ? [item] : rows)
    setBusy(true)
    try {
      const reference = previous ? { key: previous.key, version: previous.version } : undefined
      const result = await saveComposerTemplate(templateName || previous?.name || '', { ...EMPTY_COMPOSITION, blocks }, reference)
      if (!result.success) { setStatus(result.error); return }
      setTemplates((current) => [result.template, ...current.filter(({ key }) => key !== result.template.key)])
      setTemplateKey(result.template.key)
      setTemplateName('')
      setStatus('Template saved to the library.')
    } catch { setStatus('The template could not be saved.') }
    finally { setBusy(false) }
  }

  function insertTemplate() {
    const template = templates.find(({ key }) => key === templateKey)
    if (!template) return
    const added = template.layout.blocks.filter((block) => block.kind !== 'native' && block.sourcePath !== path)
      .map((block) => ({ ...block, id: 'block-' + crypto.randomUUID() }))
    const combined = readPageComposition({ ...layout, blocks: [...rows, ...added] })
    if (combined.blocks.length === rows.length) { setStatus('This template has no additional sections that fit this page.'); return }
    setLayout(combined)
    setStatus('Template sections added to the preview.')
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="admin-section-title">{path}</h2><p className="text-xs text-slate-400">{dirty ? 'Unpublished changes' : custom && !version ? 'New page draft' : 'Published layout'}</p></div>
      <div className="flex gap-2">
        {(!custom || version) && <a href={publicSiteUrl(path)} target="_blank" rel="noreferrer" className="admin-btn-secondary"><ExternalLink size={15} /> View public page</a>}
        <button type="button" className="admin-btn-primary" disabled={!connected || !dirty || busy} onClick={publish}>Publish page</button>
      </div>
    </div>
    {status && <p role="status" className="text-sm text-slate-200">{status}</p>}
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(320px,410px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        {custom && <section className="admin-card space-y-3 p-3">
          <h3 className="admin-section-title">New page details</h3>
          <Field label="Page title" value={layout.title} onChange={(title) => setLayout({ ...layout, title })} />
          <Field label="Page description" value={layout.description} multiline onChange={(description) => setLayout({ ...layout, description })} />
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={layout.index}
            onChange={(event) => setLayout({ ...layout, index: event.target.checked })} /> Include in search and the sitemap</label>
        </section>}
        <section className="admin-card space-y-3 p-3">
          <h3 className="admin-section-title">Page sections</h3>
          <ol className="max-h-72 space-y-1 overflow-y-auto">
            {rows.map((row, index) => <li key={row.id} className="flex items-center gap-1 rounded-md border border-slate-700 p-1">
              <button type="button" className="min-w-0 flex-1 truncate px-2 py-1 text-left text-sm" aria-pressed={item?.id === row.id}
                onClick={() => setSelected(row.id)}>{label(row)}{!isPageBlockVisible(row) ? ' · Hidden' : row.hiddenDevices?.length ? ' · Device rules' : ''}</button>
              {(!native.get(row.id)?.fixed || row.kind !== 'native') && <>
                <button type="button" aria-label="Move up" disabled={index === 0 || rows[index - 1].kind === 'native' && native.get(rows[index - 1].id)?.fixed}
                  className="p-2 disabled:opacity-30" onClick={() => move(row.id, -1)}><ArrowUp size={15} /></button>
                <button type="button" aria-label="Move down" disabled={index === rows.length - 1}
                  className="p-2 disabled:opacity-30" onClick={() => move(row.id, 1)}><ArrowDown size={15} /></button>
              </>}
            </li>)}
          </ol>
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">Reusable component
              <select className="admin-input" value={kind} onChange={(event) => setKind(event.target.value as PortableBlock)}>
                {Object.entries(PORTABLE_BLOCKS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="admin-btn-secondary" disabled={rows.length >= MAX_PAGE_BLOCKS} onClick={() => add({ kind })}><Plus size={16} /> Add</button>
          </div>
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">Reuse from another page
              <input value={sourceInput} onChange={(event) => setSourceInput(event.target.value)} list="composer-paths" placeholder="/about" className="admin-input" />
            </label>
            <button type="button" className="admin-btn-secondary" onClick={() => {
              const source = compositionPath(sourceInput)
              if (!source || source === path || isCustomPage(source)) { setStatus('Choose a different existing Fiixup page.'); return }
              setSourcePath(source)
              setSourceId('')
              setStatus('')
            }}>Browse</button>
          </div>
          {sourcePath && connected && <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">Source section
              <select className="admin-input" value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
                <option value="">Choose a section</option>
                {(sources[sourcePath] ?? []).map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
              </select>
            </label>
            <button type="button" className="admin-btn-secondary"
              disabled={!sourceId || rows.some((row) => row.sourcePath === sourcePath && row.sourceId === sourceId)}
              onClick={() => add({ kind: 'reference', sourcePath, sourceId })}>Insert</button>
          </div>}
        </section>
        {item && <section className="admin-card space-y-3 p-3">
          <h3 className="admin-section-title">{label(item)}</h3>
          {item.sourcePath && <p className="text-xs text-slate-400">Content follows {item.sourcePath}. Review its service details before reusing it.</p>}
          <Field label={item.kind === 'native' || item.kind === 'reference' ? 'Optional intro heading' : 'Heading'} value={item.heading ?? ''}
            onChange={(heading) => edit({ heading })} />
          <Field label={item.kind === 'native' || item.kind === 'reference' ? 'Optional intro text' : 'Text'} value={item.text ?? ''}
            multiline onChange={(text) => edit({ text })} />
          {item.kind === 'editorial' && <LinkOptionsProvider>
            <BlockEditor key={item.id} serviceTools maxBlocks={MAX_EDITORIAL_SECTION_BLOCKS}
              blocks={editableBlocks(item.editorialBlocks)} onChange={(editorialBlocks) => edit({ editorialBlocks })} />
          </LinkOptionsProvider>}
          {item.kind === 'callout' && <>
            <Field label="Button label" value={item.linkText ?? ''} onChange={(linkText) => edit({ linkText })} />
            <Field label="Button link" value={item.href ?? ''} onChange={(href) => edit({ href })} />
          </>}
          <div className="flex flex-wrap gap-4">
            <Color label="Background" value={item.background} onChange={(background) => edit({ background })} />
            <Color label="Heading color" value={item.headingColor} onChange={(headingColor) => edit({ headingColor })} />
          </div>
          <fieldset className="grid gap-2 rounded-lg border border-slate-700 p-2 sm:grid-cols-2">
            <legend className="px-1 text-xs">Section layout</legend>
            <label className="text-xs">Section width
              <select className="admin-input" value={item.width ?? ''}
                onChange={(event) => edit({ width: (event.target.value || undefined) as PageBlock['width'] })}>
                <option value="">Use section default</option>
                {Object.entries(BUILDER_WIDTHS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="text-xs">Extra vertical space
              <select className="admin-input" value={item.spacing ?? ''}
                onChange={(event) => edit({ spacing: (event.target.value || undefined) as PageBlock['spacing'] })}>
                <option value="">None</option>
                {Object.entries(BUILDER_SPACING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </fieldset>
          {!fixed && <fieldset className="flex flex-wrap gap-3 rounded-lg border border-slate-700 p-2">
            <legend className="px-1 text-xs">Hide this section on</legend>
            {BUILDER_DEVICES.map((device) => <label className="flex gap-2 text-sm capitalize" key={device}>
              <input type="checkbox" checked={item.hiddenDevices?.includes(device) ?? false} onChange={(event) => {
                const previous = item.hiddenDevices ?? []
                const hiddenDevices = event.target.checked ? [...previous, device] : previous.filter((value) => value !== device)
                edit({ hiddenDevices })
              }} />
              {device}
            </label>)}
          </fieldset>}
          {item.kind !== 'native' && item.kind !== 'reference' && <button type="button" className="admin-btn-secondary"
            disabled={rows.length >= MAX_PAGE_BLOCKS} onClick={() => add({ ...item }, item.id)}>
            <Copy size={15} /> Duplicate section
          </button>}
          {item.kind === 'native' ? !native.get(item.id)?.fixed && <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={!item.hidden} onChange={(event) => edit({ hidden: !event.target.checked })} /> Show this section
          </label> : <button type="button" className="admin-btn-secondary" onClick={() => {
            setRows(rows.filter((row) => row.id !== item.id))
            setSelected('')
          }}><Trash2 size={15} /> Remove section</button>}
        </section>}
        <section className="admin-card space-y-3 p-3">
          <h3 className="admin-section-title">Template library</h3>
          <label className="block text-sm">Saved template
            <select className="admin-input" value={templateKey} onChange={(event) => setTemplateKey(event.target.value)}>
              <option value="">Choose a template</option>
              {templates.map((entry) => <option key={entry.key} value={entry.key}>{entry.name}</option>)}
            </select>
          </label>
          <button type="button" className="admin-btn-secondary" disabled={!templateKey} onClick={insertTemplate}>Insert template sections</button>
          <Field label="Template name" value={templateName} onChange={setTemplateName} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="admin-btn-secondary" disabled={busy || !templateName.trim()}
              onClick={() => saveTemplate('page')}>Save page sections</button>
            <button type="button" className="admin-btn-secondary" disabled={busy || !templateName.trim() || !item || !templateBlocks([item]).length}
              onClick={() => saveTemplate('section')}>Save selected section</button>
            <button type="button" className="admin-btn-secondary" disabled={busy || !templateKey || !templateBlocks(rows).length}
              onClick={() => saveTemplate('update')}>Update selected template</button>
          </div>
        </section>
      </div>
      <section className="admin-card min-w-0 overflow-hidden xl:sticky xl:top-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 p-3">
          <div><h3 className="admin-section-title">Live preview</h3><p className="text-xs text-slate-400">{connected ? 'Preview connected' : 'Waiting for the public preview'}</p></div>
          <label className="text-sm">Viewport
            <select className="admin-input" value={device} onChange={(event) => setDevice(event.target.value as keyof typeof widths)}>
              {Object.keys(widths).map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="overflow-auto bg-slate-950">
          <iframe ref={frame} key={url} title="Visual page preview" src={url} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin"
            className="mx-auto block h-[75vh] min-h-[480px] border-0 bg-white" style={{ width: widths[device] }} />
        </div>
      </section>
    </div>
  </div>
}

function Field({ label, value, onChange, multiline }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean;
}) {
  return <label className="block text-sm">{label}
    {multiline ? <textarea value={value} onChange={(event) => onChange(event.target.value)} className="admin-input" rows={3} maxLength={3600} />
      : <input value={value} onChange={(event) => onChange(event.target.value)} className="admin-input" maxLength={500} />}
  </label>
}

function Color({ label, value, onChange }: { label: string; value?: string; onChange: (value?: string) => void }) {
  return <div className="flex items-end gap-2">
    <label className="text-sm">{label}
      <input type="color" value={value ?? (label === 'Background' ? '#ffffff' : '#111827')}
        onChange={(event) => onChange(event.target.value)} className="block h-9 w-12 cursor-pointer" />
    </label>
    <button type="button" className="admin-btn-secondary" disabled={!value} onClick={() => onChange()}>Reset</button>
  </div>
}
