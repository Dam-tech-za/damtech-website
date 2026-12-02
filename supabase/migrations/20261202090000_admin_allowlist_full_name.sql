-- Team invites (owner): the allowlist carries the name the owner gives a colleague,
-- so the admin profile shows that name instead of the Google account name.
-- Additive only; the table's existing RLS, grants and policies are unchanged.
alter table public.admin_email_allowlist add column if not exists full_name text;
alter table public.admin_email_allowlist add column if not exists invited_at timestamptz;
