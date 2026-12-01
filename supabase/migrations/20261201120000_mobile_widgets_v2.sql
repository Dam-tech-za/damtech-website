-- DamTech Ops app v2 widgets: device key, category/stage on pushes, widget data (updates, bookings, stage counts).
-- Additive. Project: ziyjuftbbrjqerjlitav ("Damtech Admin"). Copy into damtech-website/supabase/migrations for the record.
-- Rollback: drop function public.mobile_widget_data(text, text); drop function public.mobile_visible_projects(uuid);
--           restore mobile_push_targets from 20261201090000_mobile_app_push.sql;
--           drop function public.mobile_activity_category(text); drop function public.mobile_strip_amounts(text);
--           alter table public.mobile_devices drop column widget_key_hash;

-- 1. Per-phone widget key (the app makes a random key; only its SHA-256 is stored here).
alter table public.mobile_devices add column if not exists widget_key_hash text;

-- 2. Shared helpers (same rules as before, now in one place).
create or replace function public.mobile_activity_category(p_kind text)
returns text language sql immutable as $$
  select case
    when p_kind = 'stage.changed' then 'stage'
    when p_kind = 'payment.status_changed' then 'payment'
    when p_kind in ('project.created', 'project.created_from_quote') then 'new_project'
    when p_kind = 'calendar' then 'schedule'
    when p_kind in ('invoice.linked', 'invoice.linked_manually') then 'invoice'
    when p_kind = 'details.updated' then 'details'
    else null   -- xero_restore, xero.review_applied, anything new: never shown or pushed
  end;
$$;

create or replace function public.mobile_strip_amounts(p_text text)
returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(coalesce(p_text, ''), '\s*\([^)]*R\s?[0-9][^)]*\)', '', 'g'),
                              '\s*R\s?[0-9][0-9 ,]*(\.[0-9]{2})?', '', 'g'));
$$;

-- 3. Projects a user may see on the phone (same scoping as the website, lib/mobile/scope.ts).
create or replace function public.mobile_visible_projects(p_user uuid)
returns table (project_id uuid, crew boolean)
language sql stable security definer set search_path = public as $$
  with me as (select id, role::text as role from admin_profiles where id = p_user and is_active)
  select p.id, false from ops_projects p, me
   where me.role in ('owner', 'admin')
  union
  select p.id, false from ops_projects p, me
   where me.role in ('sales', 'estimator') and p.project_lead_id = me.id
  union
  select distinct b.project_id, true
    from me
    join ops_team_members m on m.user_id = me.id and (m.valid_until is null or m.valid_until >= current_date)
    join ops_booking_teams bt on bt.team_id = m.team_id
    join ops_bookings b on b.id = bt.booking_id and b.status <> 'cancelled'
   where me.role = 'viewer' and b.project_id is not null;
$$;
revoke all on function public.mobile_visible_projects(uuid) from public, anon, authenticated;
grant execute on function public.mobile_visible_projects(uuid) to service_role;

-- 4. Push targets now also carry category and project stage (widget colours and filters).
drop function if exists public.mobile_push_targets(uuid);
create function public.mobile_push_targets(p_activity_id uuid)
returns table (fcm_token text, user_id uuid, notify boolean, project_id uuid,
               title text, change text, at timestamptz, category text, stage text)
language sql stable security definer set search_path = public as $$
  with ev as (
    select a.id, a.project_id, a.at, mobile_activity_category(a.kind) as category,
           mobile_strip_amounts(a.summary) as change
    from ops_project_activity a where a.id = p_activity_id
  ),
  proj as (select p.id, p.title, p.stage from ops_projects p join ev on ev.project_id = p.id),
  allowed as (
    select d.user_id, v.crew
    from mobile_devices d
    cross join ev
    join lateral mobile_visible_projects(d.user_id) v on v.project_id = ev.project_id
    where d.revoked_at is null and ev.category is not null
      and (not v.crew or ev.category in ('stage', 'schedule'))   -- crew: never payments
    group by d.user_id, v.crew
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
         end,
         ev.project_id, left(proj.title, 60), left(ev.change, 90), ev.at, ev.category, proj.stage
  from allowed al
  join mobile_devices d on d.user_id = al.user_id and d.revoked_at is null
  left join mobile_notification_prefs pr on pr.user_id = al.user_id
  cross join ev cross join proj;
$$;
revoke all on function public.mobile_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.mobile_push_targets(uuid) to service_role;

-- 5. Everything the widgets show, for one phone (checked by token + key). Null when the key is wrong.
create or replace function public.mobile_widget_data(p_token text, p_key text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user uuid;
  v_out jsonb;
begin
  if coalesce(p_token, '') = '' or coalesce(p_key, '') = '' then return null; end if;
  select d.user_id into v_user
    from mobile_devices d join admin_profiles ap on ap.id = d.user_id and ap.is_active
   where d.fcm_token = p_token and d.revoked_at is null
     and d.widget_key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex');
  if v_user is null then return null; end if;

  update mobile_devices set last_seen_at = now() where fcm_token = p_token;

  with vis as (select project_id, bool_or(crew) as crew from mobile_visible_projects(v_user) group by project_id),
  upd as (
    select a.id, a.project_id, a.at, mobile_activity_category(a.kind) as category,
           left(mobile_strip_amounts(a.summary), 90) as change, left(p.title, 60) as title, p.stage
      from ops_project_activity a
      join vis on vis.project_id = a.project_id
      join ops_projects p on p.id = a.project_id
     where mobile_activity_category(a.kind) is not null
       and (not vis.crew or mobile_activity_category(a.kind) in ('stage', 'schedule'))
     order by a.at desc limit 30
  ),
  bk as (
    select b.id, b.project_id, b.kind, b.status, b.start_at, b.end_at, b.all_day,
           left(coalesce(nullif(btrim(b.title), ''), p.title, initcap(replace(b.kind, '_', ' '))), 60) as title,
           p.stage,
           (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'colour', t.colour) order by t.sort_order), '[]'::jsonb)
              from ops_booking_teams bt join ops_teams t on t.id = bt.team_id where bt.booking_id = b.id) as teams
      from ops_bookings b
      left join ops_projects p on p.id = b.project_id
     where b.status <> 'cancelled'
       and b.end_at >= date_trunc('month', now() at time zone 'Africa/Johannesburg') at time zone 'Africa/Johannesburg'
       and b.start_at < now() + interval '45 days'
       and (
         exists (select 1 from admin_profiles ap where ap.id = v_user and ap.role::text in ('owner', 'admin'))
         or b.project_id in (select project_id from vis where not crew)
         or exists (select 1 from ops_booking_teams bt join ops_team_members m on m.team_id = bt.team_id
                     where bt.booking_id = b.id and m.user_id = v_user
                       and (m.valid_until is null or m.valid_until >= current_date))
       )
     order by b.start_at limit 120
  ),
  cnt as (
    select p.stage, count(*) as n
      from ops_projects p join vis on vis.project_id = p.id
     where p.archived_at is null and p.stage <> 'completed'
     group by p.stage
  )
  select jsonb_build_object(
    'generated_at', now(),
    'updates', coalesce((select jsonb_agg(to_jsonb(upd) order by upd.at desc) from upd), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(to_jsonb(bk) order by bk.start_at) from bk), '[]'::jsonb),
    'counts', coalesce((select jsonb_object_agg(stage, n) from cnt), '{}'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.mobile_widget_data(text, text) from public, anon, authenticated;
grant execute on function public.mobile_widget_data(text, text) to service_role;
