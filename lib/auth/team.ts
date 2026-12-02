/**
 * Team (owner only): who may sign in to the admin, with which role, and
 * one-time sign-in links for new colleagues. Service role; callers check
 * that the signed-in admin is the owner first.
 */
import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { ADMIN_ROLES, normaliseEmail, type AdminRole } from "./types";

export type TeamMember = {
  email: string;
  full_name: string | null;
  role: AdminRole;
  is_active: boolean;
  invited_at: string | null;
  last_login_at: string | null;
  signed_in: boolean;
};

export const isAdminRole = (v: unknown): v is AdminRole => typeof v === "string" && (ADMIN_ROLES as readonly string[]).includes(v);

export async function listTeam(): Promise<TeamMember[]> {
  const db = createServiceRoleClient();
  const [{ data: allow, error }, { data: profiles, error: pErr }] = await Promise.all([
    db.from("admin_email_allowlist").select("email, full_name, assigned_role, is_active, invited_at").order("email"),
    db.from("admin_profiles").select("email, full_name, last_login_at"),
  ]);
  if (error || pErr) throw new Error((error ?? pErr)!.message);
  const byEmail = new Map((profiles ?? []).map((p) => [p.email, p]));
  return (allow ?? []).map((a) => {
    const p = byEmail.get(a.email);
    return {
      email: a.email,
      full_name: a.full_name ?? p?.full_name ?? null,
      role: isAdminRole(a.assigned_role) ? a.assigned_role : "viewer",
      is_active: a.is_active,
      invited_at: a.invited_at,
      last_login_at: p?.last_login_at ?? null,
      signed_in: Boolean(p),
    };
  });
}

async function activeOwnerCount(): Promise<number> {
  const db = createServiceRoleClient();
  const { count } = await db.from("admin_email_allowlist").select("email", { count: "exact", head: true }).eq("assigned_role", "owner").eq("is_active", true);
  return count ?? 0;
}

/** Add or update a colleague on the allowlist; the profile follows straight away. */
export async function upsertMember(input: { email: string; fullName: string | null; role: AdminRole; invitedBy: string }): Promise<void> {
  const db = createServiceRoleClient();
  const email = normaliseEmail(input.email);
  const { data: current } = await db.from("admin_email_allowlist").select("assigned_role, is_active").eq("email", email).maybeSingle();
  if (current?.assigned_role === "owner" && current.is_active && input.role !== "owner" && (await activeOwnerCount()) <= 1) {
    throw new Error("There must always be one owner. Make someone else the owner first.");
  }
  const { error } = await db.from("admin_email_allowlist").upsert(
    { email, full_name: input.fullName, assigned_role: input.role, is_active: true, invited_by: input.invitedBy, invited_at: new Date().toISOString() },
    { onConflict: "email" },
  );
  if (error) throw new Error(error.message);
  const profileUpdate: Record<string, unknown> = { role: input.role, is_active: true, updated_at: new Date().toISOString() };
  if (input.fullName) profileUpdate.full_name = input.fullName;
  await db.from("admin_profiles").update(profileUpdate).eq("email", email);
}

export async function setMemberActive(email: string, active: boolean): Promise<void> {
  const db = createServiceRoleClient();
  const e = normaliseEmail(email);
  const { data: current } = await db.from("admin_email_allowlist").select("assigned_role, is_active").eq("email", e).maybeSingle();
  if (!current) throw new Error("That person is not on the team list.");
  if (!active && current.assigned_role === "owner" && current.is_active && (await activeOwnerCount()) <= 1) {
    throw new Error("The only owner cannot be switched off.");
  }
  const { error } = await db.from("admin_email_allowlist").update({ is_active: active }).eq("email", e);
  if (error) throw new Error(error.message);
  await db.from("admin_profiles").update({ is_active: active, updated_at: new Date().toISOString() }).eq("email", e);
}

/**
 * A one-time sign-in link. New people get an invite (they then choose a
 * password; Google sign-in also works); people who already have a login get a
 * magic link. The link goes through /auth/callback, so the allowlist and the
 * authenticator-code step still apply.
 */
export async function createSignInLink(email: string, fullName: string | null, origin: string): Promise<string> {
  const db = createServiceRoleClient();
  const e = normaliseEmail(email);
  let type: "invite" | "magiclink" = "invite";
  let { data, error } = await db.auth.admin.generateLink({ type: "invite", email: e, options: { data: fullName ? { full_name: fullName } : undefined } });
  if (error) {
    type = "magiclink";
    ({ data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: e }));
  }
  const hash = data?.properties?.hashed_token;
  if (error || !hash) throw new Error("The sign-in link could not be created.");
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("token_hash", hash);
  url.searchParams.set("type", type);
  url.searchParams.set("next", type === "invite" ? "/admin/reset-password/" : "/admin/");
  return url.toString();
}
