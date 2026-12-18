import Link from 'next/link'
import { LocationVisualBuilder } from '@/components/location-services/editor/LocationVisualBuilder'
import { LOCATION_SHARED_DESIGN, readSharedLocationLayout, writeLocationLayout } from '@/lib/locationServiceBuilder'
import { getServerClient } from '@/lib/supabase-server'

export default async function LocationSharedDesignPage() {
  const db = await getServerClient()
  const { data, error } = await db.from('site_settings').select('value, updated_at').eq('key', LOCATION_SHARED_DESIGN).maybeSingle()
  if (error) throw new Error('The shared location service design could not be loaded.')
  const row = { page_layout: writeLocationLayout(readSharedLocationLayout(data?.value)), updated_at: data?.updated_at ?? null }

  return <div className="space-y-5">
    <div className="flex items-start gap-3">
      <Link href="/location-services" className="admin-btn-secondary">Back</Link>
      <div>
        <h1 className="admin-page-title">Shared design</h1>
        <p className="mt-1 text-sm text-slate-400">Set the default styling and copy for location service pages that use this design. Each page can override individual settings.</p>
      </div>
    </div>
    <LocationVisualBuilder row={row} path="/bangalore/bike-service-near-me" shared />
  </div>
}
