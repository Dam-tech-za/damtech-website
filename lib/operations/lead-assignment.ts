/** Assigning an account can grant project access. Board names alone must never grant access. */
export function canAssignProjectLead(role: string): boolean {
  return role === "owner" || role === "admin";
}

export const LEAD_ROLES = ["owner", "admin", "sales", "estimator"] as const;

export function isAssignableLead(profile: { role: string; is_active: boolean }): boolean {
  return profile.is_active && LEAD_ROLES.some((role) => role === profile.role);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseLeadAssignment(role: string, data: FormData) {
  if (!canAssignProjectLead(role)) return null;
  const id = data.get("id");
  const before = data.get("expected_lead_id");
  const next = data.get("project_lead_id");
  if (typeof id !== "string" || !UUID.test(id) ||
      typeof before !== "string" || (before && !UUID.test(before)) ||
      typeof next !== "string" || (next !== "unassign" && !UUID.test(next))) return null;
  return { id, before: before || null, next: next === "unassign" ? null : next };
}
