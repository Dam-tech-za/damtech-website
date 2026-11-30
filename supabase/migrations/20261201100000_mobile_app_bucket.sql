-- "Install Damtech App" page: private bucket for the DamTech Ops APK.
-- Only server code (service role) reads or writes it: uploads go through a
-- one-time signed upload link (owner/admin), downloads through a two-minute
-- signed link handed out by /admin/app/download/ to signed-in admin users.
-- No policies for anon/authenticated on purpose. Safe to re-run.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mobile-app',
  'mobile-app',
  false,
  52428800,
  array['application/vnd.android.package-archive', 'application/json']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
