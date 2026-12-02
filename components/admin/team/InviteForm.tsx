"use client";

import { useActionState, useState } from "react";
import type { InviteState } from "@/app/admin/settings/team/actions";

const ROLES = [
  ["admin", "Admin: full access, approves quotes"],
  ["sales", "Sales: enquiries, quotes, customers"],
  ["estimator", "Estimator: pricing and quotes"],
  ["viewer", "Viewer: read only"],
  ["owner", "Owner: everything, including this page"],
] as const;

export function InviteForm({ action }: { action: (state: InviteState, form: FormData) => Promise<InviteState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [copied, setCopied] = useState(false);
  return (
    <form action={formAction} className="team-invite">
      <label className="admin-field">
        <span>Name</span>
        <input name="full_name" className="admin-input" autoComplete="off" required />
      </label>
      <label className="admin-field">
        <span>Email</span>
        <input name="email" type="email" className="admin-input" autoComplete="off" required />
      </label>
      <label className="admin-field">
        <span>Role</span>
        <select name="role" className="admin-input" defaultValue="sales">
          {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="team-invite__check">
        <input type="checkbox" name="send_email" defaultChecked /> Email the link to them
      </label>
      <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
        {pending ? "Creating link…" : "Create sign-in link"}
      </button>
      {state ? (
        <div className={`admin-action-message admin-action-message--${state.ok ? "success" : "error"}`} role={state.ok ? "status" : "alert"}>
          <p>{state.message}</p>
          {state.link ? (
            <div className="team-invite__link">
              <input className="admin-input" readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} aria-label="Sign-in link" />
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => navigator.clipboard?.writeText(state.link!).then(() => setCopied(true), () => setCopied(false))}
              >
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
