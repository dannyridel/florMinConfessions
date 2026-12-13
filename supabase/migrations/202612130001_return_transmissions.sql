-- Apply once to the existing database. Pair accounts using the SQL editor;
-- neither account can create or change pairings from the browser.
begin;
create table public.transmission_partners (
  owner_id uuid primary key references auth.users(id),
  partner_id uuid not null unique references auth.users(id),
  check (owner_id <> partner_id)
);
alter table public.transmission_partners enable row level security;
grant select on public.transmission_partners to authenticated;
create policy "Participants can read their pairing" on public.transmission_partners
for select to authenticated using (auth.uid() in (owner_id, partner_id));

drop policy "Owners can read revealed daily entries" on public.daily_entries;
create policy "Participants can read revealed daily entries" on public.daily_entries
for select to authenticated using (
  revealed_at <= now() and (
    owner_id = auth.uid() or exists (
      select 1 from public.transmission_partners p
      where p.owner_id = daily_entries.owner_id and p.partner_id = auth.uid()
    )
  )
);

create table public.daily_responses (
  date_slug text primary key references public.daily_entries(date_slug),
  video_url text not null check (length(video_url) <= 2048 and video_url ~ '^https://(www\.)?loom\.com/(share|embed)/[a-fA-F0-9]{32}/?(\?[^[:space:]]*)?$'),
  spotify_url text check (length(spotify_url) <= 2048),
  transcript text not null default '' check (length(transcript) <= 50000)
);
alter table public.daily_responses enable row level security;
grant select, insert, update on public.daily_responses to authenticated;
create policy "Authors preview and partners read released replies" on public.daily_responses
for select to authenticated using (exists (
  select 1 from public.daily_entries e where e.date_slug = daily_responses.date_slug
  and (e.owner_id = auth.uid() or (
    now() >= e.revealed_at + interval '24 hours' and exists (
      select 1 from public.transmission_partners p
      where p.owner_id = e.owner_id and p.partner_id = auth.uid()
    )
  ))
));
create policy "Authors insert replies" on public.daily_responses
for insert to authenticated with check (exists (
  select 1 from public.daily_entries e
  where e.date_slug = daily_responses.date_slug and e.owner_id = auth.uid()
));
create policy "Authors update replies" on public.daily_responses
for update to authenticated using (exists (
  select 1 from public.daily_entries e
  where e.date_slug = daily_responses.date_slug and e.owner_id = auth.uid()
)) with check (exists (
  select 1 from public.daily_entries e
  where e.date_slug = daily_responses.date_slug and e.owner_id = auth.uid()
));
commit;
