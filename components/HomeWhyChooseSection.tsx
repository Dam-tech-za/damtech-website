import Link from "next/link";
import { RELATED_SERVICE_LINKS } from "@/lib/related-services";
import { ArrowRightIcon } from "@/components/icons/StrokeIcons";

/** Homepage service links — imported from shared sitewide registry. */
const RELATED_SERVICE_LINKS_HOME = RELATED_SERVICE_LINKS.filter((link) =>
  [
    "/dam-liners",
    "/hdpe-dam-lining",
    "/steel-water-storage-tanks",
    "/waterproofing",
    "/services",
    "/dam-repair-services",
    "/reservoir-lining",
    "/faq",
  ].includes(link.href),
);

/** Homepage typographic service index on vivid blue. (Why-choose rows now live in the proof list.) */
export function HomeWhyChooseSection() {
  return (
    <>
      <section
        className="dt-index"
        aria-labelledby="damtech-related-services-heading"
      >
        <div className="site-shell dt-index__inner">
          <header className="dt-index__header">
            <p className="dt-eyebrow dt-eyebrow--light">RELATED DAMTECH SERVICES</p>
            <h2
              id="damtech-related-services-heading"
              className="dt-display dt-display--lg"
            >
              Explore More of Our Services
            </h2>
            <p className="dt-index__intro">
              From dam linings to waterproofing, reservoir lining and water
              storage systems, Damtech provides practical services to help
              protect your water infrastructure and property.
            </p>
          </header>

          <ul className="dt-index__links">
            {RELATED_SERVICE_LINKS_HOME.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="dt-index__link">
                  <span>{item.label}</span>
                  <ArrowRightIcon className="dt-index__arrow" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
