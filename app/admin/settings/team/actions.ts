"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/auth/audit";
import { resetLinkOrigin } from "@/lib/auth/password-policy";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { normaliseEmail } from "@/lib/auth/types";
import { createSignInLink, isAdminRole, setMemberActive, upsertMember } from "@/lib/auth/team";
import { sendIdempotentResendEmail } from "@/lib/email/resend-idempotent";
import { getQuoteFromEmail, getQuoteReplyToEmail } from "@/lib/email/config";
import { actionFailure, actionSuccess, describeActionError, type AdminActionState } from "@/lib/admin/action-state";

export type InviteState = { ok: boolean; message: string; at: number; link?: string } | null;

const ROLE_WORDS: Record<string, string> = {
  owner: "owner (everything, including the team)",
  admin: "admin (full access, approves quotes)",
  sales: "sales (enquiries, quotes, customers)",
  estimator: "estimator (pricing and quotes)",
  viewer: "viewer (read only)",
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Owner only: add a colleague with a role and create (and optionally email) a one-time sign-in link. */
export async function inviteMemberAction(_state: InviteState, form: FormData): Promise<InviteState> {
  const fail = (message: string): InviteState => ({ ok: false, message, at: Date.now() });
  try {
    const owner = await assertAdmin({ roles: ["owner"] });
    const email = normaliseEmail(String(form.get("email") ?? ""));
    const fullName = String(form.get("full_name") ?? "").trim() || null;
    const role = String(form.get("role") ?? "");
    const sendEmail = form.get("send_email") === "on";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
    if (!isAdminRole(role)) return fail("Choose a role.");

    await upsertMember({ email, fullName, role, invitedBy: owner.profile.id });
    const origin = resetLinkOrigin((await headers()).get("origin"), CANONICAL_ORIGIN);
    const link = await createSignInLink(email, fullName, origin);

    let emailed = false;
    if (sendEmail) {
      const first = fullName?.split(/\s+/)[0];
      const result = await sendIdempotentResendEmail(
        {
          from: `Damtech <${getQuoteFromEmail()}>`,
          to: [email],
          replyTo: getQuoteReplyToEmail(),
          subject: "Your Damtech admin access",
          text: `${first ? `Hello ${first},` : "Hello,"}\n\n${owner.profile.full_name ?? "Damtech"} has given you access to the Damtech admin panel as ${ROLE_WORDS[role]}.\n\nOpen this link to sign in (it works once and expires, ask for a new one if it has):\n${link}\n\nAfterwards sign in at ${origin}/admin/login/ with this email address (password or Google).\n\nDamtech`,
          html: `<p>${first ? `Hello ${escapeHtml(first)},` : "Hello,"}</p><p>${escapeHtml(owner.profile.full_name ?? "Damtech")} has given you access to the Damtech admin panel as <strong>${escapeHtml(ROLE_WORDS[role])}</strong>.</p><p><a href="${escapeHtml(link)}">Open the admin panel</a><br><small>The link works once and expires; ask for a new one if it has.</small></p><p>Afterwards sign in at <a href="${origin}/admin/login/">${origin}/admin/login/</a> with this email address (password or Google).</p><p>Damtech</p>`,
        },
        `team-invite:${email}:${Date.now()}`,
      );
      emailed = result.ok;
    }

    await writeAuditLog({
      actorUserId: owner.user.id,
      actorEmail: owner.profile.email,
      action: "admin_team_invite",
      entityType: "admin_email_allowlist",
      entityId: email,
      afterData: { role, full_name: fullName, emailed },
    });
    revalidatePath("/admin/settings/team/");
    const note = sendEmail ? (emailed ? "Emailed the link." : "The email could not be sent; copy the link below instead.") : "Copy the link below and send it (WhatsApp or email).";
    return { ok: true, message: `${fullName ?? email} can sign in as ${role}. ${note}`, at: Date.now(), link };
  } catch (error) {
    return fail(error instanceof Error && !("code" in error) ? error.message : describeActionError(error));
  }
}

export async function updateMemberAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const owner = await assertAdmin({ roles: ["owner"] });
    const email = normaliseEmail(String(form.get("email") ?? ""));
    const op = String(form.get("op") ?? "");
    if (op === "role") {
      const role = String(form.get("role") ?? "");
      if (!isAdminRole(role)) return actionFailure("Choose a role.");
      const fullName = String(form.get("full_name") ?? "").trim() || null;
      await upsertMember({ email, fullName, role, invitedBy: owner.profile.id });
      await writeAuditLog({ actorUserId: owner.user.id, actorEmail: owner.profile.email, action: "admin_team_role_changed", entityType: "admin_email_allowlist", entityId: email, afterData: { role, full_name: fullName } });
      revalidatePath("/admin/settings/team/");
      return actionSuccess("Saved.");
    }
    if (op === "active" || op === "inactive") {
      if (email === normaliseEmail(owner.profile.email) && op === "inactive") return actionFailure("You cannot switch off your own access.");
      await setMemberActive(email, op === "active");
      await writeAuditLog({ actorUserId: owner.user.id, actorEmail: owner.profile.email, action: op === "active" ? "admin_team_enabled" : "admin_team_disabled", entityType: "admin_email_allowlist", entityId: email });
      revalidatePath("/admin/settings/team/");
      return actionSuccess(op === "active" ? "Access switched on." : "Access switched off. They can no longer sign in.");
    }
    return actionFailure("Unknown change.");
  } catch (error) {
    return actionFailure(error instanceof Error && !("code" in error) ? error.message : describeActionError(error));
  }
}
