-- Aggregate only. No event rows, client IDs, URLs with parameters, or request headers.
create table public.daily_public_views (
  day date not null,
  page text not null check (length(page) <= 200 and page ~ '^/[a-z0-9/-]*$'),
  views bigint not null default 1 check (views > 0),
  primary key (day, page)
);
alter table public.daily_public_views enable row level security;
revoke all on public.daily_public_views from public, anon, authenticated, service_role;
grant select, insert, update (views) on public.daily_public_views to service_role;

create function public.increment_public_view(p_page text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.daily_public_views as totals (day, page)
  values ((now() at time zone 'Africa/Johannesburg')::date, p_page)
  on conflict (day, page) do update set views = totals.views + 1;
$$;

-- Group in Postgres so the REST row cap cannot silently truncate daily results.
create function public.public_view_report()
returns table (day date, page text, views bigint)
language sql stable security invoker set search_path = '' as $$
  select v.day, v.page, sum(v.views)::bigint
  from public.daily_public_views v
  where v.day between (now() at time zone 'Africa/Johannesburg')::date - 27
                  and (now() at time zone 'Africa/Johannesburg')::date
  group by grouping sets ((v.day), (v.page));
$$;
revoke all on function public.increment_public_view(text), public.public_view_report() from public, anon, authenticated;
grant execute on function public.increment_public_view(text), public.public_view_report() to service_role;
