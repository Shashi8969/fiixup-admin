'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { createBrandPage } from '@/lib/brand-page-actions'

function slugFor(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function CreateBrandForm() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [urlSlug, setUrlSlug] = useState('')
  const [vehicleType, setVehicleType] = useState('car')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slug = urlSlug || slugFor(name)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await createBrandPage({ brandName: name, slug, vehicleType })
      if (result.success) router.push(`/brands/${result.slug}`)
      else setError(result.error)
    } catch {
      setError('Fiixup could not create this page. Reload the brand list before retrying.')
    } finally {
      setBusy(false)
    }
  }

  return <details className="admin-card p-4">
    <summary className="cursor-pointer font-semibold text-white"><Plus className="mr-1 inline h-4 w-4" aria-hidden="true" /> New brand page</summary>
    <form className="mt-4 space-y-4" onSubmit={submit}>
      <p className="text-sm text-slate-400">The new page starts unpublished. Use the name from the service catalog to connect existing service cards.</p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1"><span className="admin-label">Vehicle brand name</span>
          <input className="admin-input" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="space-y-1"><span className="admin-label">URL slug</span>
          <input className="admin-input" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(event) => setUrlSlug(event.target.value)} /></label>
        <label className="space-y-1"><span className="admin-label">Vehicle type</span>
          <select className="admin-input" value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}><option value="car">Car</option><option value="bike">Bike</option></select></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="submit" className="admin-btn-primary disabled:opacity-50" disabled={busy}>{busy ? 'Creating…' : 'Create unpublished page'}</button>
    </form>
  </details>
}
