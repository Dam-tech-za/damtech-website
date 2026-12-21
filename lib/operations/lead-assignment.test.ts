import { test } from "node:test";
import assert from "node:assert/strict";
import { isAssignableLead, parseLeadAssignment } from "./lead-assignment.ts";

const id = "a98b7393-cb4b-48b9-a7cb-782a7fbb0dab";
const lead = "38edfcd2-35a9-4bf1-9155-836a83e93c4a";

test("assignment targets are active lead accounts only", () => {
  for (const role of ["admin", "owner", "estimator", "sales"]) {
    assert.equal(isAssignableLead({ role, is_active: true }), true);
    assert.equal(isAssignableLead({ role, is_active: false }), false);
  }
  for (const role of ["viewer", "other", ""]) {
    assert.equal(isAssignableLead({ role, is_active: true }), false);
  }
});

test("only managers can grant project access and every change requires the previous account", () => {
  const data = new FormData();
  data.set("id", id);
  data.set("project_lead_id", lead);
  assert.equal(parseLeadAssignment("owner", data), null);
  data.set("expected_lead_id", "");
  for (const role of ["viewer", "estimator", "sales"]) assert.equal(parseLeadAssignment(role, data), null);
  for (const role of ["admin", "owner"]) assert.deepEqual(parseLeadAssignment(role, data), { id, before: null, next: lead });
});

test("missing, empty or free-text names cannot replace or clear an existing assignment", () => {
  const data = new FormData();
  data.set("id", id);
  data.set("expected_lead_id", lead);
  assert.equal(parseLeadAssignment("admin", data), null);
  for (const invalid of ["", "Alex", "null", "undefined"]) {
    data.set("project_lead_id", invalid);
    assert.equal(parseLeadAssignment("admin", data), null);
  }
  data.set("project_lead_id", "unassign");
  assert.deepEqual(parseLeadAssignment("owner", data), { id, before: lead, next: null });
});
