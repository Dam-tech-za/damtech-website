import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { requireAdmin } from "@/lib/auth/require-admin";

/**
 * Serves the inventory import templates kept next to this route. Files in an
 * app folder are not served on their own, so before this route every
 * "Download template" / "View guide" link on the pricing pages was a 404.
 */
const FILES: Record<string, { type: string; disposition: "attachment" | "inline" }> = {
  "damtech-inventory-import-template.csv": { type: "text/csv; charset=utf-8", disposition: "attachment" },
  "damtech_inventory_import_starter.csv": { type: "text/csv; charset=utf-8", disposition: "attachment" },
  "damtech-inventory-import-guide.md": { type: "text/plain; charset=utf-8", disposition: "inline" },
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  await requireAdmin({ permission: "viewPricing" });
  const { file } = await params;
  const meta = FILES[file];
  if (!meta) {
    return new Response("Not found", { status: 404 });
  }
  const body = await readFile(join(process.cwd(), "app/admin/pricing/import/templates", file));
  return new Response(body, {
    headers: {
      "Content-Type": meta.type,
      "Content-Disposition": `${meta.disposition}; filename="${file}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
