// app/api/ai/route.ts
// Auth-gated AI API endpoint for Fiixup Admin Studio.
// Uses GEMINI_API_KEY / OPENAI_API_KEY when set; falls back cleanly to deterministic Fiixup rules.

import { NextResponse } from 'next/server'
import { isCmsAdmin } from '@/lib/cms-admin'
import {
  callAiJson,
  fallbackBlogDraft,
  fallbackFaqs,
  fallbackImageSeo,
  fallbackSeoMeta,
  fallbackServiceDraft,
  getAiStatus,
} from '@/lib/ai-engine'

export const runtime = 'nodejs'
export const maxDuration = 60

type AiBody = {
  action?: string
  input?: Record<string, unknown>
}

export async function GET() {
  if (!(await isCmsAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({ success: true, status: getAiStatus() })
}

export async function POST(request: Request) {
  if (!(await isCmsAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: AiBody
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const action = String(body.action ?? '')
  const input = (body.input && typeof body.input === 'object') ? body.input : {}
  const status = getAiStatus()

  if (action === 'status') {
    return NextResponse.json({ success: true, status })
  }

  if (action === 'test') {
    if (status.provider === 'rules') {
      return NextResponse.json({
        success: true,
        provider: 'rules',
        model: status.model,
        message: 'Running built-in Fiixup rules engine. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local for live LLM generation.',
      })
    }
    const res = await callAiJson('Return {"ok":true,"note":"Fiixup AI Studio connected"}')
    if (!res.ok) return NextResponse.json({ success: false, error: res.error, status }, { status: 502 })
    return NextResponse.json({ success: true, provider: res.provider, model: res.model, message: `Connected to ${res.provider} (${res.model})` })
  }

  if (action === 'image_seo') {
    const fileName = String(input.fileName ?? 'image.webp')
    const folder = String(input.folder ?? 'general')
    const context = String(input.context ?? '')
    const fallback = fallbackImageSeo({ fileName, folder, context })
    if (status.provider !== 'rules') {
      const prompt = `Generate SEO metadata for a vehicle service image.
Filename: ${fileName}
Folder: ${folder}
Context: ${context || 'Fiixup doorstep car and bike repair'}
Return JSON with keys: title (<=60 chars), alt_text (<=125 chars, descriptive, natural, no keyword stuffing), caption (<=140 chars), description (<=160 chars), meta_title (<=60 chars), meta_description (<=155 chars), tags (array of 5-7 lowercase keywords), suggested_filename (lowercase hyphenated slug, no extension).`
      const ai = await callAiJson(prompt)
      if (ai.ok) {
        return NextResponse.json({ success: true, provider: ai.provider, model: ai.model, data: { ...fallback, ...ai.data } })
      }
    }
    return NextResponse.json({ success: true, provider: 'rules', model: status.model, data: fallback })
  }

  if (action === 'seo_meta') {
    const topic = String(input.topic ?? 'Doorstep Car & Bike Repair')
    const city = String(input.city ?? '')
    const urlPath = String(input.urlPath ?? '')
    const kind = String(input.kind ?? '')
    const current = String(input.current ?? '')
    const fallback = fallbackSeoMeta({ topic, city, urlPath, kind })
    if (status.provider !== 'rules') {
      const prompt = `Write high-CTR Google SEO metadata for this Fiixup page.
Page type: ${kind || 'page'}
URL path: ${urlPath || '/'}
Topic / H1: ${topic}
City: ${city || 'All 7 India cities'}
Existing content snippet: ${current.slice(0, 600)}
Return JSON with keys: meta_title (50-60 chars), meta_description (135-155 chars), meta_keywords (comma-separated, natural).`
      const ai = await callAiJson(prompt)
      if (ai.ok) {
        return NextResponse.json({ success: true, provider: ai.provider, model: ai.model, data: { ...fallback, ...ai.data } })
      }
    }
    return NextResponse.json({ success: true, provider: 'rules', model: status.model, data: fallback })
  }

  if (action === 'faq_generate') {
    const topic = String(input.topic ?? 'Doorstep Mechanic')
    const city = String(input.city ?? '')
    const count = Math.min(8, Math.max(3, Number(input.count) || 5))
    const fallback = fallbackFaqs({ topic, city })
    if (status.provider !== 'rules') {
      const prompt = `Generate ${count} practical, non-repetitive FAQs that real Indian drivers/riders ask on Google/Reddit/Quora about: "${topic}"${city ? ` in ${city}` : ''}.
Return JSON with key "faqs": array of { "q": string, "a": string }.`
      const ai = await callAiJson(prompt)
      if (ai.ok && Array.isArray(ai.data.faqs)) {
        return NextResponse.json({ success: true, provider: ai.provider, model: ai.model, data: ai.data })
      }
    }
    return NextResponse.json({ success: true, provider: 'rules', model: status.model, data: fallback })
  }

  if (action === 'blog_draft') {
    const topic = String(input.topic ?? '').trim()
    if (!topic) return NextResponse.json({ error: 'Topic is required' }, { status: 400 })
    const city = String(input.city ?? '')
    const keywords = String(input.keywords ?? '')
    const audience = String(input.audience ?? 'Indian car and bike owners')
    const fallback = fallbackBlogDraft({ topic, city, keywords, audience })
    if (status.provider !== 'rules') {
      const prompt = `Write an expert, practical, human-sounding blog post for Fiixup.
Topic: ${topic}
Target city: ${city || 'Pan-India (7 cities)'}
Primary keywords: ${keywords || topic}
Audience: ${audience}
Return JSON with keys:
- title (clear, compelling, no clickbait)
- slug (lowercase hyphenated, <=70 chars)
- category (e.g. "Car Care", "Bike Care", "Roadside Safety", "Battery & Electrical", "Tyres")
- excerpt (<=155 chars)
- meta_title (50-60 chars)
- meta_description (135-155 chars)
- meta_keywords (comma-separated)
- related_service (one real slug like car-service-at-home, bike-service-at-home, car-puncture-repair-near-me, bike-puncture-repair-near-me, car-battery-jumpstart-near-me, bike-battery-jumpstart-near-me, car-towing-service-near-me, bike-towing-service-near-me)
- tags (array of 4-6 slugs)
- blocks (array of structured blocks: {type:"paragraph",content}, {type:"heading",level:"h2"|"h3",content}, {type:"list",style:"bullet"|"ordered",items:[]}, {type:"table",headers:[],rows:[[]]}, {type:"faq",items:[{q,a}]}, {type:"callout",title,content}). Aim for 900+ useful words with concrete Indian road/vehicle tips, 4+ H2s, 1 comparison table, 1 checklist, 5 FAQs, and 1 CTA callout mentioning +91 8197459732.`
      const ai = await callAiJson(prompt)
      if (ai.ok && Array.isArray(ai.data.blocks)) {
        return NextResponse.json({ success: true, provider: ai.provider, model: ai.model, data: { ...fallback, ...ai.data } })
      }
    }
    return NextResponse.json({ success: true, provider: 'rules', model: status.model, data: fallback })
  }

  if (action === 'service_draft') {
    const name = String(input.name ?? '').trim()
    if (!name) return NextResponse.json({ error: 'Service name is required' }, { status: 400 })
    const category = String(input.category ?? 'mechanic')
    const confirmedPrice = String(input.confirmedPrice ?? '')
    const fallback = fallbackServiceDraft({ name, category, confirmedPrice })
    if (status.provider !== 'rules') {
      const prompt = `Build a complete, SEO-ready service page record for Fiixup.
Service name: ${name}
Category: ${category}
Confirmed display price (leave "On inspection" if unconfirmed): ${confirmedPrice || 'On inspection'}
Return JSON with keys:
- title, short_title, slug, category, tagline, description (120-180 words), price, price_from_int (number or null), duration, icon (Lucide name: Car|Bike|Wrench|Battery|Truck|Shield|Zap), meta_title (50-60 chars), meta_description (135-155 chars), meta_keywords, features (array of 5-7 concise strings), benefits (array of 3-4 {heading, text}), faqs (array of 5 {q, a}), car_brands (array), bike_brands (array).`
      const ai = await callAiJson(prompt)
      if (ai.ok && typeof ai.data.title === 'string') {
        return NextResponse.json({ success: true, provider: ai.provider, model: ai.model, data: { ...fallback, ...ai.data } })
      }
    }
    return NextResponse.json({ success: true, provider: 'rules', model: status.model, data: fallback })
  }

  return NextResponse.json({ error: `Unknown AI action: ${action}` }, { status: 400 })
}
