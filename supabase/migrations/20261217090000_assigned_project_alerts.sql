-- Restrict Android interruptions to verified assignments and project holds.
-- Keep the existing Edge Function RPC shape and Android category names.
-- Deploy before the new preference form. No historical activities are replayed.
begin;

alter table public.mobile_notification_prefs
  alter column payment set default false,
  alter column schedule set default true;

-- Widget pulls still show routine project changes. Accounting stays on the dashboard.
create or replace function public.mobile_activity_category(p_kind text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_kind = 'stage.changed' then 'stage'
    when p_kind in ('project.created', 'project.created_from_quote') then 'new_project'
    when p_kind = 'calendar' then 'schedule'
    when p_kind = 'details.updated' then 'details'
    else null
  end;
$$;

-- Use actual transitions, not free-text edits, to emit a single typed event.
create or replace function public.ops_assignment_alert()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.archived_at is not null or new.stage = 'completed' then return new; end if;
  if new.project_lead_id is not null and
    (tg_op = 'INSERT' or old.project_lead_id is distinct from new.project_lead_id) then
    insert into public.ops_project_activity(project_id, actor_label, kind, summary, data)
    values (new.id, 'Assignments', 'work.assigned', 'Project lead assigned',
      jsonb_build_object('lead_id',new.project_lead_id));
  end if;
  if tg_op = 'UPDATE' and new.on_hold and not old.on_hold then
    insert into public.ops_project_activity(project_id, actor_label, kind, summary)
    values (new.id, 'Assignments', 'work.blocked', 'Project placed on hold');
  end if;
  return new;
end $$;
revoke all on function public.ops_assignment_alert() from public, anon, authenticated;
drop trigger if exists ops_assignment_alert on public.ops_projects;
create trigger ops_assignment_alert after insert or update of project_lead_id, on_hold on public.ops_projects
  for each row execute function public.ops_assignment_alert();

-- Match the activity to the booking transaction. A note, title or an
-- unchanged set of crew in another order must not interrupt staff.
create or replace function public.ops_booking_alert_changed(p_data jsonb, p_project uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.ops_bookings b
      join public.ops_booking_audit a on a.booking_id = b.id and a.after->>'version' = b.version::text
      left join public.ops_booking_audit prev on prev.booking_id = b.id
        and prev.after->>'version' = a.before->>'version'
     where b.id::text = p_data->>'booking_id' and b.project_id = p_project
       and b.version::text = p_data->>'booking_version'
       and b.status in ('confirmed','in_progress') and b.end_at > now()
       and (
         a.before is null
         or exists (select 1 from unnest(array['project_id','start_at','end_at','all_day','status']) k
                     where a.before->k is distinct from a.after->k)
         or (prev.after is not null and not (
              (prev.after->'team_ids') @> (a.after->'team_ids')
              and (a.after->'team_ids') @> (prev.after->'team_ids')
         ))
       )
  );
$$;
revoke all on function public.ops_booking_alert_changed(jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ops_booking_alert_changed(jsonb,uuid) to service_role;

-- Don't queue an Edge Function invocation for financial or routine changes.
drop trigger if exists ops_project_activity_push on public.ops_project_activity;
create trigger ops_project_activity_push after insert on public.ops_project_activity
  for each row when (new.kind in ('work.assigned','work.blocked')
    or (new.kind = 'calendar' and public.ops_booking_alert_changed(new.data, new.project_id)))
  execute function public.ops_project_activity_push();

create or replace function public.mobile_push_targets(p_activity_id uuid)
returns table (fcm_token text, user_id uuid, notify boolean, project_id uuid,
               title text, change text, at timestamptz, category text, stage text)
language sql stable security definer set search_path = '' as $$
  with event as (
    select a.kind, a.at, a.data, a.actor_id, p.id, p.stage, p.title, p.project_lead_id
      from public.ops_project_activity a
      join public.ops_projects p on p.id = a.project_id
     where a.id = p_activity_id and p.archived_at is null and p.stage <> 'completed'
       and ((a.kind = 'work.assigned' and a.data->>'lead_id' = p.project_lead_id::text)
         or (a.kind = 'work.blocked' and p.on_hold)
         or (a.kind = 'calendar' and public.ops_booking_alert_changed(a.data, a.project_id)))
  )
  select d.fcm_token, d.user_id, true, e.id,
         left(public.mobile_strip_amounts(e.title),60),
         case e.kind when 'work.blocked' then 'Project placed on hold'
           when 'work.assigned' then 'You are the project lead'
           else 'Check your confirmed booking' end,
         e.at, case e.kind when 'work.blocked' then 'stage'
           when 'work.assigned' then 'new_project' else 'schedule' end, e.stage
    from event e
    cross join public.mobile_devices d
    join public.admin_profiles ap on ap.id = d.user_id and ap.is_active
    left join public.mobile_notification_prefs prefs on prefs.user_id = d.user_id
   where d.revoked_at is null and d.user_id is distinct from e.actor_id
     and case e.kind when 'work.blocked' then coalesce(prefs.stage,true)
       when 'work.assigned' then coalesce(prefs.new_project,true)
       when 'calendar' then coalesce(prefs.schedule,true)
       else false end
     and (
       (ap.role::text in ('owner','admin','estimator','sales') and e.project_lead_id = ap.id)
       or (ap.role::text in ('owner','admin','viewer') and e.kind in ('work.blocked','calendar') and exists (
         select 1
           from public.ops_bookings b
           join public.ops_booking_teams bt on bt.booking_id = b.id
           join public.ops_team_members m on m.team_id = bt.team_id
          where b.project_id = e.id and b.status in ('confirmed','in_progress') and b.end_at > now()
            and (e.kind = 'work.blocked' or b.id::text = e.data->>'booking_id')
            and m.user_id = d.user_id
            and (m.valid_from is null or m.valid_from <= (now() at time zone 'Africa/Johannesburg')::date)
            and (m.valid_until is null or m.valid_until >= (now() at time zone 'Africa/Johannesburg')::date)
       ))
     );
$$;
revoke all on function public.mobile_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.mobile_push_targets(uuid) to service_role;

commit;
