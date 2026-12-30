// lib/ai-engine.ts
// Server-side AI engine with Gemini / OpenAI support + deterministic Fiixup rules fallback.
// Never imports client code or exposes API keys to the browser.

export type AiProvider = 'gemini' | 'openai' | 'rules'

export type AiStatus = {
  provider: AiProvider
  model: string
  configured: boolean
  hasGeminiKey: boolean
  hasOpenAiKey: boolean
}

export const FIIXUP_GUARDRAILS = `
You are writing for Fiixup (https://fiixup.in), a 24/7 doorstep car & bike repair and roadside assistance platform in India.
Strict factual guardrails (NEVER violate):
- Served cities (7): Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram, Noida. (Use "Bangalore", never "Bengaluru" except physical HSR Layout workshop address.)
- Primary phone: +91 8197459732 (never use 8722777367).
- ONLY confirmed fixed starting prices:
  • Booking/dispatch token: ₹299–₹399 (distance & time based)
  • Bike tyre puncture: ₹599 | Car tyre puncture: ₹699
  • Bike battery jump-start: ₹699 | Car battery jump-start: ₹799
  • Bike towing: ₹799+ (varies by km) | Car towing: ₹1,299+ (varies by km)
  • ALL other services: quote on inspection before paid work — NEVER invent a ₹ price.
- ETA: 20 min average target ETA after dispatch (varies by traffic, weather, and availability). Never promise guaranteed arrival.
- Warranty: Fiixup does NOT issue a separate blanket "30-day warranty". Manufacturer, battery brand, or partner garage terms apply and are confirmed before work.
- Never fabricate customer reviews, ratings, testimonials, or fake physical street addresses.
- Avoid AI clichés ("in today's fast-paced world", "delve into", "game-changer", "seamless experience", "look no further", "in conclusion,").
`.trim()

export function getAiStatus(): AiStatus {
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim())
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY?.trim())
  const preferred = (process.env.AI_PROVIDER || '').toLowerCase()

  if (preferred === 'openai' && hasOpenAiKey) {
    return { provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini', configured: true, hasGeminiKey, hasOpenAiKey }
  }
  if (hasGeminiKey) {
    return { provider: 'gemini', model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', configured: true, hasGeminiKey, hasOpenAiKey }
  }
  if (hasOpenAiKey) {
    return { provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini', configured: true, hasGeminiKey, hasOpenAiKey }
  }
  return { provider: 'rules', model: 'fiixup-local-rules', configured: false, hasGeminiKey, hasOpenAiKey }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const parsed = JSON.parse(cleaned)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1))
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null
      } catch {
        return null
      }
    }
    return null
  }
}

