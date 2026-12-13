begin;
-- Private delivery bookkeeping. No browser permissions or policies.
create table public.response_slack_deliveries (
  date_slug text primary key references public.daily_responses(date_slug),
  delivered_at timestamptz,
  lease_until timestamptz not null default '-infinity'
);
alter table public.response_slack_deliveries enable row level security;
revoke all on public.response_slack_deliveries from anon, authenticated;
grant select, update on public.response_slack_deliveries to service_role;

create function public.claim_response_slack_deliveries()
returns table(date_slug text, video_url text, spotify_url text, transcript text)
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.response_slack_deliveries(date_slug)
    select r.date_slug from public.daily_responses r
    join public.daily_entries e using(date_slug)
    where e.revealed_at + interval '24 hours' <= now()
      and exists (select 1 from public.transmission_partners p where p.owner_id = e.owner_id)
    on conflict do nothing;
  return query
    with claimed as (
      select d.date_slug from public.response_slack_deliveries d
      where d.delivered_at is null and d.lease_until < now()
      order by d.date_slug limit 5 for update skip locked
    ), leased as (
      update public.response_slack_deliveries d set lease_until = now() + interval '10 minutes'
      from claimed c where d.date_slug = c.date_slug returning d.date_slug
    ) select r.date_slug, r.video_url, r.spotify_url, r.transcript
      from public.daily_responses r join leased l on l.date_slug = r.date_slug;
end;
$$;
revoke all on function public.claim_response_slack_deliveries() from public, anon, authenticated;
grant execute on function public.claim_response_slack_deliveries() to service_role;
commit;
