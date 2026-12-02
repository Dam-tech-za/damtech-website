-- One enquiry, several Xero quotes (options A/B, revisions v2).
-- rfqs.xero_quote_* stays the main quote; this table holds every quote on the
-- enquiry, including the main one, so the status sync can attach option
-- quotes to the existing enquiry instead of creating a new one.
-- Server-only (the sync and admin server code use the service role).

create table if not exists public.rfq_xero_quotes (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfqs(id) on delete cascade,
  xero_quote_id text not null unique,
  quote_number text,
  status text,
  is_primary boolean not null default false,
  linked_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rfq_xero_quotes_rfq_idx on public.rfq_xero_quotes (rfq_id);

alter table public.rfq_xero_quotes enable row level security;

revoke all on public.rfq_xero_quotes from anon, authenticated;
grant select, insert, update, delete on public.rfq_xero_quotes to service_role;

drop policy if exists rfq_xero_quotes_service_role on public.rfq_xero_quotes;
create policy rfq_xero_quotes_service_role on public.rfq_xero_quotes
  for all to service_role using (true) with check (true);

-- Option/revision quotes the 2 Dec sync imported as separate enquiries, which
-- the operations session archived with a note naming the parent enquiry:
-- attach each quote to its parent. The archived rows are left as they are.
insert into public.rfq_xero_quotes (rfq_id, xero_quote_id, quote_number, status, is_primary, linked_by)
select parent.id, dup.xero_quote_id, dup.xero_quote_number, dup.xero_quote_status, false, 'archived_duplicate'
from public.rfqs dup
join public.rfqs parent
  on parent.rfq_number = substring(dup.internal_notes from 'option/revision quote of (RFQ-\d{4}-\d{5})')
where dup.source = 'xero_import'
  and dup.status = 'archived'
  and dup.xero_quote_id is not null
on conflict (xero_quote_id) do nothing;

-- Every enquiry's main quote.
insert into public.rfq_xero_quotes (rfq_id, xero_quote_id, quote_number, status, is_primary, linked_by)
select id, xero_quote_id, xero_quote_number, xero_quote_status, true, 'main'
from public.rfqs
where xero_quote_id is not null
on conflict (xero_quote_id) do nothing;
