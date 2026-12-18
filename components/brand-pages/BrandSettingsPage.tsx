import { BrandSettingsEditor } from './BrandSettingsEditor'
import { BRAND_SETTINGS_KEYS, brandText, readBrandSettings, type BrandSettingsMode } from '@/lib/brand-layout'
import { getServerClient } from '@/lib/supabase-server'

export async function BrandSettingsPage({ mode }: { mode: BrandSettingsMode }) {
  const sb = await getServerClient()
  const [setting, brands, cities, shared] = await Promise.all([
    sb.from('site_settings').select('value, updated_at').eq('key', BRAND_SETTINGS_KEYS[mode]).maybeSingle(),
    mode === 'directory' ? sb.from('brand_pages').select('slug, brand_name, vehicle_type, display_name:page_layout->>displayName')
      .eq('is_active', true).order('sort_order').order('slug') : { data: [] },
    mode === 'directory' ? sb.from('seo_pages').select('url_path, canonical_url').in('page_type', ['city_hub', 'city_service', 'city_service_category'])
      .eq('is_active', true).eq('is_indexed', true).order('url_path') : { data: [] },
    mode === 'directory' ? sb.from('site_settings').select('value').eq('key', BRAND_SETTINGS_KEYS.shared).maybeSingle() : { data: null },
  ])
  if (setting.error) throw new Error('Unable to load the brand settings.')
  const initial = readBrandSettings(setting.data?.value, mode)

  return <BrandSettingsEditor mode={mode} initial={initial} updatedAt={setting.data?.updated_at ?? null}
    shared={mode === 'directory' ? readBrandSettings(shared.data?.value, 'shared').layout : undefined}
    brands={(brands.data ?? []).map((brand) => ({ value: brand.slug, label: brandText(brand.display_name, 120) || brand.brand_name, vehicleType: brand.vehicle_type }))}
    cityPaths={(cities.data ?? []).filter(({ url_path, canonical_url }) => !canonical_url || canonical_url === url_path || canonical_url === `https://fiixup.in${url_path}`).map(({ url_path }) => url_path)} />
}
