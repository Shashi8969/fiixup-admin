'use server'
// lib/actions.ts
// All Server Actions — save to Supabase + trigger ISR revalidation on main site
// Called directly from Client Components via action={} or form actions

import { adminAccessError, getCmsAdminClient, isCmsAdmin } from './cms-admin'
import { refreshPublicSite } from './public-site-revalidation'
import { sanitizeWriteData } from './validation'
import { displayDatesFromUtcIso, formatIst, isPostStatus } from '@/utils/publishing/schedule'

// ── Types ─────────────────────────────────────────────────────────────────────

export type ActionResult =
  | { success: true;  message: string; error?: never  }
  | { success: false; error: string;   message?: never }
  | { success: boolean; message?: string; error?: string }

// ── ISR Revalidation ──────────────────────────────────────────────────────────
// Calls the main site's revalidation endpoint so live pages update immediately

async function revalidateMainSite(paths: string[], tag?: 'location-services') {
  const uniquePaths = [...new Set(paths.filter(Boolean))].slice(0, 8)
  const results = await Promise.all(uniquePaths.map((path) => refreshPublicSite(tag ? { path, tag } : { path })))
  return results.every(Boolean)
}

function savedMessage(message: string, refreshed: boolean): ActionResult {
  return { success: true, message: refreshed ? message : message + ' The public cache will update on its next refresh.' }
}

// ── CITIES ────────────────────────────────────────────────────────────────────

export async function saveCity(
  cityId: string,
  citySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('cities')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', cityId)

  if (error) return { success: false, error: error.message }

  return savedMessage(`${citySlug} saved.`, await revalidateMainSite([`/${citySlug}`, '/']))
}

