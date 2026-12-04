import type { Metadata } from "next";
import "./quick-quote.css";
import { QuickQuote } from "@/components/quick-quote/QuickQuote";
import { quickQuoteServiceById } from "@/lib/rfq/quick-quote";

/** Shareable link for WhatsApp etc. Not for search: the full quote page is /quote/. */
export const metadata: Metadata = {
  // The root layout adds " | Damtech".
  title: "Request Quote",
  description: "Request a quote from Damtech for dam liners, steel water tanks, waterproofing or repairs.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/quote/" },
};

export default async function QuickQuotePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const s = Array.isArray(params.s) ? params.s[0] : params.s;
  return (
    <div className="dt-quick-quote-page">
      <QuickQuote initial={quickQuoteServiceById(s)} />
    </div>
  );
}
