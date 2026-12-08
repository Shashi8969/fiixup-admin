'use client'

import { useState } from 'react'
import { ExternalLink, Loader2, MessageCircle } from 'lucide-react'
import type { LeadWhatsAppSetup } from '@/lib/lead-whatsapp-actions'
import { whatsappNumber } from '@/lib/whatsapp-leads'

const MESSAGES = {
  acknowledgement: "Hi, this is Fiixup. We've received your service enquiry. Our team will contact you shortly.",
  followUp: 'Hi, this is Fiixup. Are you still interested in help with your service request? Please let us know a convenient time to call.',
}

export function LeadWhatsAppPanel({ setup, loading, error, onCheck }: {
  setup: LeadWhatsAppSetup | null
  loading: boolean
  error: string
  onCheck: () => void
}) {
  const verificationText = setup?.verification === 'verified'
    ? 'Meta verified the sender number.'
    : setup?.verification === 'rejected' ? 'Meta rejected the check. Confirm the token, permissions and sender phone number ID.'
    : setup?.verification === 'unavailable' ? 'Could not verify the sender now. Check lead access and try again.'
    : ''

  return (
    <section aria-labelledby="lead-whatsapp-heading" className="admin-card space-y-4 border-emerald-500/20 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="lead-whatsapp-heading" className="flex items-center gap-2 font-semibold text-white">
            <MessageCircle className="h-5 w-5 text-emerald-300" /> WhatsApp for leads
          </h2>
          <p className="mt-1 text-sm text-[#a2abc0]">Select a lead below to open a chat with a prepared reply.</p>
        </div>
        <a className="admin-btn-secondary" href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">
          WhatsApp Web <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      <div className="rounded-xl border border-[#30364a] bg-[#10131d] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Automatic acknowledgement</h3>
            <p role="status" className="mt-1 text-sm text-[#a2abc0]">
              {loading ? 'Checking setup…' : error || (setup?.pending.length ? 'Server configuration is pending.' : setup ? 'Server configuration is present.' : 'Check your Meta and Supabase setup.')}
            </p>
            {verificationText && <p className="mt-1 text-sm text-[#a2abc0]">{verificationText}</p>}
          </div>
          <button type="button" onClick={onCheck} disabled={loading} className="admin-btn-secondary">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Check connection
          </button>
        </div>

        {setup && (
          <details className="mt-3 text-sm text-[#a2abc0]">
            <summary className="cursor-pointer font-medium text-blue-200">Setup steps</summary>
            <ol className="mt-2 list-decimal space-y-2 pl-5">
              <li>Add your sender number and approve a confirmation template in <a href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noreferrer" className="text-blue-200 underline">WhatsApp Manager</a>.</li>
              <li>
                Set the sender ID, template and access token in your admin deployment's server environment.
                {setup.pending.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5">
                  {setup.pending.map((name) => <li key={name} className="break-all rounded-md bg-[#24293b] px-2 py-1 font-mono text-xs text-[#d3d9e7]">{name}</li>)}
                </ul>}
              </li>
              <li>
                {setup.queue === 'available' ? 'The Supabase queue is available. Verify that its scheduled worker is running.' :
                  setup.queue === 'missing' ? 'Apply the Supabase WhatsApp queue migration and schedule its worker.' : 'Check that the admin can read the Supabase WhatsApp queue.'}
              </li>
              <li>Enable WhatsApp opt-in on the public lead forms and verify delivery with a test number you control.</li>
            </ol>
          </details>
        )}
      </div>
    </section>
  )
}

export function LeadWhatsAppChat({ phone }: { phone: string }) {
  const [message, setMessage] = useState(MESSAGES.acknowledgement)
  const number = whatsappNumber(phone)

  return (
    <div className="space-y-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
      <p className="text-sm font-semibold text-emerald-200">WhatsApp reply</p>
      {number ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="admin-btn-secondary !px-3 !py-1.5" onClick={() => setMessage(MESSAGES.acknowledgement)}>Confirmation</button>
            <button type="button" className="admin-btn-secondary !px-3 !py-1.5" onClick={() => setMessage(MESSAGES.followUp)}>Follow-up</button>
          </div>
          <textarea aria-label="WhatsApp message" className="admin-textarea" rows={3} maxLength={1000}
            value={message} onChange={(event) => setMessage(event.target.value)} />
          <a href={`https://wa.me/${number}${message.trim() ? `?text=${encodeURIComponent(message.trim())}` : ''}`}
            target="_blank" rel="noreferrer" className="admin-btn-secondary !border-emerald-500/30 !text-emerald-200">
            <MessageCircle className="h-4 w-4" /> Open chat
          </a>
        </>
      ) : <p className="text-sm text-[#a2abc0]">This lead needs a valid mobile number to open WhatsApp.</p>}
    </div>
  )
}
