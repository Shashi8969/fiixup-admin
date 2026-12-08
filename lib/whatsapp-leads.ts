export type WhatsAppJobStatus = 'queued' | 'processing' | 'accepted' | 'failed' | 'review' | 'skipped'

export type WhatsAppJob = {
  lead_id: string
  status: WhatsAppJobStatus
  last_error: string | null
}

export const WHATSAPP_STATUS_LABELS: Record<WhatsAppJobStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  accepted: 'Accepted by WhatsApp',
  failed: 'Failed',
  review: 'Needs review',
  skipped: 'Skipped',
}

export function whatsappNumber(phone: string) {
  const value = phone.trim()
  if (!/^\+?[\d\s().-]+$/.test(value)) return ''

  const digits = value.replace(/\D/g, '')
  if (value.startsWith('+') || digits.startsWith('00')) {
    const international = digits.replace(/^00/, '')
    return /^[1-9]\d{7,14}$/.test(international) ? international : ''
  }

  const indianMobile = digits.replace(/^(?:91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(indianMobile) ? `91${indianMobile}` : ''
}