export async function saveCityTestimonial(
  testimonialId: string,
  citySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_testimonials')
    .update(sanitizeWriteData(data))
    .eq('id', testimonialId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Testimonial saved.', await revalidateMainSite([`/${citySlug}`]))
}

export async function addCityTestimonial(
  cityId: string,
  citySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_testimonials')
    .insert({ ...sanitizeWriteData(data), city_id: cityId, source: 'manual', verified: true })

  if (error) return { success: false, error: error.message }
  return savedMessage('Testimonial added.', await revalidateMainSite([`/${citySlug}`]))
}

export async function deleteCityTestimonial(
  testimonialId: string,
  citySlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_testimonials')
    .delete()
    .eq('id', testimonialId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Testimonial deleted.', await revalidateMainSite([`/${citySlug}`]))
}

export async function saveCityFaq(
  faqId: string,
  citySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_faqs')
    .update(sanitizeWriteData(data))
    .eq('id', faqId)

  if (error) return { success: false, error: error.message }
  return savedMessage('FAQ saved.', await revalidateMainSite([`/${citySlug}`]))
}

export async function addCityFaq(
  cityId: string,
  citySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_faqs')
    .insert({ ...sanitizeWriteData(data), city_id: cityId })

  if (error) return { success: false, error: error.message }
  return savedMessage('FAQ added.', await revalidateMainSite([`/${citySlug}`]))
}

export async function deleteCityFaq(
  faqId: string,
  citySlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('city_faqs').delete().eq('id', faqId)
  if (error) return { success: false, error: error.message }
  return savedMessage('FAQ deleted.', await revalidateMainSite([`/${citySlug}`]))
}

// ── LOCATION SERVICES ─────────────────────────────────────────────────────────

export async function saveLocationService(
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  areaSlug: string | null,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('location_services')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', lsId)

  if (error) return { success: false, error: error.message }

  const paths = areaSlug
    ? [`/${citySlug}/${areaSlug}/${serviceSlug}`]
    : [`/${citySlug}/${serviceSlug}`]
  return savedMessage('Service saved.', await revalidateMainSite(paths, 'location-services'))
}

export async function saveLsPricingRow(
  rowId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('ls_pricing_rows')
    .update(sanitizeWriteData(data))
    .eq('id', rowId)

  if (error) return { success: false, error: error.message }
  // Touch parent to trigger JSONB sync
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Pricing row saved.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function addLsPricingRow(
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('ls_pricing_rows')
    .insert({ ...sanitizeWriteData(data), location_service_id: lsId })

  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Pricing row added.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function deleteLsPricingRow(
  rowId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('ls_pricing_rows').delete().eq('id', rowId)
  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Pricing row deleted.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function saveLsTestimonial(
  testId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('ls_testimonials').update(sanitizeWriteData(data)).eq('id', testId)
  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Testimonial saved.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function addLsTestimonial(
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('ls_testimonials')
    .insert({ ...sanitizeWriteData(data), location_service_id: lsId, source: 'manual', verified: true })

  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Testimonial added.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function deleteLsTestimonial(
  testId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('ls_testimonials').delete().eq('id', testId)
  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('Testimonial deleted.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function saveLsFaq(
  faqId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('ls_faqs').update(sanitizeWriteData(data)).eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('FAQ saved.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function addLsFaq(
  lsId: number,
  citySlug: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('ls_faqs')
    .insert({ ...sanitizeWriteData(data), location_service_id: lsId })

  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('FAQ added.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

export async function deleteLsFaq(
  faqId: string,
  lsId: number,
  citySlug: string,
  serviceSlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('ls_faqs').delete().eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('location_services').update({ updated_at: new Date().toISOString() }).eq('id', lsId)
  return savedMessage('FAQ deleted.', await revalidateMainSite([`/${citySlug}/${serviceSlug}`], 'location-services'))
}

// ── CITY SERVICE PAGES ────────────────────────────────────────────────────────

export async function saveCityServicePage(
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('city_service_pages')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', cspId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Category page saved.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function saveCspPricingRow(
  rowId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_pricing_rows').update(sanitizeWriteData(data)).eq('id', rowId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Pricing row saved.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function addCspPricingRow(
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('csp_pricing_rows')
    .insert({ ...sanitizeWriteData(data), city_service_page_id: cspId })

  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Pricing row added.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function deleteCspPricingRow(
  rowId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_pricing_rows').delete().eq('id', rowId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Pricing row deleted.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function saveCspFaq(
  faqId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_faqs').update(sanitizeWriteData(data)).eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('FAQ saved.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function addCspFaq(
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('csp_faqs')
    .insert({ ...sanitizeWriteData(data), city_service_page_id: cspId })

  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('FAQ added.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function deleteCspFaq(
  faqId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_faqs').delete().eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('FAQ deleted.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function saveCspTestimonial(
  testId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_testimonials').update(sanitizeWriteData(data)).eq('id', testId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Testimonial saved.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function addCspTestimonial(
  cspId: string,
  citySlug: string,
  categorySlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('csp_testimonials')
    .insert({ ...sanitizeWriteData(data), city_service_page_id: cspId, source: 'manual', verified: true })

  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Testimonial added.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

export async function deleteCspTestimonial(
  testId: string,
  cspId: string,
  citySlug: string,
  categorySlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('csp_testimonials').delete().eq('id', testId)
  if (error) return { success: false, error: error.message }
  await sb.from('city_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', cspId)
  return savedMessage('Testimonial deleted.', await revalidateMainSite([`/${citySlug}/services/${categorySlug}`]))
}

// ── GLOBAL SERVICE PAGES ──────────────────────────────────────────────────────
// National/city-targeted-by-name pages (e.g. /bangalore-towing-service). Path
// is derived from service_slug since these don't live under a city segment.

export async function saveGlobalServicePage(
  gspId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('global_service_pages')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', gspId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Page saved.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function saveGspPricingRow(
  rowId: string,
  gspId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_pricing_rows').update(sanitizeWriteData(data)).eq('id', rowId)
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('Pricing row saved.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function addGspPricingRow(
  gspId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_pricing_rows').insert({ ...sanitizeWriteData(data), gsp_id: gspId })
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('Pricing row added.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function deleteGspPricingRow(
  rowId: string,
  gspId: string,
  serviceSlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_pricing_rows').delete().eq('id', rowId)
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('Pricing row deleted.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function saveGspFaq(
  faqId: string,
  gspId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_faqs').update(sanitizeWriteData(data)).eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('FAQ saved.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function addGspFaq(
  gspId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_faqs').insert({ ...sanitizeWriteData(data), gsp_id: gspId })
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('FAQ added.', await revalidateMainSite([`/${serviceSlug}`]))
}

export async function deleteGspFaq(
  faqId: string,
  gspId: string,
  serviceSlug: string
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('gsp_faqs').delete().eq('id', faqId)
  if (error) return { success: false, error: error.message }
  await sb.from('global_service_pages').update({ updated_at: new Date().toISOString() }).eq('id', gspId)
  return savedMessage('FAQ deleted.', await revalidateMainSite([`/${serviceSlug}`]))
}

// ── POSTS ─────────────────────────────────────────────────────────────────────

export async function savePost(
  postId: string,
  postSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('posts')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', postId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Post saved.', await revalidateMainSite([`/blog/${postSlug}`, '/blog']))
}

/**
 * Sets a post's publishing state in one write.
 *
 * Scheduling is enforced in Postgres, not here: the `publish-scheduled-content`
 * pg_cron job promotes `scheduled` rows to `published` the minute publish_at
 * passes, rebuilds the seo_pages row through the posts AFTER UPDATE trigger,
 * and pings /api/revalidate over pg_net. That is what makes a scheduled post go
 * live with nobody logged in and no machine of ours online — this action only
 * has to record the intent correctly.
 */
export async function schedulePost(
  postId: string,
  postSlug: string,
  input: { status: string; publishAt: string | null; syncDisplayDate?: boolean }
): Promise<ActionResult> {
  if (!isPostStatus(input.status)) {
    return { success: false, error: `Unknown status "${input.status}".` }
  }

  const patch: Record<string, unknown> = { status: input.status }

  if (input.status === 'scheduled') {
    if (!input.publishAt) {
      return { success: false, error: 'Pick a date and time to schedule this post.' }
    }
    const when = new Date(input.publishAt).getTime()
    if (!Number.isFinite(when)) {
      return { success: false, error: 'That publish time could not be read.' }
    }
    // A past time would be picked up by the very next cron tick, which is
    // "Publish now" wearing a disguise — say so rather than doing it silently.
    if (when <= Date.now()) {
      return { success: false, error: 'That time has already passed. Use Publish now instead.' }
    }
    patch.publish_at = input.publishAt
  } else if (input.status === 'published') {
    // Keep published rows consistent with the rest of the table, which always
    // carries the instant the post went live.
    patch.publish_at = input.publishAt ?? new Date().toISOString()
  } else {
    // draft / archived: the schedule no longer means anything.
    patch.publish_at = null
  }

  if (input.syncDisplayDate && typeof patch.publish_at === 'string') {
    const dates = displayDatesFromUtcIso(patch.publish_at)
    if (dates) {
      patch.date = dates.date
      patch.date_proper = dates.date_proper
    }
  }

  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('posts')
    .update({ ...sanitizeWriteData(patch), updated_at: new Date().toISOString() })
    .eq('id', postId)

  if (error) return { success: false, error: error.message }

  // Unpublishing has to purge the live page too, so revalidate the same set
  // either way. /sitemap.xml is included because the posts trigger flips
  // seo_pages.is_active with the status.
  const refreshed = await revalidateMainSite([`/blog/${postSlug}`, '/blog', '/sitemap.xml'])

  const message =
    input.status === 'scheduled'
      ? `Scheduled for ${formatIst(String(patch.publish_at))}.`
      : input.status === 'published'
        ? 'Published.'
        : `Moved to ${input.status}.`

  return savedMessage(message, refreshed)
}

// ── SERVICES ──────────────────────────────────────────────────────────────────

export async function saveService(
  serviceId: string,
  serviceSlug: string,
  data: Record<string, unknown>
): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('services')
    .update({ ...sanitizeWriteData(data), updated_at: new Date().toISOString() })
    .eq('id', serviceId)

  if (error) return { success: false, error: error.message }
  return savedMessage('Service saved.', await revalidateMainSite([`/services/${serviceSlug}`, '/services']))
}

type RedirectInput = {
  source: string
  destination: string
  is_permanent: boolean
  is_active: boolean
  note?: string
}

type RedirectRecord = {
  id: string
  source: string
  destination: string
  is_permanent: boolean | null
  is_active: boolean | null
  note: string | null
  created_at: string | null
  updated_at: string | null
}

export type RedirectListResult =
  | { success: true; redirects: RedirectRecord[]; error?: never }
  | { success: false; error: string; redirects?: never }

function normalizeRedirectPath(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  if (trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  return `/${trimmed}`
}

function normalizeRedirectInput(data: RedirectInput) {
  return {
    source: normalizeRedirectPath(data.source),
    destination: normalizeRedirectPath(data.destination),
    is_permanent: Boolean(data.is_permanent),
    is_active: Boolean(data.is_active),
    note: data.note?.trim() || null,
  }
}

export async function listRedirects(): Promise<RedirectListResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { data, error } = await sb
    .from('redirects')
    .select('id,source,destination,is_permanent,is_active,note,created_at,updated_at')
    .order('updated_at', { ascending: false })

  if (error) return { success: false, error: error.message }
  return { success: true, redirects: (data ?? []) as RedirectRecord[] }
}

export async function createRedirect(data: RedirectInput): Promise<ActionResult> {
  const payload = normalizeRedirectInput(data)

  if (!payload.source || !payload.destination) {
    return { success: false, error: 'Source and destination are required.' }
  }

  if (payload.source === payload.destination) {
    return { success: false, error: 'Source and destination cannot be the same.' }
  }

  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('redirects').insert(payload)

  if (error) return { success: false, error: error.message }
  return savedMessage('Redirect created.', await refreshPublicSite({ tag: 'redirects' }))
}

export async function updateRedirect(id: string, data: RedirectInput): Promise<ActionResult> {
  const payload = normalizeRedirectInput(data)

  if (!payload.source || !payload.destination) {
    return { success: false, error: 'Source and destination are required.' }
  }

  if (payload.source === payload.destination) {
    return { success: false, error: 'Source and destination cannot be the same.' }
  }

  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('redirects')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) return { success: false, error: error.message }
  return savedMessage('Redirect saved.', await refreshPublicSite({ tag: 'redirects' }))
}

export async function deleteRedirect(id: string, source: string): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('redirects').delete().eq('id', id)

  if (error) return { success: false, error: error.message }
  return savedMessage('Redirect deleted.', await refreshPublicSite({ tag: 'redirects' }))
}

// ── BROKEN LINKS (404 detection) ───────────────────────────────────────────────

export type BrokenLinkRecord = {
  path: string
  hit_count: number
  first_seen_at: string
  last_seen_at: string
  is_resolved: boolean
  resolved_at: string | null
  suggested_redirect_to: string | null
  notes: string | null
}

export type BrokenLinkHitRecord = {
  id: string
  path: string
  ip_address: string | null
  referrer: string | null
  user_agent: string | null
  created_at: string
}

export type PublicRouteRecord = { path: string; pageType: string | null }

export async function listBrokenLinks(): Promise<
  { success: true; rows: BrokenLinkRecord[] } | { success: false; error: string }
> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { data, error } = await sb
    .from('broken_links')
    .select('path,hit_count,first_seen_at,last_seen_at,is_resolved,resolved_at,suggested_redirect_to,notes')
    .order('is_resolved', { ascending: true })
    .order('hit_count', { ascending: false })

  if (error) return { success: false, error: error.message }
  return { success: true, rows: (data ?? []) as BrokenLinkRecord[] }
}

export async function listBrokenLinkHits(path: string, limit = 100): Promise<
  { success: true; rows: BrokenLinkHitRecord[] } | { success: false; error: string }
> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { data, error } = await sb
    .from('broken_link_hits')
    .select('id,path,ip_address,referrer,user_agent,created_at')
    .eq('path', path)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) return { success: false, error: error.message }
  return { success: true, rows: (data ?? []) as BrokenLinkHitRecord[] }
}

export async function resolveBrokenLink(path: string): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('broken_links')
    .update({ is_resolved: true, resolved_at: new Date().toISOString() })
    .eq('path', path)

  if (error) return { success: false, error: error.message }
  return { success: true, message: 'Marked as resolved.' }
}

export async function reopenBrokenLink(path: string): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('broken_links')
    .update({ is_resolved: false, resolved_at: null })
    .eq('path', path)

  if (error) return { success: false, error: error.message }
  return { success: true, message: 'Reopened.' }
}

export async function deleteBrokenLink(path: string): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb.from('broken_links').delete().eq('path', path)

  if (error) return { success: false, error: error.message }
  return { success: true, message: 'Deleted.' }
}

export async function updateBrokenLinkSuggestion(path: string, destination: string): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { error } = await sb
    .from('broken_links')
    .update({ suggested_redirect_to: destination.trim() || null })
    .eq('path', path)

  if (error) return { success: false, error: error.message }
  return { success: true, message: 'Suggestion saved.' }
}

export async function listActivePublicRoutes(): Promise<
  { success: true; routes: PublicRouteRecord[] } | { success: false; error: string }
> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const { data, error } = await sb
    .from('cms_public_route_registry')
    .select('url_path,page_type')
    .eq('is_active', true)
    .limit(5000)

  if (error) return { success: false, error: error.message }
  return {
    success: true,
    routes: (data ?? []).map((row) => ({
      path: String(row.url_path ?? ''),
      pageType: row.page_type as string | null,
    })).filter((r) => r.path),
  }
}

export async function pruneOldBrokenLinkHits(days = 90): Promise<ActionResult> {
  const sb = await getCmsAdminClient()
  if (!sb) return adminAccessError
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  const { error, count } = await sb
    .from('broken_link_hits')
    .delete({ count: 'exact' })
    .lt('created_at', cutoff)

  if (error) return { success: false, error: error.message }
  return { success: true, message: `Removed ${count ?? 0} old hit record${count === 1 ? '' : 's'}.` }
}
export async function revalidateSiteSettings(): Promise<ActionResult> {
  return revalidateMainSiteTag('site-settings')
}

async function revalidateMainSiteTag(tag: string): Promise<ActionResult> {
  if (!(await isCmsAdmin())) return adminAccessError
  if (!(await refreshPublicSite({ tag }))) {
    return { success: false, error: 'Live site cache refresh failed.' }
  }

  return { success: true, message: `${tag} cache cleared.` }
}

export async function revalidateNavigationLinks(): Promise<ActionResult> {
  return revalidateMainSiteTag('navigation-links')
}

export async function revalidateFaqLibrary(): Promise<ActionResult> {
  return revalidateMainSiteTag('faq-library')
}

export async function revalidateCtaSettings(): Promise<ActionResult> {
  return revalidateMainSiteTag('cta-settings')
}

export async function revalidateReviewSources(): Promise<ActionResult> {
  return revalidateMainSiteTag('reviews')
}

export async function revalidateSeoPages(): Promise<ActionResult> {
  return revalidateMainSiteTag('seo-pages')
}

export async function revalidateBrandLogos(): Promise<ActionResult> {
  return revalidateMainSiteTag('brand-logos')
}

export async function revalidateGallery(): Promise<ActionResult> {
  return revalidateMainSiteTag('gallery')
}

export async function revalidateTeamMembers(): Promise<ActionResult> {
  return revalidateMainSiteTag('team-members')
}

// ── MANUAL CACHE CONTROL (Site Health → Cache & Redirects tab) ────────────────

const CLEARABLE_TAGS = [
  'cities', 'areas', 'services', 'service-categories', 'location-services',
  'posts', 'redirects', 'site-settings', 'navigation-links', 'page-link-overrides',
  'faq-library', 'reviews', 'seo-pages', 'homepage', 'brand-logos', 'gallery', 'team-members',
] as const
export type ClearableTag = (typeof CLEARABLE_TAGS)[number]

export async function clearAllCache(): Promise<ActionResult> {
  if (!(await isCmsAdmin())) return adminAccessError
  if (!(await refreshPublicSite({ path: 'all' }))) {
    return { success: false, error: 'Live site cache refresh failed.' }
  }

  return { success: true, message: 'All live site cache cleared.' }
}

export async function clearCacheByTag(tag: ClearableTag): Promise<ActionResult> {
  if (!CLEARABLE_TAGS.includes(tag)) {
    return { success: false, error: `Unknown cache tag: ${tag}` }
  }
  return revalidateMainSiteTag(tag)
}
