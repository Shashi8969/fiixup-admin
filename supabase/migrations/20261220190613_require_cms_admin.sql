-- Match the owner UUID already used by the CMS write policies.
create or replace function public.is_fiixup_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.uid()) = 'b723ec66-2ea9-4437-9623-f176a87d96e5'::uuid, false);
$$;

revoke all on function public.is_fiixup_admin() from public, anon;
grant execute on function public.is_fiixup_admin() to authenticated;

-- The public site validates and reads a single preview token server-side.
drop policy if exists preview_drafts_anon_read_unexpired on public.preview_drafts;
