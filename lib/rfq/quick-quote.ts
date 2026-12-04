/**
 * Shareable "Request Quote" link (/rq/) for WhatsApp and similar: pick one of
 * five service blocks, then the standard quote form saves the enquiry to
 * Supabase like the website's own form. Each block maps to a SERVICE_OPTIONS
 * value so the enquiry lands in the admin list with the right service.
 */
import type { SERVICE_OPTIONS } from "@/lib/form";

export type QuickQuoteService = {
  /** Short code for direct links, e.g. /rq/?s=tanks */
  id: string;
  title: string;
  blurb: string;
  service: (typeof SERVICE_OPTIONS)[number];
};

export const QUICK_QUOTE_SERVICES: readonly QuickQuoteService[] = [
  { id: "liners", title: "Dam liners", blurb: "PVC and HDPE lining for farm dams, ponds and reservoirs", service: "PVC dam liner" },
  { id: "tanks", title: "Steel water tanks", blurb: "Corrugated steel reservoirs, kit or installed", service: "Steel water tank" },
  { id: "waterproofing", title: "Waterproofing", blurb: "Roofs, concrete and torch-on waterproofing", service: "Roof / home waterproofing" },
  { id: "repairs", title: "Dam & reservoir repairs", blurb: "Leaking dams, liners and reservoirs", service: "Dam leak repair" },
  { id: "other", title: "Other", blurb: "Something else? Tell us what you need", service: "Other" },
];

export function quickQuoteServiceById(id: string | null | undefined): QuickQuoteService | null {
  return QUICK_QUOTE_SERVICES.find((s) => s.id === id) ?? null;
}
