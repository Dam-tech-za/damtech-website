# Owner quote archive

The owner can read historic website quotations, export their list and access internal reservoir tools. Everyone uses Xero for new quotations and invoices. The old expiry and reminder routes acknowledge authorised invocations without sending or changing anything. Existing valid customer links retain their view and PDF download only.

Apply the owner quote archive migration with this application revision. The database keeps existing permissive policies, adding restrictive policies for archived rows and the quote PDF bucket. The owner-gated reservoir simulation uses a server-only client. Verify that authenticated staff cannot read archive records, owners can read them and neither can mutate them. Verify the owner simulation, public calculators, active customer links and archived RFQ deletion protection. The earlier security grants migration must remain in force for next_quote_number and get_quote_id_by_token_hash.

## Rollback

Restore the previous application revision and run the following in a transaction only when restoring the previous staff permissions is intended. Confirm whether to resume the old scheduled jobs before redeploying the former Vercel configuration.

```sql
begin;
do $rollback$
declare
  tab text;
  pol text;
begin
  foreach tab in array array['quotes','quote_line_items','quote_communications','quote_events','quote_notification_log']
  loop
    foreach pol in array array['legacy_owner_view','legacy_anon_deny','legacy_no_insert','legacy_no_update','legacy_no_delete']
    loop
      execute format('drop policy if exists %I on public.%I',pol,tab);
    end loop;
  end loop;
  if to_regprocedure('public.reservoir_quote(numeric,integer,boolean,boolean,jsonb)') is not null then
    grant execute on function public.reservoir_quote(numeric,integer,boolean,boolean,jsonb) to authenticated;
  end if;
end;
$rollback$;
drop policy if exists legacy_pdf_owner_view on storage.objects;
drop policy if exists legacy_pdf_anon_deny on storage.objects;
drop policy if exists legacy_pdf_no_insert on storage.objects;
drop policy if exists legacy_pdf_no_update on storage.objects;
drop policy if exists legacy_pdf_no_delete on storage.objects;
commit;
```
