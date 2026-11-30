-- DamTech Ops Android app: devices, per-user notification switches, role scoping, push trigger.
-- Approved by André 30 Nov 2026 (YES to Firebase, signing key, migration + function, website brief).
-- Applied to "Damtech Admin" as migration "mobile_app_push"; copy into damtech-website/supabase/migrations.
-- Project: ziyjuftbbrjqerjlitav ("Damtech Admin").
-- Rollback: drop trigger ops_project_activity_push on public.ops_project_activity;
--           drop function public.ops_project_activity_push(); drop function public.mobile_push_targets(uuid);
--           drop function public.ops_push_verify(text);
--           drop table public.mobile_notification_prefs; drop table public.mobile_devices;
-- Project leads: ops_projects.project_lead_id already references admin_profiles(id) (the lead's login).
-- Vault secrets (created separately, value generated in the database, never shown):
--   ops_push_url, ops_push_secret.

-- 2. One row per phone.
create table if not exists public.mobile_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.admin_profiles(id) on delete cascade,
  fcm_token text not null unique,
  platform text not null default 'android' check (platform = 'android'),
  app_version text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists mobile_devices_user_idx on public.mobile_devices (user_id) where revoked_at is null;
alter table public.mobile_devices enable row level security;
create policy mobile_devices_own on public.mobile_devices
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.mobile_devices to authenticated, service_role;

-- 3. Notification on/off switches per user (André's defaults: stage, payment, new project ON).
--    Xero sync/restore runs and the daily/weekly reminder emails never push.
create table if not exists public.mobile_notification_prefs (
  user_id uuid primary key references public.admin_profiles(id) on delete cascade,
  stage boolean not null default true,
  payment boolean not null default true,
  new_project boolean not null default true,
  schedule boolean not null default false,
  invoice boolean not null default false,
  details boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.mobile_notification_prefs enable row level security;
create policy mobile_prefs_own on public.mobile_notification_prefs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.mobile_notification_prefs to authenticated, service_role;

-- 4. Who receives an activity event, and whether it rings (notify) or only updates the widget.
create or replace function public.mobile_push_targets(p_activity_id uuid)
returns table (fcm_token text, user_id uuid, notify boolean, project_id uuid,
               title text, change text, at timestamptz)
language sql stable security definer set search_path = public as $$
  with ev as (
    select a.id, a.project_id, a.at, a.kind,
           case
             when a.kind = 'stage.changed' then 'stage'
             when a.kind = 'payment.status_changed' then 'payment'
             when a.kind in ('project.created', 'project.created_from_quote') then 'new_project'
             when a.kind = 'calendar' then 'schedule'
             when a.kind in ('invoice.linked', 'invoice.linked_manually') then 'invoice'
             when a.kind = 'details.updated' then 'details'
             else null              -- xero_restore, xero.review_applied, anything new: never pushed
           end as category,
           -- No rand amounts in pushes: drop "(R… paid, R… due)" and stray "R123.45".
           btrim(regexp_replace(regexp_replace(coalesce(a.summary, ''), '\s*\([^)]*R\s?[0-9][^)]*\)', '', 'g'),
                                '\s*R\s?[0-9][0-9 ,]*(\.[0-9]{2})?', '', 'g')) as change
    from ops_project_activity a
    where a.id = p_activity_id
  ),
  proj as (
    select p.id, p.title, p.project_lead_id from ops_projects p join ev on ev.project_id = p.id
  ),
  crew_users as (   -- users in a team booked on this project
    select distinct m.user_id
    from ops_bookings b
    join ops_booking_teams bt on bt.booking_id = b.id
    join ops_team_members m on m.team_id = bt.team_id
    join ev on ev.project_id = b.project_id
    where m.user_id is not null
      and (m.valid_until is null or m.valid_until >= current_date)
  ),
  allowed as (
    select ap.id as user_id
    from admin_profiles ap, ev, proj
    where ap.is_active and ev.category is not null
      and case
            when ap.role::text in ('owner', 'admin') then true
            when ap.role::text in ('sales', 'estimator') then   -- project leads: own projects
                 proj.project_lead_id = ap.id
            when ap.role::text = 'viewer' then   -- crew: own jobs, stage/schedule only
                 ev.category in ('stage', 'schedule') and ap.id in (select user_id from crew_users)
            else false
          end
  )
  select d.fcm_token, d.user_id,
         case ev.category
           when 'stage' then coalesce(pr.stage, true)
           when 'payment' then coalesce(pr.payment, true)
           when 'new_project' then coalesce(pr.new_project, true)
           when 'schedule' then coalesce(pr.schedule, false)
           when 'invoice' then coalesce(pr.invoice, false)
           when 'details' then coalesce(pr.details, false)
           else false
         end as notify,
         ev.project_id, left(proj.title, 60), left(ev.change, 90), ev.at
  from allowed al
  join mobile_devices d on d.user_id = al.user_id and d.revoked_at is null
  left join mobile_notification_prefs pr on pr.user_id = al.user_id
  cross join ev cross join proj;
$$;
revoke all on function public.mobile_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.mobile_push_targets(uuid) to service_role;

-- 5. The Edge Function checks the caller's secret against Vault (no copy of it outside the database).
create or replace function public.ops_push_verify(p_secret text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_secret <> '' and p_secret = (
    select decrypted_secret from vault.decrypted_secrets where name = 'ops_push_secret'), false);
$$;
revoke all on function public.ops_push_verify(text) from public, anon, authenticated;
grant execute on function public.ops_push_verify(text) to service_role;

-- 6. New activity row -> call the ops-push Edge Function (pg_net, async; never blocks the save).
--    URL and shared secret live in Supabase Vault (names below), not in this file.
create or replace function public.ops_project_activity_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'ops_push_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'ops_push_secret');
begin
  if v_url is null or v_key is null then
    return new;   -- not configured yet: do nothing
  end if;
  begin
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-push-secret', v_key),
      body := jsonb_build_object('activity_id', new.id)
    );
  exception when others then
    raise warning 'ops-push not queued: %', sqlerrm;   -- a push problem never blocks a project save
  end;
  return new;
end $$;
revoke all on function public.ops_project_activity_push() from public, anon, authenticated;

drop trigger if exists ops_project_activity_push on public.ops_project_activity;
create trigger ops_project_activity_push
  after insert on public.ops_project_activity
  for each row execute function public.ops_project_activity_push();
