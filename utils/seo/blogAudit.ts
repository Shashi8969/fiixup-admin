// utils/seo/blogAudit.ts
// Real-time client-side SEO, E-E-A-T, readability, AI-cliché & Fiixup policy auditor for Blog Posts.

export type AuditSeverity = 'pass' | 'warn' | 'fail'

export type AuditCheck = {
  id: string
  category: 'SEO' | 'Content' | 'Media' | 'Trust' | 'Policy'
  label: string
  severity: AuditSeverity
  detail: string
  fix?: string
  points: number
  maxPoints: number
}

export type BlogAuditResult = {
  score: number
  grade: 'A' | 'B' | 'C' | 'D'
  wordCount: number
  h2Count: number
  h3Count: number
  faqCount: number
  internalLinkCount: number
  tableCount: number
  imageCount: number
  missingAltCount: number
  aiClicheHits: string[]
  policyHits: string[]
  avgSentenceWords: number
  checks: AuditCheck[]
}

const AI_CLICHES = [
  'in today\'s fast-paced world',
  'in this comprehensive guide',
  'delve into',
  'game-changer',
  'unlock the power',
  'seamless experience',
  'look no further',
  'navigating the',
  'crucial to understand',
  'it is important to note',
  'in conclusion,',
  'without further ado',
  'at the end of the day',
  'tapestry',
  'revolutionize',
]

const UNCONFIRMED_RUPEE_RE = /₹\s*(?:99|149|150|199|249|300|349|400|449|499|549|899|999|1,?499|1,?999|2,?499)\b/g
const WARRANTY_30_RE = /30[\s-]*day(?:\s+\w+){0,3}\s*warranty/gi

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (!value) return out
  if (typeof value === 'string') {
    out.push(value)
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out)
    return out
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '_id' || k === 'id' || k === 'url' || k === 'href' || k === 'src' || k === 'image') continue
      collectStrings(v, out)
    }
  }
  return out
}