export async function callAiJson(
  prompt: string,
  systemExtra = '',
): Promise<{ ok: true; data: Record<string, unknown>; provider: AiProvider; model: string } | { ok: false; error: string }> {
  const status = getAiStatus()
  if (status.provider === 'rules') {
    return { ok: false, error: 'No external AI key configured.' }
  }

  const systemPrompt = `${FIIXUP_GUARDRAILS}\n${systemExtra}\nRespond with valid JSON ONLY (no markdown fences, no commentary).`

  try {
    if (status.provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY!.trim()
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent?key=${encodeURIComponent(apiKey)}`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(45_000),
      })
      if (!res.ok) return { ok: false, error: `Gemini API returned HTTP ${res.status}` }
      const json = await res.json()
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
      const parsed = extractJsonObject(String(text))
      if (!parsed) return { ok: false, error: 'Gemini returned invalid JSON' }
      return { ok: true, data: parsed, provider: 'gemini', model: status.model }
    }

    const apiKey = process.env.OPENAI_API_KEY!.trim()
    const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: status.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    })
    if (!res.ok) return { ok: false, error: `OpenAI API returned HTTP ${res.status}` }
    const json = await res.json()
    const text = json?.choices?.[0]?.message?.content ?? ''
    const parsed = extractJsonObject(String(text))
    if (!parsed) return { ok: false, error: 'OpenAI returned invalid JSON' }
    return { ok: true, data: parsed, provider: 'openai', model: status.model }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'AI request failed' }
  }
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || 'fiixup-item'
}

function humanizeFilename(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\d{10,}\b/g, '')
    .replace(/\b(img|image|photo|pic|chatgpt|screenshot|untitled|final|copy|v\d+)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Doorstep Vehicle Repair'
}

function confirmedPriceHint(topic: string): string {
  const t = topic.toLowerCase()
  if (t.includes('bike') && t.includes('puncture')) return 'Starting ₹599 (booking token ₹299–₹399).'
  if (t.includes('car') && t.includes('puncture')) return 'Starting ₹699 (booking token ₹299–₹399).'
  if (t.includes('puncture')) return 'Bike ₹599 · Car ₹699 (token ₹299–₹399).'
  if (t.includes('bike') && (t.includes('jump') || t.includes('jumpstart'))) return 'Starting ₹699 (token ₹299–₹399).'
  if (t.includes('car') && (t.includes('jump') || t.includes('jumpstart'))) return 'Starting ₹799 (token ₹299–₹399).'
  if (t.includes('jump')) return 'Bike ₹699 · Car ₹799 (token ₹299–₹399).'
  if (t.includes('bike') && t.includes('tow')) return 'Indicative from ₹799+ (varies by km).'
  if (t.includes('car') && t.includes('tow')) return 'Indicative from ₹1,299+ (varies by km).'
  if (t.includes('tow')) return 'Bike ₹799+ · Car ₹1,299+ (varies by km).'
  return 'Book with ₹299–₹399 token; repair quoted upfront after inspection.'
}

function trimTo(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return clean.slice(0, max - 1).replace(/\s+\S*$/, '').trim()
}

export function fallbackImageSeo(input: { fileName: string; folder?: string; context?: string }) {
  const base = humanizeFilename(input.fileName)
  const folderLabel = input.folder && input.folder !== 'general' && input.folder !== 'all'
    ? input.folder.replace(/-/g, ' ')
    : 'doorstep service'
  const ctx = (input.context || '').trim()
  const title = trimTo(ctx ? `${base} — ${ctx}` : `${base} | Fiixup`, 60)
  const alt = trimTo(
    `Fiixup technician performing ${base.toLowerCase()}${ctx ? ` for ${ctx}` : ''} — 24/7 doorstep ${folderLabel} in India`,
    125,
  )
  const caption = trimTo(`${base} — available across Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram & Noida.`, 140)
  const metaDesc = trimTo(`${base}. Doorstep car & bike support by Fiixup across 7 Indian cities. Call +91 8197459732.`, 155)
  const tags = Array.from(new Set(
    `${base} ${folderLabel} fiixup doorstep-repair ${ctx}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
      .slice(0, 7),
  ))
  return {
    title,
    alt_text: alt,
    caption,
    description: caption,
    meta_title: title,
    meta_description: metaDesc,
    tags,
    suggested_filename: slugify(`${base} fiixup ${folderLabel}`),
  }
}

export function fallbackSeoMeta(input: { topic: string; city?: string; urlPath?: string; kind?: string }) {
  const topic = input.topic.trim()
  const cityPart = input.city?.trim() ? ` in ${input.city.trim()}` : ''
  const title = trimTo(`${topic}${cityPart} | 24/7 Doorstep | Fiixup`, 60)
  const priceHint = confirmedPriceHint(`${topic} ${input.urlPath || ''}`)
  const description = trimTo(
    `Need ${topic.toLowerCase()}${cityPart}? ${priceHint} 20-min avg target ETA (varies by traffic). Call +91 8197459732.`,
    155,
  )
  const baseWords = topic.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 2)
  const kw = Array.from(new Set([
    `${topic.toLowerCase()}${cityPart.toLowerCase()}`,
    `doorstep ${topic.toLowerCase()}`,
    `fiixup ${baseWords.slice(0, 2).join(' ')}`,
    '24/7 roadside assistance india',
    'mechanic near me',
  ])).join(', ')
  return { meta_title: title, meta_description: description, meta_keywords: kw }
}

