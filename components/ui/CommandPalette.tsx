'use client'
// components/ui/CommandPalette.tsx
// Global Ctrl+K / Cmd+K quick switcher — jump to any admin page, post, service, city, or quick action.

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  FileText, Image, Layers, LayoutDashboard, MapPin, Package, Search,
  Sparkles, Wand2, X, Activity, IndianRupee, Route, Settings, Inbox,
} from 'lucide-react'
import { getBrowserClient } from '@/lib/supabase'

type PaletteItem = {
  id: string
  group: string
  label: string
  sub?: string
  href: string
  icon: typeof Search
}

const STATIC_ITEMS: PaletteItem[] = [
  { id: 'dash', group: 'Studios', label: 'Dashboard', sub: 'Executive KPIs & shortcuts', href: '/', icon: LayoutDashboard },
  { id: 'seo', group: 'Studios', label: 'SEO Studio', sub: 'Edit all meta tags in one page', href: '/seo-studio', icon: Wand2 },
  { id: 'ai', group: 'Studios', label: 'AI Studio', sub: 'Blog writer, Service builder & Guardrails', href: '/ai-studio', icon: Sparkles },
  { id: 'media-seo', group: 'Studios', label: 'Media & Image SEO Hub', sub: 'Bulk Alt text, Sync, WebP/AVIF & Sitemap', href: '/media?tab=seo', icon: Image },
  { id: 'media-opt', group: 'Studios', label: 'Batch Image Optimizer', sub: 'Convert legacy images to WebP/AVIF', href: '/media?tab=optimize', icon: Image },
  { id: 'posts', group: 'Content', label: 'Blog Posts & Audit', sub: 'Audit scores, quick edit & writer', href: '/posts', icon: FileText },
  { id: 'services', group: 'Content', label: 'Services Builder', sub: 'Visual pricing, features & FAQs', href: '/services', icon: Package },
  { id: 'cities', group: 'Content', label: 'Cities', href: '/cities', icon: MapPin },
  { id: 'areas', group: 'Content', label: 'Areas', href: '/areas', icon: MapPin },
  { id: 'ls', group: 'Content', label: 'Location Services', href: '/location-services', icon: Layers },
  { id: 'csp', group: 'Content', label: 'Category Pages', href: '/city-service-pages', icon: Layers },
  { id: 'price', group: 'Libraries', label: 'Price Table', href: '/price-table', icon: IndianRupee },
  { id: 'health', group: 'Operations', label: 'Site Health', sub: 'SEO scores, 404s & CMS audit', href: '/site-health', icon: Activity },
  { id: 'redirects', group: 'Operations', label: 'Redirects', href: '/redirects', icon: Route },
  { id: 'leads', group: 'Operations', label: 'Leads Inbox', href: '/leads', icon: Inbox },
  { id: 'settings', group: 'Operations', label: 'Site Settings', href: '/settings', icon: Settings },
]

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [dynamicItems, setDynamicItems] = useState<PaletteItem[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!open || loaded) return
    const sb = getBrowserClient()
    Promise.all([
      sb.from('posts').select('slug,title,status').order('created_at', { ascending: false }).limit(60),
      sb.from('services').select('slug,title,short_title,category').limit(60),
      sb.from('cities').select('slug,name').limit(20),
    ]).then(([posts, services, cities]) => {
      const next: PaletteItem[] = []
      for (const p of posts.data ?? []) {
        next.push({ id: `post-${p.slug}`, group: 'Blog Posts', label: String(p.title || p.slug), sub: `/blog/${p.slug} · ${p.status ?? 'published'}`, href: `/posts/${p.slug}`, icon: FileText })
      }
      for (const s of services.data ?? []) {
        next.push({ id: `svc-${s.slug}`, group: 'Services', label: String(s.short_title || s.title || s.slug), sub: `/services/${s.slug} · ${s.category}`, href: `/services/${s.slug}`, icon: Package })
      }
      for (const c of cities.data ?? []) {
        next.push({ id: `city-${c.slug}`, group: 'Cities', label: String(c.name || c.slug), sub: `/${c.slug}`, href: `/cities/${c.slug}`, icon: MapPin })
      }
      setDynamicItems(next)
      setLoaded(true)
    })
  }, [open, loaded])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool = [...STATIC_ITEMS, ...dynamicItems]
    if (!q) return STATIC_ITEMS
    return pool.filter((item) => `${item.label} ${item.sub ?? ''} ${item.group}`.toLowerCase().includes(q)).slice(0, 20)
  }, [query, dynamicItems])

  if (!open) return null

  const go = (href: string) => {
    onClose()
    router.push(href)
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4" onClick={onClose}>
      <div
        className="w-full max-w-xl bg-[#111827] border border-[#2a2d3e] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#2a2d3e]">
          <Search className="w-4 h-4 text-blue-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              if (e.key === 'Enter' && filtered[0]) go(filtered[0].href)
            }}
            placeholder="Jump to SEO Studio, AI Studio, any blog post, service, or city…"
            className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#6b7280]"
          />
          <button type="button" onClick={onClose} className="text-[#6b7280] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {filtered.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.href)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-[#1e2535] transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#e2e8f0] truncate">{item.label}</p>
                  {item.sub && <p className="text-[11px] text-[#6b7280] truncate">{item.sub}</p>}
                </div>
                <span className="text-[10px] text-[#6b7280] bg-[#1a1d27] px-2 py-0.5 rounded-full shrink-0">
                  {item.group}
                </span>
              </button>
            )
          })}
          {filtered.length === 0 && (
            <p className="text-center text-sm text-[#6b7280] py-8">No matching pages found.</p>
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#2a2d3e] flex items-center justify-between text-[11px] text-[#6b7280]">
          <span>Press Enter to open first result</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  )
}
