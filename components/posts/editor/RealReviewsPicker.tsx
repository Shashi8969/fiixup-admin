'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Search, Star, X } from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'

export type PickedReview = {
  id: string
  name: string
  area: string
  vehicle: string
  rating: number
  body: string
  source: string
  table: 'city_testimonials' | 'ls_testimonials' | 'service_testimonials'
}

export function RealReviewsPicker({
  onInsert,
  onClose,
}: {
  onInsert: (reviews: PickedReview[]) => void
  onClose: () => void
}) {
  const [reviews, setReviews] = useState<PickedReview[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    let active = true
    ;(async () => {
      const sb = getBrowserClient()
      const [cityRes, lsRes, svcRes] = await Promise.all([
        sb.from('city_testimonials').select('id,name,area,vehicle,rating,body,source,verified').eq('verified', true).limit(60),
        sb.from('ls_testimonials').select('id,name,area,vehicle,rating,body,source,verified').eq('verified', true).limit(80),
        sb.from('service_testimonials').select('id,name,location,vehicle,rating,body,source,verified').eq('verified', true).limit(60),
      ])
      if (!active) return
      const merged: PickedReview[] = [
        ...(cityRes.data ?? []).map((r) => ({
          id: `city-${r.id}`, name: r.name ?? '', area: r.area ?? '', vehicle: r.vehicle ?? '',
          rating: Number(r.rating) || 5, body: r.body ?? '', source: r.source ?? 'manual', table: 'city_testimonials' as const,
        })),
        ...(lsRes.data ?? []).map((r) => ({
          id: `ls-${r.id}`, name: r.name ?? '', area: r.area ?? '', vehicle: r.vehicle ?? '',
          rating: Number(r.rating) || 5, body: r.body ?? '', source: r.source ?? 'manual', table: 'ls_testimonials' as const,
        })),
        ...(svcRes.data ?? []).map((r) => ({
          id: `svc-${r.id}`, name: r.name ?? '', area: r.location ?? '', vehicle: r.vehicle ?? '',
          rating: Number(r.rating) || 5, body: r.body ?? '', source: r.source ?? 'manual', table: 'service_testimonials' as const,
        })),
      ].filter((r) => r.name && r.body)
      setReviews(merged)
      setLoading(false)
    })()
    return () => { active = false }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return reviews
    return reviews.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.area.toLowerCase().includes(q) ||
      r.body.toLowerCase().includes(q)
    )
  }, [reviews, query])

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  return (
    <div className="admin-card p-4 border border-blue-500/40 bg-[#141722] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-white flex items-center gap-1.5">
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            Pick Real Verified Feedback
          </p>
          <p className="text-xs text-[#94a3b8]">Pulled live from city, location-service &amp; service testimonials.</p>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#232637]" aria-label="Close feedback picker">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search city (Mumbai, Bangalore…), name, or keyword…"
          className="admin-input pl-9"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-blue-400" /></div>
      ) : (
        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {filtered.length === 0 && <p className="text-xs text-[#94a3b8] py-4 text-center">No matching verified reviews.</p>}
          {filtered.map((r) => {
            const isSel = selected.has(r.id)
            return (
              <button
                type="button"
                key={r.id}
                onClick={() => toggle(r.id)}
                className={`w-full text-left rounded-xl border p-3 transition-colors flex items-start gap-3 ${
                  isSel ? 'border-blue-500 bg-blue-500/10' : 'border-[#2a2d3e] bg-[#0f1117] hover:border-blue-500/40'
                }`}
              >
                <span className={`mt-0.5 w-4 h-4 rounded border shrink-0 flex items-center justify-center ${
                  isSel ? 'bg-blue-600 border-blue-500 text-white' : 'border-[#475569]'
                }`}>
                  {isSel && <Check className="w-3 h-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">{r.name}</span>
                    {r.area && <span className="text-[11px] text-blue-300">{r.area}</span>}
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {r.source === 'Google' ? 'Google' : 'Verified'} · {r.rating}★
                    </span>
                  </div>
                  <p className="text-xs text-[#cbd5e1] mt-1 line-clamp-2">&ldquo;{r.body}&rdquo;</p>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-[#2a2d3e]">
        <span className="text-xs text-[#94a3b8]">{selected.size} selected</span>
        <button
          type="button"
          disabled={selected.size === 0}
          onClick={() => onInsert(reviews.filter((r) => selected.has(r.id)))}
          className="admin-btn-primary text-xs disabled:opacity-40"
        >
          Insert {selected.size || ''} review{selected.size === 1 ? '' : 's'}
        </button>
      </div>
    </div>
  )
}
