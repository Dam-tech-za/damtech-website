import { publicPages } from "@/lib/analytics/public-pages";
import { eligibleView } from "@/lib/analytics/view-policy";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const page = eligibleView(request.headers, CANONICAL_ORIGIN, publicPages);
  if (process.env.VERCEL_ENV !== "production" || !page || request.headers.has("transfer-encoding") || Number(request.headers.get("content-length")) !== 0 ||
      request.headers.get("host") !== new URL(CANONICAL_ORIGIN).host) {
    return new Response(null, { status: 400 });
  }
  try {
    const { error } = await createServiceRoleClient().rpc("increment_public_view", { p_page: page });
    if (!error) return new Response(null, { status: 204 });
  } catch {
    // Never log the request or retry a potentially successful increment.
  }
  return new Response(null, { status: 503 });
}