export function fallbackFaqs(input: { topic: string; city?: string }) {
  const topic = input.topic.trim()
  const loc = input.city?.trim() || 'Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram & Noida'
  const priceHint = confirmedPriceHint(topic)
  return {
    faqs: [
      {
        q: `How much does ${topic.toLowerCase()} cost with Fiixup?`,
        a: `${priceHint} Any extra parts, fluids, or additional work are always quoted upfront for your approval before paid work starts.`,
      },
      {
        q: `How fast can a Fiixup mechanic reach me for ${topic.toLowerCase()}?`,
        a: `Fiixup targets an average arrival time of around 20 minutes after dispatch for eligible bookings. Actual ETA depends on traffic, weather, distance, and mechanic availability.`,
      },
      {
        q: `Which cities do you cover for ${topic.toLowerCase()}?`,
        a: `Doorstep booking support is available 24/7 across ${loc}. Call +91 8197459732 to confirm availability at your exact pin or basement parking.`,
      },
      {
        q: `Is there a warranty on ${topic.toLowerCase()}?`,
        a: `Fiixup does not issue a separate blanket warranty. Any applicable warranty depends on the manufacturer, battery or parts brand, or partner garage handling the job and is confirmed before work begins.`,
      },
      {
        q: `How do I book ${topic.toLowerCase()} right now?`,
        a: `Submit the online booking form on fiixup.in, message on WhatsApp, or call +91 8197459732 with your vehicle model, issue, and exact location.`,
      },
    ],
  }
}

export function fallbackBlogDraft(input: { topic: string; city?: string; keywords?: string; audience?: string }) {
  const topic = input.topic.trim()
  const city = input.city?.trim() || 'India'
  const slug = slugify(`${topic} ${city !== 'India' ? city : ''} 2027 guide`)
  const meta = fallbackSeoMeta({ topic, city: city !== 'India' ? city : undefined })
  const priceHint = confirmedPriceHint(topic)
  const isCar = /\bcar|suv|sedan|hatchback|ac|tyre\b/i.test(topic)
  const relatedService = isCar ? 'car-service-at-home' : 'bike-service-at-home'

  const blocks = [
    {
      type: 'paragraph',
      content: `Dealing with ${topic.toLowerCase()} in ${city} rarely happens at a convenient time — whether you are stuck in apartment basement parking, outside an office gate, or on a busy arterial road. This practical guide explains what to check first, when to call a doorstep mechanic, and how Fiixup's upfront pricing works.`,
    },
    { type: 'heading', level: 'h2', content: `Common Causes Behind ${topic}` },
    {
      type: 'list',
      style: 'bullet',
      items: [
        'Battery drain or weak alternator charging from short stop-and-go city trips',
        'Wear in consumables (brake pads, filters, cables, spark plugs, or valves)',
        'Weather stress — monsoon water ingress or peak summer heat degrading rubber and fluids',
        'Delayed preventive inspection leading to sudden breakdown symptoms',
      ],
    },
    { type: 'heading', level: 'h2', content: 'Quick 3-Minute Safety Checklist Before Booking Help' },
    {
      type: 'list',
      style: 'ordered',
      items: [
        'Move to a safe shoulder or well-lit parking bay and switch on hazard lights.',
        'Note dashboard warning lights, unusual smells, smoke, or grinding noises — do not force-start an overheating engine.',
        'Take a quick photo or note your vehicle make, model, fuel type, and basement clearance height.',
        'Call +91 8197459732 or share your pin on WhatsApp for the nearest available mechanic.',
      ],
    },
    { type: 'heading', level: 'h2', content: 'Doorstep Pricing & What to Expect' },
    {
      type: 'table',
      headers: ['Service / Item', 'Starting Rate', 'Notes'],
      rows: [
        ['Booking / Dispatch Token', '₹299–₹399', 'Distance and time based'],
        ['Bike / Car Puncture Repair', '₹599 / ₹699', 'Common tube or tubeless repair'],
        ['Bike / Car Jump-Start', '₹699 / ₹799', 'Portable booster; battery replacement separate'],
        ['Bike / Car Towing', '₹799+ / ₹1,299+', 'Final quote varies by km & access'],
        ['Other Repairs & Servicing', 'On inspection', 'Approved upfront before paid work starts'],
      ],
    },
    {
      type: 'paragraph',
      content: `${priceHint} Fiixup targets an average arrival time of around 20 minutes after dispatch (varies by traffic, weather, and mechanic availability). Applicable service or parts warranty terms are confirmed before work begins.`,
    },
    { type: 'heading', level: 'h2', content: `Frequently Asked Questions About ${topic}` },
    { type: 'faq', items: fallbackFaqs({ topic, city }).faqs },
    {
      type: 'callout',
      title: `Need ${topic} Right Now?`,
      content: `24/7 doorstep dispatch across Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram & Noida. Call +91 8197459732 or book online at /contact#contact-form.`,
    },
  ]

  return {
    title: `${topic}${city !== 'India' ? ` in ${city}` : ''}: Complete Doorstep Guide`,
    slug,
    category: isCar ? 'Car Care' : 'Bike Care',
    excerpt: trimTo(`Practical guide to ${topic.toLowerCase()} in ${city}: quick safety checks, confirmed Fiixup pricing, and 24/7 doorstep help.`, 155),
    meta_title: meta.meta_title,
    meta_description: meta.meta_description,
    meta_keywords: input.keywords?.trim() || meta.meta_keywords,
    related_service: relatedService,
    tags: Array.from(new Set([slugify(topic), isCar ? 'car-repair' : 'bike-repair', 'doorstep-mechanic', city !== 'India' ? slugify(city) : 'india'])),
    blocks,
  }
}

