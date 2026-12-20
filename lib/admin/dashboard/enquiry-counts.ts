import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { completeRows } from "./complete-rows";
import { summarizeEnquiries } from "./enquiry-summary";

// Share only within the current server render. Keep the signed-in user's RLS.
export const getEnquiryCounts = cache(async () => {
  try {
    const client = await createClient();
    const { data } = await completeRows<{ id: string; status: string; xero_quote_status: string | null; submitted_at: string | null }>(
      (from, to) => client.from("rfqs")
        .select("id,status,submitted_at,xero_quote_status", { count: "exact" })
        .neq("status", "archived")
        .order("id").range(from, to),
    );
    return summarizeEnquiries(data);
  } catch {
    return null;
  }
});
