/**
 * A v4 UUID that works in every browser the public forms meet.
 *
 * crypto.randomUUID() is missing in older phone browsers (Safari before
 * iOS 15.4, older Android WebViews such as some WhatsApp and Facebook in-app
 * browsers) and on plain-http pages. Calling it there threw during render
 * and showed the error page on the quote link. Falls back to
 * crypto.getRandomValues (very widely supported), then Math.random.
 * The result always matches the server's submission-id check.
 */
export function clientUuid(): string {
  const c: Crypto | undefined = typeof globalThis !== "undefined" ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (c && typeof c.randomUUID === "function") {
    try {
      return c.randomUUID();
    } catch {
      // Not allowed here (e.g. insecure context): fall through.
    }
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
