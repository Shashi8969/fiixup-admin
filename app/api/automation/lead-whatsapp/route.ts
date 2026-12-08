import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getServiceClient } from '@/lib/supabase'
import { whatsappNumber } from '@/lib/whatsapp-leads'
import type { WhatsAppJobStatus } from '@/lib/whatsapp-leads'
import { readWhatsAppConfig } from '@/lib/whatsapp-config'

export const runtime = 'nodejs'
export const maxDuration = 30

type ClaimedJob = { lead_id: string; attempts: number; phone: string | null }
type Outcome = {
  status: Exclude<WhatsAppJobStatus, 'processing'>
  last_error: string | null
  provider_message_id?: string
  next_attempt_at?: string
}

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

async function sendAcknowledgement(job: ClaimedJob, config: NonNullable<ReturnType<typeof readWhatsAppConfig>['config']>): Promise<Outcome> {
  if (!job.phone) return { status: 'skipped', last_error: 'Phone or consent is missing, or the lead was marked as spam.' }
  const to = whatsappNumber(job.phone)
  if (!to) return { status: 'skipped', last_error: 'The lead does not have a valid WhatsApp number.' }

  try {
    const response = await fetch(`${config.phoneEndpoint}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: config.template }),
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    })
    const body = await response.json().catch(() => null)
    const messageId = body?.messages?.[0]?.id
    if (response.ok && typeof messageId === 'string' && messageId.length > 0) {
      return { status: 'accepted', last_error: null, provider_message_id: messageId }
    }

    const code = typeof body?.error?.code === 'number' ? `, code ${body.error.code}` : ''
    const lastError = `WhatsApp API returned HTTP ${response.status}${code}.`
    if (response.status === 429 && job.attempts < 3) {
      return {
        status: 'queued',
        last_error: lastError,
        next_attempt_at: new Date(Date.now() + job.attempts * 60_000).toISOString(),
      }
    }
    if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      return { status: 'failed', last_error: lastError }
    }
    return { status: 'review', last_error: `${lastError} Check with WhatsApp before resending.` }
  } catch {
    return { status: 'review', last_error: 'WhatsApp did not confirm the request. Check with WhatsApp before resending.' }
  }
}

export async function POST(request: Request) {
  const secret = process.env.LEAD_WHATSAPP_WORKER_SECRET
  const authorization = request.headers.get('authorization') ?? ''
  if (!secret || !timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { config } = readWhatsAppConfig()
  if (!config || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return NextResponse.json({ error: 'WhatsApp automation is not configured' }, { status: 503 })
  }

  const sb = getServiceClient()
  const { data, error } = await sb.rpc('claim_lead_whatsapp_jobs')
  if (error) {
    console.error('Could not claim WhatsApp jobs', error.code)
    return NextResponse.json({ error: 'Could not claim WhatsApp jobs' }, { status: 500 })
  }

  const jobs = (data ?? []) as ClaimedJob[]
  const results = await Promise.all(jobs.map(async (job) => {
    const outcome = await sendAcknowledgement(job, config)
    const { data: saved, error: updateError } = await sb
      .from('lead_whatsapp_jobs')
      .update({ ...outcome, updated_at: new Date().toISOString() })
      .eq('lead_id', job.lead_id)
      .eq('attempts', job.attempts)
      .eq('status', 'processing')
      .select('lead_id')
      .maybeSingle()

    return !updateError && Boolean(saved)
  }))

  const failedToRecord = results.filter((saved) => !saved).length
  if (failedToRecord) {
    console.error('Could not record WhatsApp job results', failedToRecord)
    return NextResponse.json({ processed: jobs.length, failedToRecord }, { status: 500 })
  }
  return NextResponse.json({ processed: jobs.length })
}
