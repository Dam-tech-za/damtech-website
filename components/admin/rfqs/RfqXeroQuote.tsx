import { xeroStatusLabel } from "@/lib/rfq/origin";

/** Linked Xero quote: number and live status (kept in step by the status sync). */
export function RfqXeroQuote({ number, status }: { number: string | null; status: string | null }) {
  if (!number && !status) return null;
  const tone = (status ?? "none").toLowerCase();
  return (
    <span className="rfq-xero-quote">
      {number ? <span className="rfq-xero-quote__number">{number}</span> : null}
      {status ? <span className={`rfq-xero-quote__status rfq-xero-quote__status--${tone}`}>{xeroStatusLabel(status)}</span> : null}
    </span>
  );
}
