"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { whatsAppUrl } from "@/lib/site";

/**
 * Quote band at the top of the footer. Not on the homepage: its own
 * "Request a FREE Quote" section sits directly above the footer there.
 */
export function FooterCtaBand() {
  const pathname = usePathname();
  if (pathname === "/") return null;

  return (
    <div className="dt-footer__cta">
      <p className="dt-footer__cta-title dt-display dt-display--lg">
        Planning a dam, tank or waterproofing project?
      </p>
      <div className="dt-footer__cta-actions">
        <Link href="/quote" className="dt-btn dt-btn--cyan dt-btn--lg">
          Request a Free Quote
        </Link>
        <a href={whatsAppUrl} target="_blank" rel="noopener noreferrer" className="dt-btn dt-btn--ghost dt-btn--lg">
          WhatsApp
        </a>
      </div>
    </div>
  );
}
