import type { XeroStartItem } from "./xero-start.ts";

type Quotes = { items: XeroStartItem[]; error: string | null };

/** One per server instance. Callers must authorise each request before reading. */
export function createBoardQuoteCache(fetchQuotes: () => Promise<Quotes>, now = Date.now) {
  let cached: { result: Quotes; expires: number } | undefined;
  let pending: Promise<Quotes> | undefined;

  return {
    async read(): Promise<Quotes> {
      if (cached && cached.expires > now()) return cached.result;
      if (pending) return pending;
      const request = fetchQuotes();
      pending = request;
      try {
        const result = await request;
        // Allow immediate retry on failure. An invalidated request must never
        // repopulate the picker or clear a newer in-flight request.
        if (pending === request && result.error === null) {
          cached = { result, expires: now() + 60_000 };
        }
        return result;
      } finally {
        if (pending === request) pending = undefined;
      }
    },
    invalidate() {
      cached = undefined;
      pending = undefined;
    },
  };
}