export function fallbackServiceDraft(input: { name: string; category: string; confirmedPrice?: string }) {
  const name = input.name.trim()
  const slug = slugify(`${name} near me`)
  const meta = fallbackSeoMeta({ topic: name })
  const priceDisplay = input.confirmedPrice?.trim() || 'On inspection'
  const isConfirmed = /₹\s*(599|699|799|1,?299)/.test(priceDisplay)
  const priceFromInt = isConfirmed ? parseInt(priceDisplay.replace(/[^\d]/g, ''), 10) || null : null

  return {
    title: `${name} — 24/7 Doorstep Service`,
    short_title: name,
    slug,
    category: input.category || 'mechanic',
    tagline: `Verified doorstep ${name.toLowerCase()} across 7 Indian cities. Book with a ₹299–₹399 token.`,
    description: `Need reliable ${name.toLowerCase()} at your home, office, or roadside? Fiixup connects you with verified mechanics across Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram & Noida. Average target arrival is around 20 minutes after dispatch (varies by traffic and availability). Scope, pricing, and any applicable manufacturer or partner-garage terms are confirmed before paid work starts.`,
    price: priceDisplay,
    price_from_int: priceFromInt,
    duration: 'Varies by job',
    icon: input.category === 'towing' ? 'Truck' : input.category === 'battery' ? 'Battery' : input.category === 'bike' ? 'Bike' : input.category === 'car' ? 'Car' : 'Wrench',
    meta_title: meta.meta_title,
    meta_description: meta.meta_description,
    meta_keywords: meta.meta_keywords,
    features: [
      '24/7 booking support across 7 major cities',
      '20-min average target ETA after dispatch (varies by traffic)',
      'Upfront quote approved before paid work begins',
      'Applicable service and parts terms confirmed before work',
    ],
    benefits: [
      { heading: 'Zero Garage Queues', text: `Technicians reach your home, office parking, or roadside bay with tools for ${name.toLowerCase()}.` },
      { heading: 'Transparent Approval', text: 'Book with a ₹299–₹399 token (distance & time based). Every extra part or job is quoted upfront.' },
      { heading: 'Verified Coverage', text: 'Active across Bangalore, Chennai, Hyderabad, Mumbai, Delhi, Gurugram & Noida.' },
    ],
    faqs: fallbackFaqs({ topic: name }).faqs,
    car_brands: input.category === 'bike' ? [] : ['Maruti Suzuki', 'Hyundai', 'Tata', 'Mahindra', 'Honda', 'Toyota', 'Kia'],
    bike_brands: input.category === 'car' ? [] : ['Honda', 'Hero', 'Bajaj', 'TVS', 'Royal Enfield', 'Yamaha', 'Suzuki'],
  }
}
