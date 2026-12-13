-- Run only after migrations/202612130001_return_transmissions.sql has been applied.
-- This file pairs the two known participant Auth UUIDs.

begin;

do $$
declare
  entry_count integer;
  mismatched_entry_count integer;
begin
  select count(*), count(*) filter (
    where owner_id <> 'ed2e3933-d02e-43c3-99ad-b766343613a7'
  )
  into entry_count, mismatched_entry_count
  from public.daily_entries;

  if entry_count = 0 then
    raise exception 'No existing daily entries found. Verify the owner mapping before pairing.';
  end if;

  if mismatched_entry_count > 0 then
    raise exception 'Not all existing daily entries belong to MeowMeow. Resolve owner mapping before pairing.';
  end if;
end;
$$;

insert into public.transmission_partners(owner_id, partner_id)
values (
  'ed2e3933-d02e-43c3-99ad-b766343613a7',
  'f0c73848-a68d-4133-b108-bced2cdafe49'
)
on conflict (owner_id) do update
set partner_id = excluded.partner_id;

commit;
