-- Automated operations, Phase 1 foundation (plan: docs/operations/automated-operations-build-plan.md).
-- Additive only: new tables, no change to existing ones.
-- All tables are server-only: admin code checks the role, then uses the service role
-- (same as liner_courier_quotes). RLS is on with no anon/authenticated access.
-- No rates, costs or margins are in this file (public repository): parameter versions and
-- rule values are loaded separately from the private operations repository.

-- ---------------------------------------------------------------- pricing parameter versions
create table if not exists public.pricing_parameter_versions (
  id uuid primary key default gen_random_uuid(),
  engine text not null,
  version text not null,
  params jsonb not null,
  status text not null default 'draft',
  source text,
  approved_by uuid references public.admin_profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint pricing_parameter_versions_engine_check
    check (engine in ('pvc', 'torch_on', 'hdpe', 'ringbeam', 'reservoir', 'reservoir_aluzinc', 'reservoir_hdpe_liner')),
  constraint pricing_parameter_versions_status_check check (status in ('draft', 'active', 'retired')),
  constraint pricing_parameter_versions_unique unique (engine, version)
);
-- one active version per engine
create unique index if not exists pricing_parameter_versions_active_uidx
  on public.pricing_parameter_versions (engine) where status = 'active';
comment on table public.pricing_parameter_versions is
  'Versioned calculator parameters (rates, GP scales, geometry). Historic versions kept so old quotes replay. Server only.';

-- ---------------------------------------------------------------- own stock (HDPE 1.0 mm lot)
create table if not exists public.ops_stock_ledgers (
  ledger text primary key,
  lot text,
  received_m2 numeric(12, 2) not null,
  roll_m2 numeric(10, 2),
  created_at timestamptz not null default now()
);
create table if not exists public.ops_stock_issues (
  id uuid primary key default gen_random_uuid(),
  ledger text not null references public.ops_stock_ledgers (ledger) on delete restrict,
  m2 numeric(12, 2) not null check (m2 > 0),
  ref text not null,
  issued_by uuid references public.admin_profiles (id) on delete set null,
  issued_at timestamptz not null default now()
);
create index if not exists ops_stock_issues_ledger_idx on public.ops_stock_issues (ledger);
comment on table public.ops_stock_ledgers is 'Own stock lots the HDPE calculator may price from. Issue stock only on a paid order, never on a quote.';

-- ---------------------------------------------------------------- owner rules (settings)
create table if not exists public.ops_rules (
  key text primary key,
  value jsonb not null,
  version integer not null default 1,
  note text,
  changed_by uuid references public.admin_profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create table if not exists public.ops_rule_history (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  value jsonb not null,
  version integer not null,
  note text,
  changed_by uuid references public.admin_profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists ops_rule_history_key_idx on public.ops_rule_history (key, version desc);
comment on table public.ops_rules is
  'Owner decisions as editable settings (GP targets, distance and truck rules, bases, kill switch auto_send_enabled). Every change is copied to ops_rule_history.';

-- the kill switch exists from the start and is OFF
insert into public.ops_rules (key, value, note)
values ('auto_send_enabled', 'false'::jsonb, 'Global kill switch. While false, every quote goes to the approval inbox.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- authority matrix
create table if not exists public.ops_authority_rules (
  id uuid primary key default gen_random_uuid(),
  position integer not null,
  name text not null,
  product text,
  conditions jsonb not null default '{}'::jsonb,
  action text not null,
  enabled boolean not null default true,
  note text,
  changed_by uuid references public.admin_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ops_authority_rules_action_check check (action in ('auto_send', 'inbox'))
);
create index if not exists ops_authority_rules_position_idx on public.ops_authority_rules (position);
comment on table public.ops_authority_rules is
  'Who may send without the owner: ordered rules, first match wins. auto_send only takes effect when ops_rules.auto_send_enabled is true.';

-- ---------------------------------------------------------------- quote pipeline
create table if not exists public.ops_quote_runs (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid references public.rfqs (id) on delete set null,
  quote_id uuid references public.quotes (id) on delete set null,
  stage text not null default 'received',
  engine text,
  parameter_version text,
  calculator_input jsonb,
  calculator_output jsonb,
  enrichment jsonb not null default '{}'::jsonb,
  review jsonb,
  authority jsonb,
  xero_quote_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ops_quote_runs_stage_check check (stage in (
    'received', 'enriched', 'priced', 'reviewed', 'awaiting_approval', 'approved', 'sent',
    'accepted', 'declined', 'expired', 'rejected', 'failed'))
);
create index if not exists ops_quote_runs_rfq_idx on public.ops_quote_runs (rfq_id);
create index if not exists ops_quote_runs_quote_idx on public.ops_quote_runs (quote_id);
create index if not exists ops_quote_runs_stage_idx on public.ops_quote_runs (stage, created_at desc);
comment on table public.ops_quote_runs is
  'One automated pricing run per enquiry: enrichment, calculator input/output, review findings and the authority decision.';

-- ---------------------------------------------------------------- approval inbox
create table if not exists public.ops_approvals (
  id uuid primary key default gen_random_uuid(),
  quote_run_id uuid not null references public.ops_quote_runs (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete set null,
  status text not null default 'pending',
  reasons jsonb not null default '[]'::jsonb,
  total_incl_vat numeric(14, 2),
  gp_pct numeric(7, 2),
  gp_per_site_day numeric(14, 2),
  distance_km numeric(10, 1),
  decided_by uuid references public.admin_profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  edits jsonb,
  approved_total_incl_vat numeric(14, 2),
  notified_at timestamptz,
  renotified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ops_approvals_status_check check (status in ('pending', 'approved', 'rejected', 'sent', 'failed'))
);
create index if not exists ops_approvals_status_idx on public.ops_approvals (status, created_at);
create unique index if not exists ops_approvals_open_per_run_uidx on public.ops_approvals (quote_run_id) where status = 'pending';
comment on table public.ops_approvals is
  'Approval inbox items: why the quote needs a full-access admin, the decision and any edits. The approved total is what the Xero bridge checks before sending.';

-- ---------------------------------------------------------------- shadow mode (Phase 2)
create table if not exists public.ops_shadow_decisions (
  id uuid primary key default gen_random_uuid(),
  quote_run_id uuid not null references public.ops_quote_runs (id) on delete cascade,
  authority_rule_id uuid references public.ops_authority_rules (id) on delete set null,
  system_decision text not null,
  owner_decision text,
  agree boolean,
  created_at timestamptz not null default now(),
  constraint ops_shadow_system_check check (system_decision in ('auto_send', 'inbox')),
  constraint ops_shadow_owner_check check (owner_decision is null or owner_decision in ('sent_unchanged', 'edited', 'rejected'))
);
create index if not exists ops_shadow_decisions_rule_idx on public.ops_shadow_decisions (authority_rule_id, created_at);

-- ---------------------------------------------------------------- access: server only
do $$
declare t text;
begin
  foreach t in array array[
    'pricing_parameter_versions', 'ops_stock_ledgers', 'ops_stock_issues', 'ops_rules', 'ops_rule_history',
    'ops_authority_rules', 'ops_quote_runs', 'ops_approvals', 'ops_shadow_decisions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_service_role', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service_role', t);
  end loop;
end $$;
