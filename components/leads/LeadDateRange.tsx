'use client'

import { useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { clsx } from 'clsx'
import { EMPTY_DATE_RANGE, indiaDateTime, shiftCalendarDay, type DateRange } from '@/lib/leads-inbox'

const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function formatDay(day: string) {
  return dayLabel.format(new Date(`${day}T00:00:00Z`))
}

function rangeLabel(range: DateRange) {
  if (!range.from && !range.to) return 'All dates'
  if (range.from === range.to) return formatDay(range.from)
  return `${formatDay(range.from)} – ${formatDay(range.to)}`
}

export function LeadDateRange({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const today = indiaDateTime(Date.now()).slice(0, 10)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [draft, setDraft] = useState(value)
  const firstDay = `${month}-01`
  const monthStart = new Date(`${firstDay}T00:00:00Z`)
  const weekdayOffset = (monthStart.getUTCDay() + 6) % 7
  const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate()
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to)
  const presets = [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: shiftCalendarDay(today, -1), to: shiftCalendarDay(today, -1) },
    { label: 'Last 7 days', from: shiftCalendarDay(today, -6), to: today },
    { label: 'Last 30 days', from: shiftCalendarDay(today, -29), to: today },
  ]

  function selectDay(day: string) {
    if (!draft.from || draft.to) setDraft({ from: day, to: '' })
    else if (day < draft.from) setDraft({ from: day, to: draft.from })
    else setDraft({ from: draft.from, to: day })
  }

  function shiftMonth(amount: number) {
    const date = new Date(monthStart)
    date.setUTCMonth(date.getUTCMonth() + amount)
    setMonth(date.toISOString().slice(0, 7))
  }

  function apply(range: DateRange) {
    if (range.from !== value.from || range.to !== value.to) onChange(range)
    dialog.current?.close()
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => {
        setDraft(value)
        setMonth((value.from || today).slice(0, 7))
        dialog.current?.showModal()
      }} className={clsx('admin-btn-secondary max-w-full', value.from && 'border-blue-500/50 text-blue-200')}>
        <CalendarDays className="h-4 w-4 shrink-0" />
        {rangeLabel(value)}
      </button>

      <dialog ref={dialog} aria-labelledby="lead-date-heading" className="w-[calc(100%-1.5rem)] max-w-lg rounded-2xl border border-[#30364a] bg-[#171a26] p-0 text-[#e2e8f0] shadow-2xl backdrop:bg-black/60">
        <form onSubmit={(event) => {
          event.preventDefault()
          if (invalid) return
          const from = draft.from || draft.to
          apply({ from, to: draft.to || from })
        }} className="space-y-5 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="lead-date-heading" className="text-lg font-semibold text-white">Lead date range</h2>
              <p className="mt-1 text-sm text-[#a2abc0]">Select a start and end date in IST.</p>
            </div>
            <button type="button" aria-label="Close calendar" className="admin-btn-secondary !p-2" onClick={() => dialog.current?.close()}><X className="h-4 w-4" /></button>
          </div>

          <div className="flex flex-wrap gap-2">
            {presets.map(({ label, from, to }) => (
              <button key={label} type="button" className={draft.from === from && draft.to === to ? 'admin-btn-primary !px-3 !py-1.5' : 'admin-btn-secondary !px-3 !py-1.5'} onClick={() => {
                setDraft({ from, to })
                setMonth(to.slice(0, 7))
              }}>{label}</button>
            ))}
          </div>

          <div className="rounded-xl border border-[#30364a] bg-[#0f111a] p-3">
            <div className="mb-3 flex items-center justify-between">
              <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)} className="admin-btn-secondary !p-2"><ChevronLeft className="h-4 w-4" /></button>
              <p className="text-sm font-semibold text-white" aria-live="polite">{monthLabel.format(monthStart)}</p>
              <button type="button" aria-label="Next month" onClick={() => shiftMonth(1)} className="admin-btn-secondary !p-2"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-[#a2abc0]">
              {WEEKDAYS.map((day) => <span key={day} className="py-1">{day}</span>)}
              {Array.from({ length: weekdayOffset }, (_, index) => <span key={`empty-${index}`} />)}
              {Array.from({ length: lastDay }, (_, index) => {
                const day = `${month}-${String(index + 1).padStart(2, '0')}`
                const endpoint = day === draft.from || day === draft.to
                const inside = day > draft.from && day < draft.to
                return (
                  <button key={day} type="button" aria-label={formatDay(day)} aria-pressed={endpoint || inside} onClick={() => selectDay(day)}
                    className={clsx('h-9 rounded-md text-sm font-medium', endpoint ? 'bg-blue-600 text-white' : inside ? 'bg-blue-500/20 text-blue-100' : 'text-[#d1d7e5] hover:bg-[#24293b]', day === today && !endpoint && 'ring-1 ring-inset ring-blue-400/50')}>
                    {index + 1}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0 text-xs font-semibold text-[#a2abc0]">From
              <input type="date" max="9999-12-30" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} className="admin-input mt-1 [color-scheme:dark]" />
            </label>
            <label className="min-w-0 text-xs font-semibold text-[#a2abc0]">To
              <input type="date" max="9999-12-30" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} className="admin-input mt-1 [color-scheme:dark]" />
            </label>
          </div>
          {invalid && <p role="alert" className="text-sm text-amber-200">The end date must be on or after the start date.</p>}

          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className="admin-btn-secondary" onClick={() => apply(EMPTY_DATE_RANGE)}>All dates</button>
            <button type="submit" className="admin-btn-primary" disabled={invalid}>Apply dates</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
