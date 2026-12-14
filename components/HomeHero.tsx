import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CogIcon,
  DropletIcon,
  PhoneIcon,
  ShieldCheckIcon,
} from "@/components/icons/StrokeIcons";
import { FEATURED_PROJECT_IMAGES, IMAGE_ALTS, IMAGE_PATHS } from "@/lib/images";
import { phoneTel, siteConfig } from "@/lib/site";

const HERO_EYEBROW = "SOUTH AFRICA'S DAM LINING & WATER STORAGE SPECIALISTS";

const HERO_DESCRIPTION =
  "HDPE and PVC dam linings, corrugated steel reservoirs and waterproofing solutions for farms, mines, estates and commercial properties.";

const TRUST_ITEMS = [
  {
    id: "materials",
    title: "Quality Materials",
    detail: "HDPE & PVC Linings",
    Icon: ShieldCheckIcon,
  },
  {
    id: "leak",
    title: "Leak Prevention",
    detail: "Proven Waterproofing",
    Icon: DropletIcon,
  },
  {
    id: "installation",
    title: "Expert Installation",
    detail: "Professional Team",
    Icon: CogIcon,
  },
  {
    id: "endure",
    title: "Built to Endure",
    detail: "Long-Term Performance",
    Icon: CheckCircleIcon,
  },
] as const;

export function HomeHero() {
  return (
    <section
      className="dt-hero dt-hero--waterline"
      aria-label="Dam lining and water storage solutions in the Western Cape"
    >
      <div className="dt-hero__stage">
        <div className="dt-hero__media">
          <svg width="0" height="0" aria-hidden="true" focusable="false">
            <filter id="grabouw-detail" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation="0.8" result="soft" />
              <feComposite in="SourceGraphic" in2="soft" operator="arithmetic" k2="1.24" k3="-0.24" />
            </filter>
          </svg>
          <Image
            src={FEATURED_PROJECT_IMAGES["grabouw-hdpe-farm-dam"]}
            alt={IMAGE_ALTS[IMAGE_PATHS.grabouwHdpeDamLiningAfter]}
            fill
            preload
            fetchPriority="high"
            placeholder="blur"
            sizes="100vw"
            className="dt-hero__image"
          />
        </div>

        <div className="dt-hero__headline">
          <p className="dt-hero__eyebrow">{HERO_EYEBROW}</p>
          <h1 className="dt-hero__title">
            <span>Damtech </span>
            <span>Dam Lining &amp; </span>
            <span>Water Storage</span>
            <span className="dt-hero__ending">
              <span> Solutions</span>
              <span className="dt-hero__accent">Built to Last</span>
            </span>
          </h1>
          <p className="dt-hero__description">{HERO_DESCRIPTION}</p>
        </div>

        <div className="dt-hero__actions">
          <Link href="/quote" className="dt-btn dt-btn--cyan dt-btn--lg">
            Request a Free Quote
            <ArrowRightIcon className="dt-btn__icon" aria-hidden />
          </Link>
          <Link href="/shop/" prefetch={false} className="dt-hero__prices">
            View tank and liner prices
            <ArrowRightIcon className="dt-btn__icon" aria-hidden />
          </Link>
          <Link href="/services" className="dt-hero__services">
            View Our Services
            <ArrowRightIcon className="dt-btn__icon" aria-hidden />
          </Link>
        </div>

        <p className="dt-hero__phone">
          <PhoneIcon className="dt-hero__phone-icon" aria-hidden />
          <span>
            Prefer to speak directly?{" "}
            <a href={`tel:${phoneTel}`} className="dt-hero__phone-link">
              {siteConfig.phone}
            </a>
          </span>
        </p>
      </div>

      <ul className="dt-hero__trust">
        {TRUST_ITEMS.map((item) => (
          <li key={item.id} className="dt-hero__trust-item">
            <item.Icon className="dt-hero__trust-icon" aria-hidden />
            <span className="dt-hero__trust-title">{item.title}</span>
            <span className="dt-hero__trust-detail">{item.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
