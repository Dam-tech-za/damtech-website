-- Additional restrictive policies narrow existing staff grants. Keep service
-- access for the token-validated customer view and quote PDF downloads.
do $archive$
declare
  tab text;
begin
  foreach tab in array array['quotes','quote_line_items','quote_communications','quote_events','quote_notification_log']
  loop
    if not exists (
      select 1 from pg_class where oid = to_regclass('public.' || tab) and relrowsecurity
    ) then
      raise exception 'Missing table or disabled RLS on %', tab;
    end if;
    execute format('create policy legacy_owner_view on public.%I as restrictive for select to authenticated using ((select public.has_admin_role(array[''owner'']::public.admin_role[])))',tab);
    execute format('create policy legacy_anon_deny on public.%I as restrictive for select to anon using (false)',tab);
    execute format('create policy legacy_no_insert on public.%I as restrictive for insert to authenticated, anon with check (false)',tab);
    execute format('create policy legacy_no_update on public.%I as restrictive for update to authenticated, anon using (false) with check (false)',tab);
    execute format('create policy legacy_no_delete on public.%I as restrictive for delete to authenticated, anon using (false)',tab);
  end loop;
  -- Installed separately in the pricing environment. Public calculators do
  -- not use this internal price simulation. The owner page calls it server-side.
  if to_regprocedure('public.reservoir_quote(numeric,integer,boolean,boolean,jsonb)') is not null then
    revoke execute on function public.reservoir_quote(numeric,integer,boolean,boolean,jsonb) from public, anon, authenticated;
    grant execute on function public.reservoir_quote(numeric,integer,boolean,boolean,jsonb) to service_role;
  end if;
end;
$archive$;

create policy legacy_pdf_owner_view on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'quote-pdfs' or (select public.has_admin_role(array['owner']::public.admin_role[])));
create policy legacy_pdf_anon_deny on storage.objects as restrictive for select to anon
  using (bucket_id <> 'quote-pdfs');
create policy legacy_pdf_no_insert on storage.objects as restrictive for insert to authenticated, anon
  with check (bucket_id <> 'quote-pdfs');
create policy legacy_pdf_no_update on storage.objects as restrictive for update to authenticated, anon
  using (bucket_id <> 'quote-pdfs') with check (bucket_id <> 'quote-pdfs');
create policy legacy_pdf_no_delete on storage.objects as restrictive for delete to authenticated, anon
  using (bucket_id <> 'quote-pdfs');
