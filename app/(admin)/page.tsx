'use client'
// app/(admin)/page.tsx — Executive SEO, Media & AI Command Dashboard

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getBrowserClient } from '@/lib/supabase'
import {
  Activity, AlertTriangle, ArrowRight, Database, FileText, Globe,
  Image as ImageIcon, Inbox, Layers, MapPin, Package, RouteOff,
  Settings, Sparkles, Wand2, Zap,
} from 'lucide-react'
import { clsx } from 'clsx'

type DashStats = {
  cities: number
  areas: number
  ls: number
  csp: number
  posts: number
  draftPosts: number
  services: number
  mediaTotal: number
  mediaMissingAlt: number
  mediaLegacy: number
  brokenOpen: number
  leads: number
  seoPages: number
}

const EMPTY: DashStats = {
  cities: 0, areas: 0, ls: 0, csp: 0, posts: 0, draftPosts: 0,
  services: 0, mediaTotal: 0, mediaMissingAlt: 0, mediaLegacy: 0,
  brokenOpen: 0, leads: 0, seoPages: 0,
}

const STUDIOS = [
  { href: '/seo-studio', icon: Wand2, title: 'Unified SEO Studio', desc: 'Inline-edit meta titles, descriptions, keywords & OG images across every page in one screen with live Google preview + AI.', accent: 'text-blue-400 bg-blue-500/10' },
  { href: '/ai-studio', icon: Sparkles, title: 'AI Writer & Service Builder', desc: 'Draft SEO-ready blog posts & service pages with Fiixup pricing/warranty guardrails + live policy scanner.', accent: 'text-amber-300 bg-amber-500/10' },
  { href: '/media?tab=seo', icon: ImageIcon, title: 'Central Image SEO Hub', desc: 'Edit Alt/Title/Caption once & auto-sync across Blogs, Services, Cities, Areas & Gallery. Auto-compress WebP/AVIF.', accent: 'text-emerald-400 bg-emerald-500/10' },
  { href: '/posts', icon: FileText, title: 'Blog Audit & Split Editor', desc: '0–100 audit scores, quick-edit slide-over, AI-cliché check & live split-pane preview while writing.', accent: 'text-purple-300 bg-purple-500/10' },
  { href: '/services', icon: Package, title: 'Visual Service Builder', desc: 'Visual pricing rows, features checklist, benefit cards & brand picker — no more raw JSON editing.', accent: 'text-cyan-300 bg-cyan-500/10' },
  { href: '/site-health', icon: Activity, title: 'Site Health & 404 Monitor', desc: 'RankMath-style scores, broken links, redirects & CMS integrity in one dashboard.', accent: 'text-rose-300 bg-rose-500/10' },
]

