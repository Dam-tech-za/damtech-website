import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import { AdminActionForm, AdminErrorState, AdminPageHeader, AdminPanel, AdminStatusBadge, AdminSubmitButton } from "@/components/admin/ui";
import { InviteForm } from "@/components/admin/team/InviteForm";
import { listTeam, type TeamMember } from "@/lib/auth/team";
import { ADMIN_ROLES, normaliseEmail } from "@/lib/auth/types";
import { inviteMemberAction, updateMemberAction } from "./actions";

export const metadata: Metadata = { title: "Team" };

const when = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }) : "never";

export default async function TeamPage() {
  const owner = await requireAdmin({ roles: ["owner"] });
  let team: TeamMember[] = [];
  try {
    team = await listTeam();
  } catch (error) {
    return <AdminErrorState title="Could not load the team" message={error instanceof Error ? error.message : "Try again."} />;
  }
  const me = normaliseEmail(owner.profile.email);
  return (
    <div className="admin-stack--page">
      <AdminPageHeader title="Team" description="Who can sign in to the admin panel, and with which role. Only the owner sees this page." />

      <AdminPanel title="Invite a colleague" description="Creates a one-time sign-in link. They can sign in with that email address afterwards (password or Google).">
        <InviteForm action={inviteMemberAction} />
      </AdminPanel>

      <AdminPanel title="People with access">
        <ul className="team-list">
          {team.map((m) => (
            <li key={m.email} className={m.is_active ? "" : "team-list__off"}>
              <div className="team-list__who">
                <strong>{m.full_name ?? m.email}</strong>
                <span>{m.email}</span>
                <span>
                  <AdminStatusBadge status={m.is_active ? "active" : "inactive"} label={m.is_active ? m.role : "switched off"} />{" "}
                  {m.signed_in ? `Last sign-in ${when(m.last_login_at)}` : m.invited_at ? `Invited ${when(m.invited_at)}, not signed in yet` : "Not signed in yet"}
                </span>
              </div>
              {m.email === me ? (
                <p className="admin-empty__hint">This is you.</p>
              ) : (
                <div className="team-list__actions">
                  <AdminActionForm action={updateMemberAction} className="team-list__role">
                    <input type="hidden" name="email" value={m.email} />
                    <input type="hidden" name="op" value="role" />
                    <input name="full_name" className="admin-input" defaultValue={m.full_name ?? ""} aria-label={`Name for ${m.email}`} />
                    <select name="role" className="admin-input" defaultValue={m.role} aria-label={`Role for ${m.email}`}>
                      {ADMIN_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <AdminSubmitButton variant="secondary">Save</AdminSubmitButton>
                  </AdminActionForm>
                  <AdminActionForm
                    action={updateMemberAction}
                    confirmMessage={m.is_active ? `Switch off access for ${m.full_name ?? m.email}?` : undefined}
                  >
                    <input type="hidden" name="email" value={m.email} />
                    <input type="hidden" name="op" value={m.is_active ? "inactive" : "active"} />
                    <AdminSubmitButton variant={m.is_active ? "outline" : "secondary"}>{m.is_active ? "Switch off" : "Switch on"}</AdminSubmitButton>
                  </AdminActionForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      </AdminPanel>
    </div>
  );
}
