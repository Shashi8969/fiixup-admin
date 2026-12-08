create table public.lead_whatsapp_jobs (
  lead_id uuid primary key references public.leads(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'accepted', 'failed', 'review', 'skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  provider_message_id text,
  last_error text
);

create index lead_whatsapp_jobs_queue_idx
  on public.lead_whatsapp_jobs(next_attempt_at, created_at)
  where status = 'queued';
create index lead_whatsapp_jobs_processing_idx
  on public.lead_whatsapp_jobs(updated_at)
  where status = 'processing';

alter table public.lead_whatsapp_jobs enable row level security;
revoke all on public.lead_whatsapp_jobs from public, anon, authenticated;
grant select (lead_id, status, last_error) on public.lead_whatsapp_jobs to authenticated;
grant select, insert, update on public.lead_whatsapp_jobs to service_role;

create policy "Lead readers can read WhatsApp job status"
  on public.lead_whatsapp_jobs for select to authenticated
  using (
    exists (select 1 from public.leads where leads.id = lead_whatsapp_jobs.lead_id)
  );

create function public.enqueue_lead_whatsapp_job()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'service_role' then
    insert into public.lead_whatsapp_jobs(lead_id)
    values (new.id)
    on conflict (lead_id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function public.enqueue_lead_whatsapp_job() from public, anon, authenticated;

create trigger enqueue_lead_whatsapp_job
  after insert on public.leads
  for each row
  when (new.raw_payload ->> 'whatsapp_opt_in' = 'true' and new.phone is not null and new.status = 'new')
  execute function public.enqueue_lead_whatsapp_job();

create function public.claim_lead_whatsapp_jobs()
returns table (lead_id uuid, attempts integer, phone text)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- A timed-out worker may have sent the message before it could save the result.
  update public.lead_whatsapp_jobs as job
  set status = 'review', last_error = 'Worker did not record a result. Check with WhatsApp before resending.', updated_at = now()
  where job.status = 'processing' and job.updated_at <= now() - interval '5 minutes';

  update public.lead_whatsapp_jobs as job
  set status = 'skipped', last_error = 'The acknowledgement window expired.', updated_at = now()
  where job.status = 'queued' and job.created_at <= now() - interval '1 day';

  return query
  with next_jobs as (
    select job.lead_id
    from public.lead_whatsapp_jobs as job
    where job.status = 'queued'
      and job.next_attempt_at <= now()
      and job.created_at > now() - interval '1 day'
    order by job.next_attempt_at, job.created_at
    limit 10
    for update skip locked
  ), claimed as (
    update public.lead_whatsapp_jobs as job
    set status = 'processing', attempts = job.attempts + 1, updated_at = now()
    from next_jobs
    where job.lead_id = next_jobs.lead_id
    returning job.lead_id, job.attempts
  )
  select claimed.lead_id, claimed.attempts,
    case when leads.status <> 'spam' and leads.raw_payload ->> 'whatsapp_opt_in' = 'true'
      then leads.phone end
  from claimed join public.leads on leads.id = claimed.lead_id;
end;
$$;

revoke execute on function public.claim_lead_whatsapp_jobs() from public, anon, authenticated;
grant execute on function public.claim_lead_whatsapp_jobs() to service_role;
