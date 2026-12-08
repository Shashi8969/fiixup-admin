import type { WhatsAppJob, WhatsAppJobStatus } from './whatsapp-leads'
import type { getBrowserClient } from './supabase'

export type DateRange = { from: string; to: string }
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'lost' | 'spam'
export type LeadPriority = 'low' | 'normal' | 'high' | 'urgent'
export type InboxView = 'all' | 'new' | 'due'
export type WhatsAppFilter = 'all' | 'pending' | 'attention' | 'accepted'
export type LeadFilters = {
  query: string
  status: LeadStatus | 'all'
  priority: LeadPriority | 'all'
  view: InboxView
  source: string
  duplicate: 'all' | 'duplicates' | 'first_time'
  dates: DateRange
  whatsapp: WhatsAppFilter
  order: 'newest' | 'oldest'
}

export const EMPTY_DATE_RANGE: DateRange = { from: '', to: '' }
export const DEFAULT_LEAD_FILTERS: LeadFilters = {
  query: '', status: 'all', priority: 'all', view: 'all', source: '',
  duplicate: 'all', dates: EMPTY_DATE_RANGE, whatsapp: 'all', order: 'newest',
}
export const PAGE_SIZE = 30
export const INDIA_TIME_ZONE = 'Asia/Kolkata'
export const LEAD_COLUMNS = 'id,created_at,status,priority,name,phone,email,city,area,service,vehicle_type,vehicle_model,message,form_type,page_path,page_url,assigned_to,notes,follow_up_at,last_contacted_at,normalized_phone,is_duplicate,duplicate_note,duplicate_lead_count_before,notification_status'

export type LeadCursor = { id: string; created_at: string }
export type LeadRow = LeadCursor & Record<string, unknown> & {
  lead_whatsapp_jobs?: WhatsAppJob | null
}

const DAY_MS = 86_400_000

export function indiaDateTime(value: number | Date) {
  return new Date(Number(value) + 330 * 60_000).toISOString()
}

export function shiftCalendarDay(day: string, offset: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10)
}

export function startOfIndiaDay(day: string) {
  return new Date(`${day}T00:00:00+05:30`).toISOString()
}

export function isMissingTable(code: string) {
  return ['42P01', 'PGRST200', 'PGRST205'].includes(code)
}

const whatsappStatuses: Record<Exclude<WhatsAppFilter, 'all'>, WhatsAppJobStatus[]> = {
  pending: ['queued', 'processing'],
  attention: ['failed', 'review'],
  accepted: ['accepted'],
}
const searchableColumns = ['name', 'phone', 'email', 'city', 'area', 'service', 'vehicle_type', 'message', 'form_type', 'normalized_phone', 'page_path', 'page_url']

// PostgREST's OR syntax needs quoted values for punctuation. Escape LIKE
// operators separately so percent and underscore match the typed characters.
function quoteFilterValue(value: string) {
  return `"${value.replace(/[\\"]/g, '\\$&')}"`
}

function containsPattern(value: string) {
  return quoteFilterValue(`%${value.replace(/[\\%_]/g, '\\$&')}%`)
}

export function queryLeadPage(
  client: ReturnType<typeof getBrowserClient>,
  { filters, cursor, asOf, limit, count, includeWhatsApp, signal }: {
    filters: LeadFilters
    cursor: LeadCursor | null
    asOf: string
    limit: number
    count?: boolean
    includeWhatsApp?: boolean
    signal?: AbortSignal
  },
) {
  const jobFilter = filters.whatsapp === 'all' ? null : whatsappStatuses[filters.whatsapp]
  const columns = jobFilter
    ? `${LEAD_COLUMNS},lead_whatsapp_jobs!inner(lead_id,status,last_error)`
    : includeWhatsApp ? `${LEAD_COLUMNS},lead_whatsapp_jobs(lead_id,status,last_error)` : LEAD_COLUMNS
  const ascending = filters.order === 'oldest'
  let request = client.from('leads').select(columns, { count: count ? 'exact' : undefined })
    .lte('created_at', asOf)
    .order('created_at', { ascending })
    .order('id', { ascending })
    .limit(limit)

  const status = filters.view === 'new' ? 'new' : filters.status
  if (status !== 'all') request = request.eq('status', status)
  if (filters.priority !== 'all') request = request.eq('priority', filters.priority)
  if (filters.view === 'due') request = request.lte('follow_up_at', asOf).not('status', 'in', '(converted,lost,spam)')
  if (filters.duplicate !== 'all') request = request.eq('is_duplicate', filters.duplicate === 'duplicates')
  if (filters.dates.from) request = request.gte('created_at', startOfIndiaDay(filters.dates.from))
  if (filters.dates.to) request = request.lt('created_at', startOfIndiaDay(shiftCalendarDay(filters.dates.to, 1)))
  if (jobFilter) request = request.in('lead_whatsapp_jobs.status', jobFilter)

  if (filters.source === 'Unknown page') {
    request = request.or('page_path.is.null,page_path.eq.""')
      .or('page_url.is.null,page_url.eq.""')
  } else if (filters.source) {
    const path = quoteFilterValue(filters.source)
    const tail = filters.source.replace(/[\\%_]/g, '\\$&')
    const matchingUrl = [quoteFilterValue(`%://%${tail}`), quoteFilterValue(`%://%${tail}?%`), path]
    request = request.or(`page_path.eq.${path},and(or(page_path.is.null,page_path.eq.""),or(${matchingUrl.map((value) => `page_url.like.${value}`).join(',')}))`)
  }

  const term = filters.query.trim()
  if (term) {
    const pattern = containsPattern(term)
    const terms = searchableColumns.map((column) => `${column}.ilike.${pattern}`)
    const digits = /^[+\d\s().-]+$/.test(term) ? term.replace(/\D/g, '') : ''
    if (digits && digits !== term) terms.push(`normalized_phone.ilike.${containsPattern(digits)}`)
    request = request.or(terms.join(','))
  }

  if (cursor) {
    const compare = ascending ? 'gt' : 'lt'
    request = ascending ? request.gte('created_at', cursor.created_at) : request.lte('created_at', cursor.created_at)
    request = request.or(`created_at.${compare}.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.${compare}.${cursor.id})`)
  }

  if (signal) request = request.abortSignal(signal)
  return request.overrideTypes<LeadRow[], { merge: false }>()
}
