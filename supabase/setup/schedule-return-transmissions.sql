-- Run manually in the existing project's SQL editor AFTER deploying the worker.
-- Enable Supabase Cron (pg_cron), pg_net, and Vault first.
-- Create these secrets in Vault before running:
--   fmc_project_url: https://YOUR_PROJECT_REF.supabase.co
--   fmc_return_delivery_secret: same random value as Edge Function RETURN_DELIVERY_SECRET
-- Keep real secret values out of this file and Git.
begin;

do $$
declare
  project_url text;
  delivery_secret text;
begin
  select decrypted_secret into project_url from vault.decrypted_secrets
    where name = 'fmc_project_url';
  select decrypted_secret into delivery_secret from vault.decrypted_secrets
    where name = 'fmc_return_delivery_secret';
  if project_url is null or project_url !~ '^https://[a-z0-9]+\.supabase\.co$'
    or project_url like '%YOUR_PROJECT_REF%'
    or delivery_secret is null or length(delivery_secret) < 32
    or delivery_secret like 'STUB_ONLY%' then
    raise exception 'Fill in the real FMC project URL and random delivery secret in Vault first.';
  end if;
end;
$$;

-- Re-running updates the named job instead of creating another schedule.
select cron.unschedule(jobid)
from cron.job
where jobname = 'fmc-deliver-return-transmissions';

select cron.schedule(
  'fmc-deliver-return-transmissions',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets
        where name = 'fmc_project_url') || '/functions/v1/deliver-return-transmissions',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
          where name = 'fmc_return_delivery_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 90000
    );
  $job$
);
commit;

-- Inspect: select jobid, jobname, schedule, active from cron.job
--         where jobname = 'fmc-deliver-return-transmissions';
-- Pause:  update cron.job set active = false
--         where jobname = 'fmc-deliver-return-transmissions';
