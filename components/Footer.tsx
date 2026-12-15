import { CookieSettings } from "@/components/TrackingGate";
import Link from "next/link";
import { FooterCtaBand } from "@/components/FooterCtaBand";
import {
  formatRegisteredAddressOneLine,
  LEGAL_ENTITY,
} from "@/lib/legal-entity";
import {
  FOOTER_COMPANY_LINKS,
  FOOTER_REGION_LINKS,
  FOOTER_SERVICE_LINKS,
  FOOTER_WATERPROOFING_LINKS,
  formatOfficeAddressLines,
  OFFICES,
  phoneTel,
  siteConfig,
  whatsAppUrl,
} from "@/lib/site";

const LEGAL_HREFS = new Set(["/privacy", "/terms", "/returns"]);
// Company column without the legal pages (they sit in the bottom bar) and
// without "Request a Quote" (it heads the Quote column).
const COMPANY_LINKS = FOOTER_COMPANY_LINKS.filter((link) => !LEGAL_HREFS.has(link.href) && link.href !== "/quote");
const LEGAL_LINKS = FOOTER_COMPANY_LINKS.filter((link) => LEGAL_HREFS.has(link.href));

export function Footer() {
  return (
    <footer id="site-footer" className="dt-footer pb-[4.5rem] lg:pb-0">
      <div className="site-shell">
        <FooterCtaBand />

        <div className="dt-footer__grid">
          <div className="dt-footer__col dt-footer__col--brand">
            <p className="dt-footer__brand">{siteConfig.name}</p>
            <p className="dt-footer__about">{siteConfig.defaultDescription}</p>
            <p className="dt-footer__heading">Where we work</p>
            <ul className="dt-footer__list">
              {FOOTER_REGION_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} scroll={true}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="dt-footer__col">
            <p className="dt-footer__heading">Water Storage &amp; Dam Linings</p>
            <ul className="dt-footer__list">
              {FOOTER_SERVICE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} scroll={true}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="dt-footer__col">
            <p className="dt-footer__heading">Waterproofing</p>
            <ul className="dt-footer__list">
              {FOOTER_WATERPROOFING_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} scroll={true}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="dt-footer__col">
            <p className="dt-footer__heading">Company</p>
            <ul className="dt-footer__list">
              {COMPANY_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} scroll={true}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="dt-footer__col">
            <p className="dt-footer__heading">Quote</p>
            <ul className="dt-footer__list">
              <li>
                <Link href="/quote" scroll={true} className="font-semibold">
                  Request a Free Quote
                </Link>
              </li>
              <li>
                <a href={`tel:${phoneTel}`}>{siteConfig.phone}</a>
              </li>
              <li>
                <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
              </li>
              <li>
                <a href={whatsAppUrl} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="dt-footer__offices">
          <p className="dt-footer__heading" style={{ gridColumn: "1 / -1", margin: 0 }}>
            Service areas
          </p>
          {OFFICES.map((office) => (
            <div key={office.id} className="dt-footer__office">
              <p className="dt-footer__office-name">{office.name}</p>
              {formatOfficeAddressLines(office).map((line) => (
                <p key={line}>{line}</p>
              ))}
              <a href={`tel:${office.phone.replace(/\s/g, "")}`}>{office.phone}</a>
              <p>
                <a className="dt-footer__profile" href={office.googleBusinessProfileUrl}
                  target="_blank" rel="noopener noreferrer"
                  aria-label={`View on Google · Damtech ${office.address.province} (opens in a new tab)`}>
                  View on Google <span aria-hidden>↗</span>
                </a>
              </p>
            </div>
          ))}
          <p style={{ margin: 0 }}>
            We operate from Western Cape and Gauteng bases and mobilise nationwide.
            Clients are served on site — these are not walk-in offices.
          </p>
        </div>

        <div className="dt-footer__legal">
          <p>
            &copy; {new Date().getFullYear()} {LEGAL_ENTITY.legalName}, trading
            as {LEGAL_ENTITY.tradingName}. All rights reserved.
          </p>
          <p className="dt-footer__entity">
            Registered office · {formatRegisteredAddressOneLine()}. {LEGAL_ENTITY.walkInNote}
          </p>
          <div className="dt-footer__legal-row">
            <p>Dam linings · Steel reservoirs · Waterproofing</p>
            <ul className="dt-footer__legal-links">
              <li><CookieSettings /></li>
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} scroll={true}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <p className="dt-footer__wordmark" aria-hidden>
        Damtech
      </p>
    </footer>
  );
}
