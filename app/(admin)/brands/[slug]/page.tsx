import { notFound } from 'next/navigation'
import { BRAND_SETTINGS_KEYS, BRAND_SLUG, brandText, readBrandSettings, resolveBrandLayout, resolveBrandSeo } from '@/lib/brand-layout'
import { getServerClient } from '@/lib/supabase-server'
import { BrandPageEditor } from '@/components/brand-pages/BrandPageEditor'

export default async function EditBrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!BRAND_SLUG.test(slug)) notFound()
  const sb = await getServerClient()
  const { data: brand, error } = await sb.from('brand_pages').select('*').eq('slug', slug).maybeSingle()
  if (error) throw new Error('Unable to load the brand editor.')
  if (!brand) notFound()

  const [serviceLinks, related, cities, shared] = await Promise.all([
    sb.from('service_brands').select('service_id').eq('brand_name', brand.brand_name).eq('vehicle_type', brand.vehicle_type),
    sb.from('brand_pages').select('slug, brand_name, display_name:page_layout->>displayName').eq('vehicle_type', brand.vehicle_type).eq('is_active', true).neq('slug', slug).order('sort_order'),
    sb.from('seo_pages').select('url_path, canonical_url').in('page_type', ['city_hub', 'city_service', 'city_service_category'])
      .eq('is_active', true).eq('is_indexed', true).order('url_path'),
    sb.from('site_settings').select('value').eq('key', BRAND_SETTINGS_KEYS.shared).maybeSingle(),
  ])
  const ids = [...new Set((serviceLinks.data ?? []).map(({ service_id }) => service_id).filter(Boolean))]
  const services = ids.length ? await sb.from('services').select('slug, short_title').in('id', ids).order('title') : { data: [] }
  const layout = resolveBrandLayout(brand)
  const seo = resolveBrandSeo(brand)
  return <BrandPageEditor
    key={slug}
    brand={{
      slug, brandName: brand.brand_name, vehicleType: brand.vehicle_type,
      isActive: brand.is_active, updatedAt: brand.updated_at, sortOrder: brand.sort_order,
      logoUrl: brand.logo_url ?? '', logoAlt: brand.logo_alt ?? '', logoMeta: brand.logo_meta,
      tagline: brand.tagline ?? '', title: seo.title, description: seo.description, keywords: brand.meta_keywords ?? '',
    }}
    initialLayout={layout}
    shared={readBrandSettings(shared.data?.value, 'shared').layout}
    services={(services.data ?? []).map((item) => ({ value: item.slug, label: item.short_title }))}
    related={(related.data ?? []).map((item) => ({ value: item.slug, label: brandText(item.display_name, 120) || item.brand_name }))}
    cityPaths={(cities.data ?? []).filter(({ url_path, canonical_url }) => !canonical_url || canonical_url === url_path || canonical_url === `https://fiixup.in${url_path}`).map(({ url_path }) => url_path)}
  />
}
