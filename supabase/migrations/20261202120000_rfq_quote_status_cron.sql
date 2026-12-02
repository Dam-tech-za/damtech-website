-- Xero quote status -> enquiry list, every 30 minutes, 06:00-19:30 SAST.
-- The job posts to /api/cron/rfq-quote-status/ with the site's CRON_SECRET.
-- Both values live in Supabase Vault, never in this file:
--   ops_cron_url    e.g. https://www.dam-tech.co.za
--   ops_cron_secret the same value as CRON_SECRET on Vercel
-- Until both exist the job does nothing. The route itself also does nothing
-- until RFQ_XERO_STATUS_SYNC_ENABLED=true is set on Vercel.
-- Server-only function: no Data API grants (execute revoked from anon/authenticated).

create or replace function public.ops_post_rfq_quote_status()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'ops_cron_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'ops_cron_secret');
begin
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/api/cron/rfq-quote-status/',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;

revoke all on function public.ops_post_rfq_quote_status() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'rfq-quote-status';
select cron.schedule('rfq-quote-status', '*/30 4-17 * * *', $$select public.ops_post_rfq_quote_status()$$);
