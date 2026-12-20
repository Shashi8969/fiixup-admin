import { getServiceClient } from './supabase'
import { getServerClient } from './supabase-server'

export const adminAccessError = { success: false, error: 'An administrator session is required.' } as const

export async function isCmsAdmin() {
  const sb = await getServerClient()
  const { data: { user }, error: authError } = await sb.auth.getUser()
  if (authError || !user || user.is_anonymous) return false

  const { data, error } = await sb.rpc('is_fiixup_admin')
  return !error && data === true
}

export async function getCmsAdminClient() {
  return (await isCmsAdmin()) ? getServiceClient() : null
}