export default function DashboardPage() {
  const [stats, setStats] = useState<DashStats>(EMPTY)

  useEffect(() => {
    const sb = getBrowserClient()
    Promise.all([
      sb.from('cities').select('id', { count: 'exact', head: true }),
      sb.from('areas').select('id', { count: 'exact', head: true }).eq('is_active', true),
      sb.from('location_services').select('id', { count: 'exact', head: true }).eq('is_active', true),
      sb.from('city_service_pages').select('id', { count: 'exact', head: true }).eq('is_active', true),
      sb.from('posts').select('id,status'),
      sb.from('services').select('id', { count: 'exact', head: true }),
      sb.from('media_library').select('id,alt_text,mime_type'),
      sb.from('broken_links').select('id', { count: 'exact', head: true }).eq('is_resolved', false),
      sb.from('leads').select('id', { count: 'exact', head: true }),
      sb.from('seo_pages').select('id', { count: 'exact', head: true }).eq('is_active', true),
    ]).then(([cities, areas, ls, csp, posts, services, media, broken, leads, seoPages]) => {
      const postRows = posts.data ?? []
      const mediaRows = media.data ?? []
      setStats({
        cities: cities.count ?? 0,
        areas: areas.count ?? 0,
        ls: ls.count ?? 0,
        csp: csp.count ?? 0,
        posts: postRows.length,
        draftPosts: postRows.filter((p) => p.status && p.status !== 'published').length,
        services: services.count ?? 0,
        mediaTotal: mediaRows.length,
        mediaMissingAlt: mediaRows.filter((m) => !String(m.alt_text ?? '').trim()).length,
        mediaLegacy: mediaRows.filter((m) => !['image/webp', 'image/avif', 'image/svg+xml'].includes(String(m.mime_type ?? ''))).length,
        brokenOpen: broken.count ?? 0,
        leads: leads.count ?? 0,
        seoPages: seoPages.count ?? 0,
      })
    }).catch(() => undefined)
  }, [])

  const actionItems = [
    stats.mediaMissingAlt > 0 && { label: `${stats.mediaMissingAlt} images missing Alt text`, href: '/media?tab=seo', tone: 'warn' as const, icon: ImageIcon },
    stats.mediaLegacy > 0 && { label: `${stats.mediaLegacy} legacy JPEG/PNG image(s) to convert`, href: '/media?tab=optimize', tone: 'warn' as const, icon: Zap },
    stats.brokenOpen > 0 && { label: `${stats.brokenOpen} unresolved 404 / broken link(s)`, href: '/site-health?tab=broken-links', tone: 'danger' as const, icon: RouteOff },
    stats.draftPosts > 0 && { label: `${stats.draftPosts} draft/scheduled blog post(s)`, href: '/posts', tone: 'info' as const, icon: FileText },
  ].filter(Boolean) as Array<{ label: string; href: string; tone: 'warn' | 'danger' | 'info'; icon: typeof AlertTriangle }>

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title flex items-center gap-2">
            <Database className="w-6 h-6 text-blue-400" /> Fiixup Command Center
          </h1>
          <p className="text-sm text-[#94a3b8] mt-1">
            All SEO, Image Optimization, AI Writing, Blog Audits &amp; Visual Page Controls in one place. Press <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-[#1a1d27] border border-[#2a2d3e]">Ctrl+K</kbd> anytime.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/seo-studio" className="admin-btn-secondary text-xs"><Wand2 className="w-3.5 h-3.5" /> Open SEO Studio</Link>
          <Link href="/ai-studio" className="admin-btn-primary text-xs"><Sparkles className="w-3.5 h-3.5" /> New AI Draft</Link>
        </div>
      </div>

      {/* Live Action Queue */}
      {actionItems.length > 0 && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {actionItems.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.label}
                href={item.href}
                className={clsx(
                  'rounded-xl border p-3.5 flex items-center gap-3 transition-colors',
                  item.tone === 'danger' ? 'bg-red-500/5 border-red-500/30 hover:bg-red-500/10 text-red-300'
                    : item.tone === 'warn' ? 'bg-amber-500/5 border-amber-500/30 hover:bg-amber-500/10 text-amber-200'
                      : 'bg-blue-500/5 border-blue-500/30 hover:bg-blue-500/10 text-blue-200',
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold flex-1">{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
              </Link>
            )
          })}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {[
          { label: 'Active SEO URLs', value: stats.seoPages, icon: Globe, href: '/seo-studio' },
          { label: 'Cities', value: stats.cities, icon: MapPin, href: '/cities' },
          { label: 'Areas', value: stats.areas, icon: MapPin, href: '/areas' },
          { label: 'Location Svcs', value: stats.ls, icon: Settings, href: '/location-services' },
          { label: 'Category Pages', value: stats.csp, icon: Layers, href: '/city-service-pages' },
          { label: 'Blog Posts', value: stats.posts, icon: FileText, href: '/posts' },
          { label: 'Services', value: stats.services, icon: Package, href: '/services' },
          { label: 'Leads', value: stats.leads, icon: Inbox, href: '/leads' },
        ].map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="admin-card p-3.5 text-center hover:border-blue-500/40 transition-colors">
            <Icon className="w-4 h-4 text-blue-400 mx-auto mb-1.5" />
            <p className="text-xl font-extrabold text-white">{value}</p>
            <p className="text-[11px] text-[#6b7280] mt-0.5 truncate">{label}</p>
          </Link>
        ))}
      </div>

      {/* Power Studios */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {STUDIOS.map(({ href, icon: Icon, title, desc, accent }) => (
          <Link key={href} href={href} className="admin-card p-5 flex items-start gap-4 hover:border-blue-500/40 transition-all group">
            <div className={clsx('p-2.5 rounded-xl flex-shrink-0', accent)}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[#e2e8f0] group-hover:text-white transition-colors">{title}</p>
              <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">{desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#4b5563] group-hover:text-blue-400 flex-shrink-0 mt-0.5" />
          </Link>
        ))}
      </div>
    </div>
  )
}
