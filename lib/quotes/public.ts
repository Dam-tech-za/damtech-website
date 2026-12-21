import { createServiceRoleClient } from "@/lib/supabase/admin";
import { hashPublicQuoteToken } from "./token";
import { daysRemaining, isQuoteExpiredByDate, normaliseQuoteStatus } from "./types";
import { formatQuoteNumber } from "./types";
import { pickCustomerContent } from "./content-sections";

export type PublicQuoteView = {
  quoteNumber: string;
  revisionNumber: number;
  title: string;
  customerName: string;
  projectLocation: string | null;
  issueDate: string;
  validUntil: string;
  daysRemaining: number;
  expired: boolean;
  status: string;
  scopeSummary: string | null;
  assumptions: string | null;
  exclusions: string | null;
  paymentTerms: string | null;
  terms: string | null;
  lines: Array<{
    itemCode: string | null;
    description: string;
    quantity: number;
    unit: string;
    sellUnitPrice: number;
    lineTotalExVat: number;
    lineType: string;
  }>;
  subtotalExVat: number;
  discountAmount: number;
  vatRate: number;
  vatAmount: number;
  totalIncVat: number;
  companyName: string;
  companyPhone: string | null;
  companyEmail: string | null;
  hasPdf: boolean;
};

async function resolveQuoteByToken(token: string) {
  const hash = hashPublicQuoteToken(token);
  const service = createServiceRoleClient();
  const { data: quoteId } = await service.rpc("get_quote_id_by_token_hash", {
    p_token_hash: hash,
  });

  if (!quoteId) {
    // Fallback direct lookup (covers statuses / RPC gaps during rollout)
    const { data } = await service
      .from("quotes")
      .select("*")
      .eq("public_token_hash", hash)
      .is("public_token_revoked_at", null)
      .maybeSingle();
    if (!data) return null;
    if (
      data.public_token_expires_at &&
      new Date(data.public_token_expires_at) < new Date()
    ) {
      return null;
    }
    return { service, quote: data };
  }

  const { data: quote } = await service
    .from("quotes")
    .select("*")
    .eq("id", quoteId)
    .maybeSingle();

  if (!quote) return null;
  return { service, quote };
}

function toPublicView(
  quote: Record<string, unknown>,
  lines: Array<Record<string, unknown>>,
): PublicQuoteView {
  const status = normaliseQuoteStatus(String(quote.status));
  const validUntil = String(quote.valid_until);
  const expired = isQuoteExpiredByDate(validUntil, status);
  const companySnapshot = (quote.company_snapshot ?? {}) as Record<
    string,
    unknown
  >;
  const termsSnapshot = (quote.terms_snapshot ?? {}) as Record<string, unknown>;
  // Enforced mapping — customer-facing sections only, never internal_notes.
  const content = pickCustomerContent(quote);

  return {
    quoteNumber: String(quote.quote_number),
    revisionNumber: Number(quote.revision_number ?? 0),
    title: String(quote.title),
    customerName: String(
      quote.company_name || quote.contact_name || "Customer",
    ),
    projectLocation: (quote.project_location as string | null) ?? null,
    issueDate: String(quote.issue_date),
    validUntil,
    daysRemaining: daysRemaining(validUntil),
    expired,
    status,
    scopeSummary: content.scopeSummary,
    assumptions: content.assumptions,
    exclusions: content.exclusions,
    paymentTerms: (quote.payment_terms as string | null) ?? null,
    terms:
      (termsSnapshot.companyTerms as string | null) ||
      (termsSnapshot.defaultTerms as string | null) ||
      null,
    lines: lines
      .filter((line) => line.line_type !== "heading" && line.line_type !== "note")
      .map((line) => ({
        itemCode: (line.item_code as string | null) ?? null,
        description: String(line.description),
        quantity: Number(line.quantity),
        unit: String(line.unit),
        sellUnitPrice: Number(line.sell_unit_price),
        lineTotalExVat: Number(line.line_total_ex_vat),
        lineType: String(line.line_type),
      })),
    subtotalExVat: Number(quote.subtotal_ex_vat),
    discountAmount: Number(quote.discount_amount),
    vatRate: Number(quote.vat_rate ?? 15),
    vatAmount: Number(quote.vat_amount),
    totalIncVat: Number(quote.total_inc_vat),
    companyName: String(
      companySnapshot.tradingName ||
        companySnapshot.legalBusinessName ||
        "Damtech",
    ),
    companyPhone: (companySnapshot.phone as string | null) ?? null,
    companyEmail: (companySnapshot.email as string | null) ?? null,
    hasPdf: Boolean(quote.pdf_storage_path),
  };
}

export async function loadPublicQuote(
  token: string,
): Promise<{ ok: true; view: PublicQuoteView; quoteId: string } | { ok: false; error: string }> {
  const resolved = await resolveQuoteByToken(token);
  if (!resolved) return { ok: false, error: "Quotation not found or link expired." };

  const { service, quote } = resolved;
  const { data: lines, error } = await service
    .from("quote_line_items")
    .select(
      "item_code, description, quantity, unit, sell_unit_price, line_total_ex_vat, line_type, sort_order",
    )
    .eq("quote_id", quote.id)
    .order("sort_order");

  if (error) return { ok: false, error: "Quotation unavailable." };
  return {
    ok: true,
    quoteId: quote.id,
    view: toPublicView(quote, lines ?? []),
  };
}

export async function getPublicQuotePdf(
  token: string,
): Promise<
  | { ok: true; buffer: Buffer; fileName: string }
  | { ok: false; error: string }
> {
  const resolved = await resolveQuoteByToken(token);
  if (!resolved) return { ok: false, error: "Quotation not found or link expired." };
  if (!resolved.quote.pdf_storage_path) {
    return { ok: false, error: "PDF is not available." };
  }

  const { data, error } = await resolved.service.storage
    .from("quote-pdfs")
    .download(String(resolved.quote.pdf_storage_path));

  if (error || !data) return { ok: false, error: "Unable to download PDF." };

  const buffer = Buffer.from(await data.arrayBuffer());
  const fileName = formatQuoteNumber(
    String(resolved.quote.quote_number),
    Number(resolved.quote.revision_number ?? 0),
  ).fileSlug;
  return { ok: true, buffer, fileName };
}
