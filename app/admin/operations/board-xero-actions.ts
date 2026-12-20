"use server";

import { adminOpsDb } from "@/lib/operations/admin-db";
import { loadXeroStart } from "@/lib/operations/queries";
import type { XeroStartItem } from "@/lib/operations/xero-start";
import { createBoardQuoteCache } from "@/lib/operations/board-quote-cache";

const quoteCache = createBoardQuoteCache(async () => {
  try {
    const load = await loadXeroStart({ quotesOnly: true, quoteDays: 30 });
    if (!load.ok) {
      return { items: [], error: "Xero quotes could not be loaded." };
    }
    return { items: load.data.items, error: load.data.xeroError };
  } catch {
    return { items: [], error: "Xero could not be reached just now." };
  }
});

/** Fetch 30 days of accepted quotes on demand. Reuse successful reads for one minute. */
export async function loadBoardXeroQuotesAction(): Promise<{ items: XeroStartItem[]; error: string | null }> {
  // Check the caller before touching the cache: the cache is shared by every
  // request on this server, so serving it first would hand cached Xero quotes
  // to anyone who calls this action without signing in.
  try {
    // Only people who can add projects need this list (crew never see prices).
    await adminOpsDb({ permission: "manageOperations" });
  } catch {
    return { items: [], error: "Sign in to load Xero quotes." };
  }
  return quoteCache.read();
}

export async function invalidateBoardXeroQuotesCache(): Promise<void> {
  await adminOpsDb({ permission: "manageOperations" });
  quoteCache.invalidate();
}
