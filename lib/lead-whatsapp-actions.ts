'use server'

import { getServerClient } from './supabase-server'
import { readWhatsAppConfig } from './whatsapp-config'

export type LeadWhatsAppSetup = {
  pending: string[]
  queue: 'available' | 'missing' | 'error'
  verification: 'unchecked' | 'verified' | 'rejected' | 'unavailable'
}

export async function checkLeadWhatsAppSetup(verify: boolean): Promise<LeadWhatsAppSetup | null> {
  const client = await getServerClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user || user.is_anonymous) return null

  const { sender, pending } = readWhatsAppConfig()
  if (!process.env.LEAD_WHATSAPP_WORKER_SECRET) pending.push('LEAD_WHATSAPP_WORKER_SECRET')
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) pending.push('SUPABASE_SERVICE_ROLE_KEY')

  const { error } = await client.from('lead_whatsapp_jobs').select('lead_id').limit(1)
  const queue = !error ? 'available' : ['42P01', 'PGRST205'].includes(error.code) ? 'missing' : 'error'
  const status: LeadWhatsAppSetup = { pending, queue, verification: 'unchecked' }
  if (!verify || !sender) return status

  // Lead RLS controls access to the diagnostic call using the business token.
  const { data: leads } = await client.from('leads').select('id').limit(1)
  if (!leads?.length) return { ...status, verification: 'unavailable' }

  try {
    const response = await fetch(`${sender.phoneEndpoint}?fields=id`, {
      headers: { Authorization: `Bearer ${sender.token}` },
      signal: AbortSignal.timeout(6_000),
      cache: 'no-store',
      redirect: 'error',
    })
    if (!response.ok) {
      return { ...status, verification: response.status === 429 || response.status >= 500 ? 'unavailable' : 'rejected' }
    }
    const number = await response.json()
    return { ...status, verification: number?.id === sender.phoneId ? 'verified' : 'rejected' }
  } catch {
    return { ...status, verification: 'unavailable' }
  }
}