export function auditBlogPost(
  post: Record<string, unknown>,
  blocksInput?: unknown,
): BlogAuditResult {
  const title = String(post.title ?? '').trim()
  const metaTitle = String(post.meta_title ?? '').trim()
  const metaDesc = String(post.meta_description ?? '').trim()
  const excerpt = String(post.excerpt ?? '').trim()
  const slug = String(post.slug ?? '').trim()
  const coverImage = String(post.image ?? '').trim()
  const coverAlt = String(post.image_alt ?? '').trim()
  const keywords = String(post.meta_keywords ?? '').trim()
  const tags = Array.isArray(post.tags) ? post.tags : []
  const relatedService = String(post.related_service ?? '').trim()

  const rawBlocks = Array.isArray(blocksInput)
    ? blocksInput
    : Array.isArray(post.content)
      ? post.content
      : []

  const blocks = rawBlocks as Array<Record<string, unknown>>
  let h2Count = 0
  let h3Count = 0
  let faqCount = 0
  let tableCount = 0
  let imageCount = coverImage ? 1 : 0
  let missingAltCount = coverImage && !coverAlt ? 1 : 0
  let ctaCount = 0
  let internalLinkCount = 0
  let rawHtmlCombined = ''

  for (const b of blocks) {
    const type = String(b?.type ?? '').toLowerCase()
    const level = String(b?.level ?? '')
    if (type === 'heading' || type === 'h2' || type === 'section') {
      if (level === 'h3' || level === '3') h3Count += 1
      else h2Count += 1
    } else if (type === 'h3') {
      h3Count += 1
    }
    if (type === 'faq' || type === 'faqs') {
      const items = Array.isArray(b.items) ? b.items : Array.isArray(b.faqs) ? b.faqs : []
      faqCount += items.length
    }
    if (type === 'table' || type === 'comparison') tableCount += 1
    if (type === 'cta' || type === 'callout_cta' || type === 'buttons' || type === 'booking_cta') ctaCount += 1
    if (type === 'image' || type === 'figure') {
      imageCount += 1
      if (!String(b.alt ?? b.alt_text ?? '').trim()) missingAltCount += 1
    }
    const serialized = JSON.stringify(b)
    rawHtmlCombined += ' ' + serialized
    const hrefMatches = serialized.match(/(?:href\\?":\\?"|\/)(?:services|bangalore|chennai|hyderabad|mumbai|delhi|gurugram|noida|blog|contact|brands)\//gi)
    if (hrefMatches) internalLinkCount += hrefMatches.length
  }

  const allText = stripHtml(collectStrings(blocks).join(' ') + ' ' + excerpt)
  const words = allText ? allText.split(/\s+/).filter(Boolean) : []
  const wordCount = words.length
  const sentences = allText.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2)
  const avgSentenceWords = sentences.length
    ? Math.round(words.length / sentences.length)
    : 0

  const lowerAll = (title + ' ' + metaTitle + ' ' + metaDesc + ' ' + allText).toLowerCase()
  const aiClicheHits = AI_CLICHES.filter((phrase) => lowerAll.includes(phrase))

  const policyHits: string[] = []
  const rsMatches = allText.match(UNCONFIRMED_RUPEE_RE)
  if (rsMatches) {
    policyHits.push(`Unconfirmed ₹ amounts: ${[...new Set(rsMatches)].slice(0, 6).join(', ')}`)
  }
  const w30 = allText.match(WARRANTY_30_RE)
  if (w30) {
    policyHits.push(`Stale 30-day warranty mention (${w30.length}x)`)
  }
  if (/bengaluru/i.test(allText) && !/hsr layout,\s*bengaluru/i.test(allText)) {
    policyHits.push('Uses "Bengaluru" outside physical address (prefer "Bangalore")')
  }
  if (/8722777367/.test(rawHtmlCombined)) {
    policyHits.push('Legacy phone 8722777367 found (use +91 8197459732)')
  }

  const checks: AuditCheck[] = []

  // 1. Meta title
  const mtLen = metaTitle.length
  checks.push({
    id: 'meta_title',
    category: 'SEO',
    label: 'Meta title length (45–60 chars)',
    severity: mtLen >= 45 && mtLen <= 60 ? 'pass' : mtLen > 0 && mtLen <= 68 ? 'warn' : 'fail',
    detail: mtLen ? `${mtLen} chars` : 'Missing meta title',
    fix: mtLen ? 'Trim or expand to 50–60 chars with target keyword + city.' : 'Use AI Optimize to write a 50–60 char meta title.',
    points: mtLen >= 45 && mtLen <= 60 ? 12 : mtLen > 0 && mtLen <= 68 ? 7 : 0,
    maxPoints: 12,
  })

  // 2. Meta description
  const mdLen = metaDesc.length
  checks.push({
    id: 'meta_desc',
    category: 'SEO',
    label: 'Meta description (125–158 chars)',
    severity: mdLen >= 125 && mdLen <= 158 ? 'pass' : mdLen >= 80 && mdLen <= 170 ? 'warn' : 'fail',
    detail: mdLen ? `${mdLen} chars` : 'Missing meta description',
    fix: 'Summarize value, verified token/rates, and CTA in 135–155 chars.',
    points: mdLen >= 125 && mdLen <= 158 ? 12 : mdLen >= 80 && mdLen <= 170 ? 6 : 0,
    maxPoints: 12,
  })

  // 3. Slug hygiene
  const slugOk = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 10 && slug.length <= 75
  checks.push({
    id: 'slug',
    category: 'SEO',
    label: 'Clean SEO URL slug',
    severity: slugOk ? 'pass' : slug ? 'warn' : 'fail',
    detail: slug ? `${slug.length} chars` : 'Missing slug',
    fix: 'Keep lowercase hyphenated slug under 75 chars containing the primary keyword.',
    points: slugOk ? 6 : slug ? 3 : 0,
    maxPoints: 6,
  })

  // 4. Word count
  checks.push({
    id: 'words',
    category: 'Content',
    label: 'Content depth (900+ words)',
    severity: wordCount >= 900 ? 'pass' : wordCount >= 450 ? 'warn' : 'fail',
    detail: `${wordCount.toLocaleString()} words`,
    fix: 'Add practical steps, local road conditions, diagnostic checks, or a comparison table.',
    points: wordCount >= 900 ? 12 : wordCount >= 450 ? 6 : wordCount > 100 ? 3 : 0,
    maxPoints: 12,
  })

  // 5. Headings structure
  checks.push({
    id: 'headings',
    category: 'Content',
    label: 'Scannable H2/H3 structure (3+ H2s)',
    severity: h2Count >= 3 ? 'pass' : h2Count >= 1 ? 'warn' : 'fail',
    detail: `${h2Count} H2 · ${h3Count} H3`,
    fix: 'Break sections with descriptive H2/H3 headings for jump-links & featured snippets.',
    points: h2Count >= 3 ? 10 : h2Count >= 1 ? 5 : 0,
    maxPoints: 10,
  })

  // 6. Readability
  checks.push({
    id: 'readability',
    category: 'Content',
    label: 'Sentence readability (≤ 22 words avg)',
    severity: avgSentenceWords > 0 && avgSentenceWords <= 22 ? 'pass' : avgSentenceWords <= 28 ? 'warn' : 'fail',
    detail: avgSentenceWords ? `${avgSentenceWords} words / sentence avg` : 'Not enough text',
    fix: 'Split long paragraphs and keep sentences crisp for mobile readers.',
    points: avgSentenceWords > 0 && avgSentenceWords <= 22 ? 6 : avgSentenceWords <= 28 ? 3 : 0,
    maxPoints: 6,
  })

  // 7. FAQs & Table (rich snippets)
  checks.push({
    id: 'faqs',
    category: 'SEO',
    label: 'FAQ block (3+ Q&As for FAQPage schema)',
    severity: faqCount >= 3 ? 'pass' : faqCount >= 1 ? 'warn' : 'fail',
    detail: `${faqCount} FAQ items`,
    fix: 'Use AI Copilot to add 4–5 real rider/driver questions.',
    points: faqCount >= 3 ? 8 : faqCount >= 1 ? 4 : 0,
    maxPoints: 8,
  })

  // 8. Cover + inline image alt texts
  checks.push({
    id: 'images',
    category: 'Media',
    label: 'Cover image & alt text completeness',
    severity: coverImage && missingAltCount === 0 ? 'pass' : coverImage ? 'warn' : 'fail',
    detail: `${imageCount} image(s) · ${missingAltCount} missing alt`,
    fix: 'Pick images from Media & Image SEO Hub or auto-sync alt texts.',
    points: coverImage && missingAltCount === 0 ? 10 : coverImage ? 5 : 0,
    maxPoints: 10,
  })

  // 9. Internal links & related service
  checks.push({
    id: 'links',
    category: 'SEO',
    label: 'Internal links & related service',
    severity: internalLinkCount >= 2 || (internalLinkCount >= 1 && relatedService) ? 'pass' : internalLinkCount >= 1 || relatedService ? 'warn' : 'fail',
    detail: `${internalLinkCount} inline link(s) · related: ${relatedService || 'none'}`,
    fix: 'Link to relevant /services/*, city hubs, and set Related Service Slug.',
    points: internalLinkCount >= 2 || (internalLinkCount >= 1 && relatedService) ? 8 : internalLinkCount >= 1 || relatedService ? 4 : 0,
    maxPoints: 8,
  })

  // 10. Author / E-E-A-T + taxonomy
  const hasAuthor = Boolean(String(post.author ?? '').trim())
  const hasTaxonomy = Boolean(excerpt && (tags.length > 0 || keywords))
  checks.push({
    id: 'eeat',
    category: 'Trust',
    label: 'E-E-A-T signals (author, excerpt, tags)',
    severity: hasAuthor && hasTaxonomy ? 'pass' : hasAuthor || hasTaxonomy ? 'warn' : 'fail',
    detail: `${hasAuthor ? 'Author set' : 'No author'} · ${tags.length} tag(s) · ${ctaCount} CTA`,
    fix: 'Add author, role, excerpt, and relevant tags/keywords.',
    points: hasAuthor && hasTaxonomy ? 6 : hasAuthor || hasTaxonomy ? 3 : 0,
    maxPoints: 6,
  })

  // 11. AI-cliché check
  checks.push({
    id: 'ai_tone',
    category: 'Trust',
    label: 'Natural human tone (no AI clichés)',
    severity: aiClicheHits.length === 0 ? 'pass' : aiClicheHits.length <= 2 ? 'warn' : 'fail',
    detail: aiClicheHits.length === 0 ? 'Clean human tone' : `Found: ${aiClicheHits.slice(0, 3).join(', ')}`,
    fix: 'Replace generic filler phrases with concrete Indian road/vehicle advice.',
    points: aiClicheHits.length === 0 ? 5 : aiClicheHits.length <= 2 ? 2 : 0,
    maxPoints: 5,
  })

  // 12. Fiixup pricing & warranty guardrail
  checks.push({
    id: 'policy',
    category: 'Policy',
    label: 'Fiixup pricing, warranty & city compliance',
    severity: policyHits.length === 0 ? 'pass' : 'fail',
    detail: policyHits.length === 0 ? 'Compliant with confirmed rates & terms' : policyHits.join(' · '),
    fix: 'Use only confirmed rates (token ₹299–₹399, puncture ₹599/₹699, jump-start ₹699/₹799, towing ₹799+/₹1,299+), no 30-day warranty, use "Bangalore".',
    points: policyHits.length === 0 ? 5 : 0,
    maxPoints: 5,
  })

  const maxTotal = checks.reduce((sum, c) => sum + c.maxPoints, 0)
  const earned = checks.reduce((sum, c) => sum + c.points, 0)
  const score = Math.round((earned / Math.max(1, maxTotal)) * 100)
  const grade: BlogAuditResult['grade'] = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D'

  return {
    score,
    grade,
    wordCount,
    h2Count,
    h3Count,
    faqCount,
    internalLinkCount,
    tableCount,
    imageCount,
    missingAltCount,
    aiClicheHits,
    policyHits,
    avgSentenceWords,
    checks,
  }
}
