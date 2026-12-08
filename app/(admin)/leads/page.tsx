'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ElementType } from 'react'
import { getBrowserClient } from '@/lib/supabase'
import { showToast } from '@/components/ui/Toast'
import { LeadDateRange } from '@/components/leads/LeadDateRange'
import { LeadWhatsAppPanel, LeadWhatsAppChat } from '@/components/leads/LeadWhatsAppPanel'
import { checkLeadWhatsAppSetup, type LeadWhatsAppSetup } from '@/lib/lead-whatsapp-actions'
import { WHATSAPP_STATUS_LABELS, whatsappNumber } from '@/lib/whatsapp-leads'
import {
  DEFAULT_LEAD_FILTERS, INDIA_TIME_ZONE, LEAD_COLUMNS, PAGE_SIZE,
  indiaDateTime, isMissingTable, queryLeadPage,
  type InboxView, type LeadCursor, type LeadFilters, type LeadPriority, type LeadRow, type LeadStatus, type WhatsAppFilter,
} from '@/lib/leads-inbox'
import {
  AlertCircle,
  Clipboard,
  Download,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { clsx } from 'clsx'

function needsFollowUp(lead: LeadRow, now: number) {
  const followUp = Date.parse(s(lead.follow_up_at))
  return followUp <= now && !['converted', 'lost', 'spam'].includes(getLeadStatus(lead))
}

function getSourcePage(lead: LeadRow) {
  return getLeadPagePath(lead) || 'Unknown page'
}

function safeWebUrl(value: unknown) {
  try {
    const url = new URL(s(value))
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    return undefined
  }
}

type LeadEditForm = {
  status: LeadStatus
  priority: LeadPriority
  notes: string
  assigned_to: string
  follow_up_at: string
}

const STATUS_OPTIONS: { value: LeadStatus; label: string; helper: string }[] = [
  { value: 'new', label: 'New', helper: 'Fresh enquiry' },
  { value: 'contacted', label: 'Contacted', helper: 'Team called / messaged' },
  { value: 'qualified', label: 'Qualified', helper: 'Valid service lead' },
  { value: 'converted', label: 'Converted', helper: 'Booked / completed' },
  { value: 'lost', label: 'Lost', helper: 'Not converted' },
  { value: 'spam', label: 'Spam', helper: 'Invalid request' },
]

const PRIORITY_OPTIONS: { value: LeadPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

function s(value: unknown, fallback = '') {
  if (value === null || value === undefined) return fallback
  return String(value)
}

function getLeadName(lead: LeadRow) {
  return s(lead.name || lead.customer_name || lead.full_name, 'Unknown customer')
}

function getLeadPhone(lead: LeadRow) {
  return s(lead.phone || lead.mobile || lead.mobile_number)
}

function getLeadCity(lead: LeadRow) {
  return s(lead.city || lead.city_name || lead.location)
}

function getLeadVehicle(lead: LeadRow) {
  return s(lead.vehicle_type || lead.vehicle || lead.vehicle_model)
}

function getLeadService(lead: LeadRow) {
  return s(lead.service || lead.service_name || lead.form_type, 'Service enquiry')
}

function getLeadStatus(lead: LeadRow): LeadStatus {
  const value = s(lead.status, 'new')
  return STATUS_OPTIONS.some((item) => item.value === value) ? (value as LeadStatus) : 'new'
}

function getLeadPriority(lead: LeadRow): LeadPriority {
  const value = s(lead.priority, 'normal')
  return PRIORITY_OPTIONS.some((item) => item.value === value) ? (value as LeadPriority) : 'normal'
}

function getLeadPagePath(lead: LeadRow) {
  const savedPath = s(lead.page_path)
  if (savedPath) return savedPath

  const pageUrl = s(lead.page_url)
  if (!pageUrl) return ''

  try {
    return new URL(pageUrl).pathname || '/'
  } catch {
    return pageUrl.startsWith('/') ? pageUrl.split('?')[0] || '/' : ''
  }
}

function getLeadDuplicateLabel(lead: LeadRow) {
  if (!lead.is_duplicate) return 'First enquiry'
  const previousCount = Number(lead.duplicate_lead_count_before || 0)
  return previousCount > 0 ? `Duplicate · ${previousCount} earlier` : 'Duplicate mobile'
}

function isDuplicateLead(lead: LeadRow) {
  return Boolean(lead.is_duplicate)
}

function toInputDateTime(value: unknown) {
  const raw = s(value)
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  return indiaDateTime(date).slice(0, 16)
}

function toDisplayDate(value: unknown) {
  const raw = s(value)
  if (!raw) return 'Not set'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function statusClass(status: LeadStatus) {
  switch (status) {
    case 'new': return 'bg-blue-500/10 text-blue-300 border-blue-500/20'
    case 'contacted': return 'bg-yellow-500/10 text-yellow-300 border-yellow-500/20'
    case 'qualified': return 'bg-purple-500/10 text-purple-300 border-purple-500/20'
    case 'converted': return 'bg-green-500/10 text-green-300 border-green-500/20'
    case 'lost': return 'bg-slate-500/10 text-slate-300 border-slate-500/20'
    case 'spam': return 'bg-red-500/10 text-red-300 border-red-500/20'
  }
}

function priorityClass(priority: LeadPriority) {
  switch (priority) {
    case 'urgent': return 'bg-red-500/10 text-red-300 border-red-500/20'
    case 'high': return 'bg-orange-500/10 text-orange-300 border-orange-500/20'
    case 'normal': return 'bg-blue-500/10 text-blue-300 border-blue-500/20'
    case 'low': return 'bg-slate-500/10 text-slate-300 border-slate-500/20'
  }
}

function phoneToTel(phone: string) {
  return phone.replace(/[^+\d]/g, '')
}

function makeEditForm(lead: LeadRow | null): LeadEditForm {
  return {
    status: lead ? getLeadStatus(lead) : 'new',
    priority: lead ? getLeadPriority(lead) : 'normal',
    notes: s(lead?.notes),
    assigned_to: s(lead?.assigned_to),
    follow_up_at: toInputDateTime(lead?.follow_up_at),
  }
}

function csvEscape(value: unknown) {
  const raw = s(value).replace(/[\r\n]+/g, ' ')
  const text = /^\s*[=+@-]|^[\t\u000B\u000C]/.test(raw) ? `'${raw}` : raw
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function buildLeadSummary(lead: LeadRow) {
  return [
    `Name: ${getLeadName(lead)}`,
    `Phone: ${getLeadPhone(lead) || 'Not provided'}`,
    `Email: ${s(lead.email) || 'Not provided'}`,
    `City: ${getLeadCity(lead) || 'Not provided'}`,
    `Service: ${getLeadService(lead)}`,
    `Vehicle: ${getLeadVehicle(lead) || 'Not provided'}`,
    `Message: ${s(lead.message) || 'No message'}`,
    `Page: ${s(lead.page_url) || 'Not captured'}`,
    `Duplicate: ${getLeadDuplicateLabel(lead)}`,
  ].join('\n')
}

export default function LeadsPage() {
  const sb = getBrowserClient()
  const [listing, setListing] = useState(() => ({
    filters: DEFAULT_LEAD_FILTERS,
    cursors: [null] as (LeadCursor | null)[],
    asOf: new Date().toISOString(),
  }))
  const [pageData, setPageData] = useState<{
    listing: typeof listing
    includeWhatsApp: boolean
    leads: LeadRow[]
    hasMore: boolean
    total: number | null
    error: string
  }>()
  const [mode, setMode] = useState<'inbox' | 'advanced' | 'whatsapp'>('inbox')
  const [setup, setSetup] = useState<LeadWhatsAppSetup | null>(null)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ lead: LeadRow; form: LeadEditForm } | null>(null)
  const detailsRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchPending = search.trim() !== listing.filters.query
  const { filters, cursors, asOf } = listing
  const page = cursors.length
  const cursor = cursors[page - 1]
  const includeWhatsApp = setup?.queue === 'available'
  const advanced = mode === 'advanced'

  useEffect(() => {
    const term = search.trim()
    if (term === filters.query) return
    const pending = window.setTimeout(() => {
      setListing((current) => ({
        filters: { ...current.filters, query: term },
        cursors: [null],
        asOf: new Date().toISOString(),
      }))
    }, 400)
    return () => window.clearTimeout(pending)
  }, [search, filters.query])

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      const { data, count, error } = await queryLeadPage(sb, {
        filters, cursor, asOf, includeWhatsApp, signal: controller.signal,
        limit: PAGE_SIZE + 1, count: !cursor,
      })
      if (controller.signal.aborted) return
      setPageData((previous) => ({
        listing,
        includeWhatsApp,
        leads: data?.slice(0, PAGE_SIZE) ?? [],
        hasMore: Boolean(data && data.length > PAGE_SIZE),
        total: count ?? (previous?.listing.filters === filters ? previous.total : null),
        error: error ? (
          isMissingTable(error.code) && (includeWhatsApp || filters.whatsapp !== 'all')
            ? 'WhatsApp queue status is unavailable. Check WhatsApp setup and refresh.'
            : isMissingTable(error.code) ? 'The Supabase leads table is unavailable.' : 'Could not load leads. Try Refresh.'
        ) : '',
      }))
    }

    void load()
    return () => controller.abort()
  }, [sb, listing, filters, cursor, asOf, includeWhatsApp])

  const loading = pageData?.listing !== listing || pageData.includeWhatsApp !== includeWhatsApp
  const leads = loading ? [] : pageData.leads
  const loadError = loading ? '' : pageData.error
  const hasMore = !loading && pageData.hasMore
  const total = loading ? null : pageData.total
  const selectedLead = leads.find((lead) => lead.id === selectedId) ?? leads[0] ?? null
  const selectedJob = selectedLead?.lead_whatsapp_jobs
  const savedForm = makeEditForm(selectedLead)
  const editForm = draft?.lead === selectedLead ? draft.form : savedForm

  const changeFilters = (changes: Partial<LeadFilters>) => {
    setListing((current) => ({
      filters: { ...current.filters, ...changes, query: changes.query ?? search.trim() },
      cursors: [null],
      asOf: new Date().toISOString(),
    }))
  }

  const editLead = (changes: Partial<LeadEditForm>) => {
    if (selectedLead) setDraft({ lead: selectedLead, form: { ...editForm, ...changes } })
  }

  const checkWhatsApp = async (verify: boolean) => {
    if (setupLoading) return
    setSetupLoading(true)
    setSetupError('')
    try {
      const result = await checkLeadWhatsAppSetup(verify)
      if (!result) {
        setSetupError('Sign in again to check WhatsApp setup.')
        return
      }
      if (result.queue !== 'available' && filters.whatsapp !== 'all') changeFilters({ whatsapp: 'all' })
      setSetup(result)
    } catch {
      setSetupError('Could not check WhatsApp setup. Try again.')
    } finally {
      setSetupLoading(false)
    }
  }

  const chooseMode = (next: typeof mode) => {
    setMode(next)
    if (next === 'whatsapp' && !setup) void checkWhatsApp(false)
    if (next !== 'whatsapp' && filters.whatsapp !== 'all') changeFilters({ whatsapp: 'all' })
  }

  const pageOptions = useMemo(() => (
    Array.from(new Set([...leads.map(getSourcePage), filters.source].filter(Boolean))).sort()
  ), [leads, filters.source])

  const topSourcePages = useMemo(() => {
    const map = new Map<string, { path: string; total: number; newLeads: number; duplicates: number; lastLeadAt: string }>()

    leads.forEach((lead) => {
      const path = getSourcePage(lead)
      const current = map.get(path) || {
        path,
        total: 0,
        newLeads: 0,
        duplicates: 0,
        lastLeadAt: '',
      }

      current.total += 1
      if (getLeadStatus(lead) === 'new') current.newLeads += 1
      if (isDuplicateLead(lead)) current.duplicates += 1
      const created = s(lead.created_at)
      if (!current.lastLeadAt || new Date(created).getTime() > new Date(current.lastLeadAt).getTime()) {
        current.lastLeadAt = created
      }
      map.set(path, current)
    })

    return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 6)
  }, [leads])

  const duplicateGroups = useMemo(() => {
    const map = new Map<string, { phone: string; total: number; pages: Set<string>; forms: Set<string>; lastLeadAt: string }>()

    leads.forEach((lead) => {
      const phone = s(lead.normalized_phone || getLeadPhone(lead)).replace(/\D/g, '')
      if (!phone) return

      const current = map.get(phone) || {
        phone,
        total: 0,
        pages: new Set<string>(),
        forms: new Set<string>(),
        lastLeadAt: '',
      }

      current.total += 1
      const path = getLeadPagePath(lead)
      if (path) current.pages.add(path)
      const formType = s(lead.form_type)
      if (formType) current.forms.add(formType)
      const created = s(lead.created_at)
      if (!current.lastLeadAt || new Date(created).getTime() > new Date(current.lastLeadAt).getTime()) {
        current.lastLeadAt = created
      }
      map.set(phone, current)
    })

    return Array.from(map.values()).filter((item) => item.total > 1).sort((a, b) => b.total - a.total).slice(0, 6)
  }, [leads])

  const updateLead = async (quickStatus?: LeadStatus) => {
    if (!selectedLead?.id || saving) return
    const id = s(selectedLead.id)
    const status = quickStatus ?? editForm.status
    const payload: Record<string, unknown> = { status }
    if (!quickStatus) {
      const followUpAt = editForm.follow_up_at ? new Date(`${editForm.follow_up_at}+05:30`) : null
      if (followUpAt && Number.isNaN(followUpAt.getTime())) {
        showToast('error', 'Enter a valid follow-up date and time.')
        return
      }
      Object.assign(payload, {
        priority: editForm.priority,
        notes: editForm.notes.trim() || null,
        assigned_to: editForm.assigned_to.trim() || null,
        follow_up_at: followUpAt?.toISOString() ?? null,
      })
    }

    if (['contacted', 'qualified', 'converted'].includes(status) && !selectedLead.last_contacted_at) {
      payload.last_contacted_at = new Date().toISOString()
    }
    setSaving(true)
    try {
      const { data, error } = await sb.from('leads').update(payload).eq('id', id).select(LEAD_COLUMNS).maybeSingle()
      if (error || !data) {
        showToast('error', 'Could not update the lead. Refresh and try again.')
        return
      }
      const leavesView =
        (filters.view === 'new' && data.status !== 'new') ||
        (filters.view === 'due' && !needsFollowUp(data, Date.parse(asOf))) ||
        (filters.status !== 'all' && data.status !== filters.status) ||
        (filters.priority !== 'all' && data.priority !== filters.priority)
      if (leavesView) {
        setListing((current) => current === listing ? { ...current, cursors: [null] } : current)
      } else {
        setPageData((current) => current && {
          ...current, leads: current.leads.map((lead) => lead.id === id ? { ...lead, ...data } : lead),
        })
      }
      setDraft((current) => current?.lead.id === id ? null : current)
      showToast('success', quickStatus ? `Lead marked ${status}.` : 'Lead updated.')
    } finally {
      setSaving(false)
    }
  }

  const hasUnsavedEdits = JSON.stringify(editForm) !== JSON.stringify(savedForm)

  const selectLead = (id: string) => {
    setSelectedId(id)
    if (!window.matchMedia('(min-width: 1280px)').matches) {
      detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const resetFilters = () => {
    setSearch('')
    setListing({ filters: DEFAULT_LEAD_FILTERS, cursors: [null], asOf: new Date().toISOString() })
  }

  const changePage = (direction: 'next' | 'previous') => {
    const last = leads.at(-1)
    if (direction === 'next' && (!hasMore || !last)) return
    if (direction === 'previous' && page === 1) return
    setListing((current) => ({
      ...current,
      cursors: direction === 'next' && last
        ? [...current.cursors, { id: last.id, created_at: last.created_at }]
        : current.cursors.slice(0, -1),
    }))
    listRef.current?.scrollIntoView({ block: 'start' })
  }

  const exportCsv = async () => {
    if (exporting) return
    const headers = ['created_at', 'status', 'priority', 'name', 'phone', 'email', 'city', 'area', 'service', 'vehicle_type', 'message', 'form_type', 'page_url', 'assigned_to', 'follow_up_at', 'notes']
    const parts = [headers.join(',') + '\n']
    const batchSize = 250
    let after: LeadCursor | null = null
    setExporting(true)
    try {
      for (;;) {
        const { data, error } = await queryLeadPage(sb, { filters, asOf, cursor: after, limit: batchSize })
        if (error || !data) throw new Error('Export query failed')
        if (!data.length) break
        parts.push(data.map((lead) => headers.map((key) => csvEscape(lead[key])).join(',')).join('\n') + '\n')
        if (data.length < batchSize) break
        after = data[data.length - 1]
      }

      const url = URL.createObjectURL(new Blob(parts, { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      const dateLabel = filters.dates.from ? `${filters.dates.from}-to-${filters.dates.to}` : indiaDateTime(Date.now()).slice(0, 10)
      link.download = `fiixup-leads-${dateLabel}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
    } catch {
      showToast('error', 'Could not export leads. Try again.')
    } finally {
      setExporting(false)
    }
  }

  const copyLead = async (lead: LeadRow) => {
    try {
      await navigator.clipboard.writeText(buildLeadSummary(lead))
      showToast('success', 'Lead copied.')
    } catch {
      showToast('error', 'Unable to copy lead.')
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="admin-page-title flex items-center gap-2">
          <Inbox className="h-6 w-6 text-blue-400" />
          Leads
        </h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => changeFilters({})} className="admin-btn-secondary" disabled={loading || saving || hasUnsavedEdits}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button type="button" onClick={exportCsv} className="admin-btn-secondary" disabled={loading || searchPending || !leads.length || exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </header>

      <nav aria-label="Lead modes" className="flex flex-wrap gap-1 rounded-xl border border-[#30364a] bg-[#141722] p-1.5 sm:w-fit">
        {([
          { value: 'inbox', label: 'Inbox', icon: Inbox },
          { value: 'advanced', label: 'Advanced', icon: SlidersHorizontal },
          { value: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
        ] as const).map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => chooseMode(value)}
            className={clsx('inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold sm:px-4',
              mode === value ? 'bg-[#292f42] text-white' : 'text-[#a2abc0] hover:bg-[#202433] hover:text-white')}>
            <Icon className={clsx('h-4 w-4', value === 'whatsapp' && 'text-emerald-300')} /> {label}
          </button>
        ))}
      </nav>

      {mode === 'whatsapp' && <LeadWhatsAppPanel setup={setup} loading={setupLoading} error={setupError} onCheck={() => checkWhatsApp(true)} />}

      {loadError && (
        <div role="alert" className="admin-card flex items-center gap-3 border-amber-500/30 bg-amber-500/5 p-4 text-amber-200">
          <AlertCircle className="h-5 w-5 shrink-0" /> {loadError}
        </div>
      )}

      <div className="admin-card space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'all', label: 'All leads' },
            { id: 'new', label: 'New leads' },
            { id: 'due', label: 'Follow-ups due' },
          ] satisfies { id: InboxView; label: string }[]).map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={filters.view === id} onClick={() => {
              if (filters.view !== id || filters.status !== 'all') changeFilters({ view: id, status: 'all' })
            }} className={filters.view === id ? 'admin-btn-primary' : 'admin-btn-secondary'}>
              {label}
            </button>
          ))}
          <button type="button" onClick={resetFilters} className="admin-btn-secondary sm:ml-auto"
            disabled={listing.filters === DEFAULT_LEAD_FILTERS && !search && page === 1}>Clear filters</button>
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120}
              aria-label="Search leads" placeholder="Search name, phone, city or service" className="admin-input !pl-9" />
          </div>
          <LeadDateRange value={filters.dates} onChange={(dates) => changeFilters({ dates })} />
          <select aria-label="Lead status" value={filters.view === 'new' ? 'new' : filters.status}
            onChange={(event) => changeFilters({ view: 'all', status: event.target.value as LeadFilters['status'] })} className="admin-input">
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </select>
        </div>

        {advanced && (
          <div className="grid gap-2 border-t border-[#2a2d3e] pt-3 sm:grid-cols-2 xl:grid-cols-4">
            <select aria-label="Lead priority" value={filters.priority} onChange={(event) => changeFilters({ priority: event.target.value as LeadFilters['priority'] })} className="admin-input">
              <option value="all">All priorities</option>
              {PRIORITY_OPTIONS.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}
            </select>
            <select aria-label="Source page" value={filters.source} onChange={(event) => changeFilters({ source: event.target.value })} className="admin-input">
              <option value="">All source pages</option>
              {pageOptions.map((path) => <option key={path} value={path}>{path}</option>)}
            </select>
            <select aria-label="Duplicate leads" value={filters.duplicate} onChange={(event) => changeFilters({ duplicate: event.target.value as LeadFilters['duplicate'] })} className="admin-input">
              <option value="all">All mobiles</option>
              <option value="duplicates">Duplicates only</option>
              <option value="first_time">First-time only</option>
            </select>
            <select aria-label="Lead sort order" value={filters.order} onChange={(event) => changeFilters({ order: event.target.value as LeadFilters['order'] })} className="admin-input">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        )}

        {mode === 'whatsapp' && includeWhatsApp && (
          <select aria-label="WhatsApp auto-reply status" value={filters.whatsapp}
            onChange={(event) => changeFilters({ whatsapp: event.target.value as WhatsAppFilter })} className="admin-input sm:w-auto">
            <option value="all">All WhatsApp auto-replies</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted by WhatsApp</option>
            <option value="attention">Failed or needs review</option>
          </select>
        )}
      </div>

      {advanced && <div className="grid gap-5 xl:grid-cols-2">
        <div className="admin-card p-5">
          <p className="font-semibold text-white mb-3">Source pages on this page</p>
          <div className="space-y-3">
            {topSourcePages.length ? topSourcePages.map((page) => (
              <button key={page.path} type="button" onClick={() => changeFilters({ source: page.path })} className="w-full rounded-xl border border-[#2a2d3e] bg-[#0f1117] p-3 text-left hover:border-blue-500/40">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-blue-200 break-all">{page.path}</p>
                  <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-200">{page.total}</span>
                </div>
                <p className="mt-1 text-xs text-[#6b7280]">New {page.newLeads} · Duplicate {page.duplicates} · Last {toDisplayDate(page.lastLeadAt)}</p>
              </button>
            )) : <p className="text-sm text-[#6b7280]">No source page data yet.</p>}
          </div>
        </div>
        <div className="admin-card p-5">
          <p className="font-semibold text-white mb-3">Repeat mobile numbers on this page</p>
          <div className="space-y-3">
            {duplicateGroups.length ? duplicateGroups.map((group) => (
              <button key={group.phone} type="button" onClick={() => {
                setSearch(group.phone)
                changeFilters({ query: group.phone, duplicate: 'all' })
              }} className="w-full rounded-xl border border-[#2a2d3e] bg-[#0f1117] p-3 text-left hover:border-yellow-500/40">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-yellow-200">{group.phone}</p>
                  <span className="rounded-full bg-yellow-500/10 px-2 py-0.5 text-xs font-semibold text-yellow-200">{group.total} leads</span>
                </div>
                <p className="mt-1 text-xs text-[#6b7280]">Pages {group.pages.size} · Forms {group.forms.size} · Last {toDisplayDate(group.lastLeadAt)}</p>
              </button>
            )) : <p className="text-sm text-[#6b7280]">No duplicate mobile numbers found.</p>}
          </div>
        </div>
      </div>}

      <div className="grid xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)] gap-5 items-start">
        <div ref={listRef} id="lead-results" className="admin-card scroll-mt-5 overflow-hidden" aria-busy={loading || searchPending}>
          <div className="px-4 py-3 border-b border-[#2a2d3e] flex items-center justify-between">
            <p className="font-semibold text-white">Enquiries</p>
            <p className="text-xs text-[#94a3b8]" aria-live="polite">
              {loading ? 'Loading…' : loadError ? 'Unavailable' : total !== null ? `${total.toLocaleString('en-IN')} matching` : `${leads.length} on this page`}
            </p>
          </div>

          {loading ? (
            <div className="p-10 text-center text-[#94a3b8]">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3 text-blue-400" />
              Loading leads...
            </div>
          ) : leads.length === 0 ? (
            <div className="p-10 text-center text-[#94a3b8]">
              <Inbox className="w-8 h-8 mx-auto mb-3 text-[#4b5563]" />
              {loadError ? 'Leads could not be loaded.' : 'No leads match these filters.'}
            </div>
          ) : (
            <div className="divide-y divide-[#2a2d3e]">
              {leads.map((lead) => {
                const id = s(lead.id)
                const phone = getLeadPhone(lead)
                const whatsapp = whatsappNumber(phone)
                const selected = selectedLead?.id === id
                return (
                  <div
                    key={id}
                    className={clsx(
                      'flex flex-col gap-3 p-4 transition-colors hover:bg-[#202433] md:flex-row md:items-start md:justify-between',
                      selected && 'bg-blue-600/10'
                    )}
                  >
                      <button type="button" onClick={() => selectLead(id)} aria-pressed={selected} aria-controls="lead-details" className="min-w-0 flex-1 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white truncate">{getLeadName(lead)}</p>
                          <span className={clsx('text-[11px] px-2 py-0.5 rounded-full border capitalize', statusClass(getLeadStatus(lead)))}>{getLeadStatus(lead)}</span>
                          <span className={clsx('text-[11px] px-2 py-0.5 rounded-full border capitalize', priorityClass(getLeadPriority(lead)))}>{getLeadPriority(lead)}</span>
                          {isDuplicateLead(lead) && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full border border-yellow-500/20 bg-yellow-500/10 text-yellow-200">
                              Duplicate mobile
                            </span>
                          )}
                          {needsFollowUp(lead, Date.parse(asOf)) && <span className="text-[11px] font-medium text-amber-300">Follow-up due</span>}
                          {mode === 'whatsapp' && lead.lead_whatsapp_jobs && (
                            <span className="text-[11px] font-medium text-emerald-300">{WHATSAPP_STATUS_LABELS[lead.lead_whatsapp_jobs.status]}</span>
                          )}
                        </div>
                        <p className="text-sm text-[#94a3b8] mt-1">
                          {getLeadService(lead)}{getLeadCity(lead) ? ` · ${getLeadCity(lead)}` : ''}{getLeadVehicle(lead) ? ` · ${getLeadVehicle(lead)}` : ''}
                        </p>
                        {getLeadPagePath(lead) && <p className="text-[11px] text-blue-300/80 mt-1 break-all">Source: {getLeadPagePath(lead)}</p>}
                        {s(lead.message) && (
                          <p className="text-xs text-[#6b7280] mt-1 line-clamp-2">{s(lead.message)}</p>
                        )}
                        <p className="text-[11px] text-[#4b5563] mt-2">{toDisplayDate(lead.created_at)} · {s(lead.form_type, 'Website form')}</p>
                      </button>
                      <div className="flex flex-wrap gap-2 md:justify-end">
                        {phoneToTel(phone) && (
                          <a
                            href={`tel:${phoneToTel(phone)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2a2d3e] px-2.5 py-1.5 text-xs text-[#e2e8f0] hover:bg-[#323548]"
                          >
                            <Phone className="w-3.5 h-3.5" /> Call
                          </a>
                        )}
                        {whatsapp && (
                          <a
                            href={`https://wa.me/${whatsapp}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-green-600/10 px-2.5 py-1.5 text-xs text-green-300 hover:bg-green-600/20"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                      </div>
                  </div>
                )
              })}
            </div>
          )}
          {(page > 1 || hasMore) && (
            <nav aria-label="Lead pages" className="flex items-center justify-between gap-3 border-t border-[#2a2d3e] p-3">
              <button type="button" className="admin-btn-secondary" onClick={() => changePage('previous')} disabled={page === 1 || loading || searchPending || saving || hasUnsavedEdits}>Previous</button>
              <span className="text-xs text-[#94a3b8]">Page {page}{total !== null && total > 0 ? ` of ${Math.ceil(total / PAGE_SIZE)}` : ''}</span>
              <button type="button" className="admin-btn-secondary" onClick={() => changePage('next')} disabled={!hasMore || loading || searchPending || saving || hasUnsavedEdits}>Next</button>
            </nav>
          )}
        </div>

        <div id="lead-details" ref={detailsRef} className="admin-card scroll-mt-6 p-5 xl:sticky xl:top-6">
          {selectedLead ? (
            <div className="space-y-5">
              <a href="#lead-results" className="inline-block text-sm text-blue-300 xl:hidden">Back to enquiries</a>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#6b7280] uppercase tracking-wider font-semibold">Lead details</p>
                  <h2 className="text-lg font-bold text-white mt-1">{getLeadName(selectedLead)}</h2>
                  <p className="text-sm text-[#94a3b8]">{getLeadService(selectedLead)}</p>
                </div>
                <button type="button" onClick={() => copyLead(selectedLead)} className="admin-btn-secondary !px-3">
                  <Clipboard className="w-4 h-4" /> Copy
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <Info label="Phone" value={getLeadPhone(selectedLead)} icon={Phone} href={getLeadPhone(selectedLead) ? `tel:${phoneToTel(getLeadPhone(selectedLead))}` : undefined} />
                <Info label="Email" value={s(selectedLead.email)} icon={Mail} href={s(selectedLead.email) ? `mailto:${s(selectedLead.email)}` : undefined} />
                <Info label="City / Area" value={[getLeadCity(selectedLead), s(selectedLead.area)].filter(Boolean).join(' · ')} />
                <Info label="Vehicle" value={[getLeadVehicle(selectedLead), s(selectedLead.vehicle_model)].filter(Boolean).join(' · ')} />
                <Info label="Created" value={toDisplayDate(selectedLead.created_at)} />
                <Info label="Last contacted" value={toDisplayDate(selectedLead.last_contacted_at)} />
                <Info label="Source page" value={getLeadPagePath(selectedLead)} href={safeWebUrl(selectedLead.page_url)} icon={ExternalLink} />
                <Info label="Duplicate status" value={getLeadDuplicateLabel(selectedLead)} />
                {includeWhatsApp && <Info label="WhatsApp auto-reply" value={selectedJob ? WHATSAPP_STATUS_LABELS[selectedJob.status] : 'No auto-reply logged'} icon={MessageCircle} />}
                {advanced && <Info label="Email notification" value={s(selectedLead.notification_status)} icon={Mail} />}
              </div>
              {selectedJob?.last_error && <p role="status" className="text-sm text-amber-200">{selectedJob.last_error}</p>}
              {mode === 'whatsapp' && <LeadWhatsAppChat key={selectedLead.id} phone={getLeadPhone(selectedLead)} />}

              {isDuplicateLead(selectedLead) && (
                <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/10 p-3 text-sm text-yellow-100">
                  <p className="font-semibold">Duplicate mobile detected</p>
                  <p className="mt-1 text-yellow-100/80">{s(selectedLead.duplicate_note, 'This customer has submitted more than one enquiry. Check previous leads before marking lost or spam.')}</p>
                </div>
              )}

              {s(selectedLead.message) && (
                <div>
                  <p className="admin-label">Customer message</p>
                  <div className="rounded-xl border border-[#2a2d3e] bg-[#0f1117] p-3 text-sm text-[#e2e8f0] whitespace-pre-wrap leading-relaxed">
                    {s(selectedLead.message)}
                  </div>
                </div>
              )}

              <fieldset disabled={saving} className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="admin-label" htmlFor="edit-lead-status">Status</label>
                  <select id="edit-lead-status" value={editForm.status} onChange={(event) => editLead({ status: event.target.value as LeadStatus })} className="admin-input">
                    {STATUS_OPTIONS.map((status) => <option key={status.value} value={status.value}>{status.label} — {status.helper}</option>)}
                  </select>
                </div>
                <div>
                  <label className="admin-label" htmlFor="edit-lead-priority">Priority</label>
                  <select id="edit-lead-priority" value={editForm.priority} onChange={(event) => editLead({ priority: event.target.value as LeadPriority })} className="admin-input">
                    {PRIORITY_OPTIONS.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="admin-label" htmlFor="edit-lead-assignee">Assigned to</label>
                  <input id="edit-lead-assignee" value={editForm.assigned_to} onChange={(event) => editLead({ assigned_to: event.target.value })} placeholder="Team member name" className="admin-input" />
                </div>
                <div>
                  <label htmlFor="follow-up-date" className="admin-label">Follow-up date (IST)</label>
                  <input id="follow-up-date" type="datetime-local" value={editForm.follow_up_at} onChange={(event) => editLead({ follow_up_at: event.target.value })} className="admin-input" />
                </div>
              </fieldset>

              <div>
                <label className="admin-label" htmlFor="edit-lead-notes">Internal notes</label>
                <textarea
                  id="edit-lead-notes"
                  value={editForm.notes}
                  disabled={saving}
                  onChange={(event) => editLead({ notes: event.target.value })}
                  rows={5}
                  placeholder="Call summary, price discussed, customer requirement, follow-up status..."
                  className="admin-textarea"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => updateLead()} disabled={saving || !hasUnsavedEdits || loading} className="admin-btn-primary">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Lead
                </button>
                {hasUnsavedEdits && <button type="button" onClick={() => setDraft(null)} disabled={saving} className="admin-btn-secondary">Discard edits</button>}
                <button type="button" onClick={() => updateLead('contacted')} disabled={saving || hasUnsavedEdits || loading} className="admin-btn-secondary">
                  Mark contacted
                </button>
                <button type="button" onClick={() => updateLead('converted')} disabled={saving || hasUnsavedEdits || loading} className="admin-btn-secondary">
                  Mark converted
                </button>
              </div>

              {advanced && <RawLeadDetails key={s(selectedLead.id)} id={s(selectedLead.id)} />}
            </div>
          ) : (
            <div className="p-8 text-center text-[#94a3b8]">
              <Inbox className="w-8 h-8 mx-auto mb-3 text-[#4b5563]" />
              Select a lead to view details.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function RawLeadDetails({ id }: { id: string }) {
  const [payload, setPayload] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = async () => {
    if (busy || payload !== undefined) return
    setBusy(true)
    setFailed(false)
    const { data, error } = await getBrowserClient().from('leads').select('raw_payload').eq('id', id).maybeSingle()
    if (error || !data) setFailed(true)
    else setPayload(JSON.stringify(data.raw_payload, null, 2))
    setBusy(false)
  }

  return (
    <details className="rounded-xl border border-[#2a2d3e] bg-[#0f1117]" onToggle={(event) => {
      if (event.currentTarget.open) void load()
    }}>
      <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-[#94a3b8]">Raw form payload</summary>
      <pre className="p-3 pt-0 text-[11px] text-[#94a3b8] overflow-auto max-h-56">
        {failed ? 'Could not load the form payload. Close and reopen to retry.' : payload ?? 'Loading…'}
      </pre>
    </details>
  )
}

function Info({ label, value, href, icon: Icon }: { label: string; value: string; href?: string; icon?: ElementType }) {
  const content = value || 'Not provided'
  return (
    <div className="rounded-xl border border-[#2a2d3e] bg-[#0f1117] p-3 min-w-0">
      <p className="text-[11px] uppercase tracking-wider font-semibold text-[#6b7280] mb-1">{label}</p>
      {href ? (
        <a href={href} className="inline-flex items-center gap-1.5 text-sm text-blue-300 hover:text-blue-200 break-all">
          {Icon && <Icon className="w-3.5 h-3.5 flex-shrink-0" />}
          {content}
        </a>
      ) : (
        <p className="text-sm text-[#e2e8f0] break-words">{content}</p>
      )}
    </div>
  )
}
