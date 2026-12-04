import { test } from "node:test";
import assert from "node:assert/strict";
import { clientUuid } from "./client-uuid.ts";
import { isValidSubmissionId } from "./fallback/submission-id.ts";

test("clientUuid passes the server check with and without crypto.randomUUID", () => {
  assert.ok(isValidSubmissionId(clientUuid()));
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    // Older phone browser: getRandomValues but no randomUUID.
    Object.defineProperty(globalThis, "crypto", { value: { getRandomValues: (a: Uint8Array) => { for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 0xff; return a; } }, configurable: true });
    const a = clientUuid();
    assert.ok(isValidSubmissionId(a), a);
    // No crypto at all.
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    const b = clientUuid();
    assert.ok(isValidSubmissionId(b), b);
    assert.notEqual(clientUuid(), clientUuid());
  } finally {
    if (original) Object.defineProperty(globalThis, "crypto", original);
  }
});
