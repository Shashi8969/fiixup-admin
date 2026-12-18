set local lock_timeout = '3s';

alter table public.brand_pages
  add column if not exists page_layout jsonb
  check (page_layout is null or jsonb_typeof(page_layout) = 'object');

comment on column public.brand_pages.page_layout is
  'Published visual brand page layout. Null uses the default layout and existing content fields.';
