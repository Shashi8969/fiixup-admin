'use client'
// components/ui/AdminLayout.tsx
// Grouped sidebar + topbar quick-studio pills + global Ctrl+K Command Palette.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { getBrowserClient } from '@/lib/supabase'
import { CommandPalette } from '@/components/ui/CommandPalette'
import {
  Wrench, LayoutDashboard, MapPin, Settings,
  FileText, Package, Layers, LogOut,
  Menu, ChevronRight, Globe, Image,
  Route, Star, Activity, HelpCircle, Navigation, SlidersHorizontal, Link2, Home, Inbox,
  Award, Images, Users, Building2, Car, IndianRupee, PhoneCall,
  Sparkles, Wand2, Search,
} from 'lucide-react'
import { clsx } from 'clsx'

type NavItemDef = { href: string; icon: typeof Home; label: string; badge?: string }
type NavGroup = { heading: string; items: NavItemDef[] }

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Command Studio',
    items: [
      { href: '/',           icon: LayoutDashboard, label: 'Dashboard' },
      { href: '/seo-studio', icon: Wand2,           label: 'SEO Studio', badge: '1-Page' },
      { href: '/ai-studio',  icon: Sparkles,        label: 'AI Studio',  badge: 'AI' },
    ],
  },
  {
    heading: 'Content & Pages',
    items: [
      { href: '/homepage',             icon: Home,      label: 'Homepage' },
      { href: '/page-builder',         icon: Layers,    label: 'Page Builder' },
      { href: '/posts',                icon: FileText,  label: 'Blog Posts' },
      { href: '/services',             icon: Package,   label: 'Services' },
      { href: '/cities',               icon: MapPin,    label: 'Cities' },
      { href: '/areas',                icon: Building2, label: 'Areas' },
      { href: '/location-services',    icon: Settings,  label: 'Location Services' },
      { href: '/city-service-pages',   icon: Layers,    label: 'Category Pages' },
      { href: '/global-service-pages', icon: Globe,     label: 'Global Pages' },
      { href: '/brands',               icon: Car,       label: 'Brand Pages' },
    ],
  },
  {
    heading: 'Media & Libraries',
    items: [
      { href: '/media',        icon: Image,       label: 'Media & Image SEO' },
      { href: '/gallery',      icon: Images,      label: 'Gallery' },
      { href: '/brand-logos',  icon: Award,       label: 'Brand Logos' },
      { href: '/reviews',      icon: Star,        label: 'Review Library' },
      { href: '/faq-library',  icon: HelpCircle,  label: 'FAQ Library' },
      { href: '/price-table',  icon: IndianRupee, label: 'Price Table' },
      { href: '/team',         icon: Users,       label: 'Our Team' },
    ],
  },
  {
    heading: 'SEO & Operations',
    items: [
      { href: '/site-health',    icon: Activity,          label: 'Site Health' },
      { href: '/internal-links', icon: Link2,             label: 'Internal Links' },
      { href: '/navigation',     icon: Navigation,        label: 'Navigation' },
      { href: '/redirects',      icon: Route,             label: 'Redirects' },
      { href: '/leads',          icon: Inbox,             label: 'Leads' },
      { href: '/cta-settings',   icon: PhoneCall,         label: 'Floating Buttons' },
      { href: '/settings',       icon: SlidersHorizontal, label: 'Site Settings' },
    ],
  },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleLogout = async () => {
    const sb = getBrowserClient()
    await sb.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const NavItem = ({ href, icon: Icon, label, badge }: NavItemDef) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href))
    return (
      <Link
        href={href}
        onClick={() => setOpen(false)}
        className={clsx(
          'flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all',
          active
            ? 'bg-blue-600/15 text-blue-400 border border-blue-600/20'
            : 'text-[#94a3b8] hover:text-white hover:bg-[#2a2d3e]',
        )}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="truncate">{label}</span>
        {badge && !active && (
          <span className={clsx(
            'ml-auto text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full',
            badge === 'AI' ? 'bg-amber-500/15 text-amber-300' : 'bg-blue-500/15 text-blue-300',
          )}>
            {badge}
          </span>
        )}
        {active && <ChevronRight className="w-3 h-3 ml-auto text-blue-400" />}
      </Link>
    )
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-4 border-b border-[#2a2d3e]">
        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
          <Wrench className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="font-bold text-white text-sm leading-none">Fiixup</p>
          <p className="text-[#6b7280] text-[11px] mt-0.5">SEO &amp; AI Studio</p>
        </div>
      </div>

      <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-0.5">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              {group.heading}
            </p>
            {group.items.map((item) => <NavItem key={item.href} {...item} />)}
          </div>
        ))}
      </nav>

      <div className="px-2.5 py-3 border-t border-[#2a2d3e] space-y-1">
        <a
          href="https://fiixup.in"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[#94a3b8] hover:text-white hover:bg-[#2a2d3e] transition-all"
        >
          <Globe className="w-4 h-4" />
          View Live Site
        </a>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[#94a3b8] hover:text-red-400 hover:bg-red-400/10 transition-all"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen bg-[#0f1117] overflow-hidden">
      <aside className="hidden lg:flex flex-col w-60 bg-[#1a1d27] border-r border-[#2a2d3e] flex-shrink-0">
        <SidebarContent />
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative flex flex-col w-60 h-full bg-[#1a1d27] border-r border-[#2a2d3e]">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 border-b border-[#2a2d3e] bg-[#1a1d27] flex items-center px-4 gap-3 flex-shrink-0">
          <button onClick={() => setOpen(true)} className="lg:hidden text-[#94a3b8] hover:text-white">
            <Menu className="w-5 h-5" />
          </button>

          {/* Global Ctrl+K Command Palette trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0f1117] border border-[#2a2d3e] hover:border-blue-500/50 text-xs text-[#94a3b8] transition-colors min-w-[180px] sm:min-w-[260px]"
          >
            <Search className="w-3.5 h-3.5 text-[#6b7280]" />
            <span className="truncate">Quick jump…</span>
            <kbd className="ml-auto hidden sm:inline text-[10px] px-1.5 py-0.5 rounded bg-[#1a1d27] border border-[#2a2d3e] text-[#6b7280]">
              Ctrl K
            </kbd>
          </button>

          <div className="hidden md:flex items-center gap-1.5 ml-2">
            <Link href="/seo-studio" className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 font-medium transition-colors flex items-center gap-1.5">
              <Wand2 className="w-3 h-3" /> SEO Studio
            </Link>
            <Link href="/ai-studio" className="text-xs px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-medium transition-colors flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" /> AI Studio
            </Link>
            <Link href="/media?tab=seo" className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-medium transition-colors flex items-center gap-1.5">
              <Image className="w-3 h-3" /> Image SEO
            </Link>
          </div>

          <div className="flex-1" />
          <div className="flex items-center gap-2 text-xs text-[#6b7280]">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="hidden sm:inline">admin.fiixup.in</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
