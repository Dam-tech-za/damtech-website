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

const HERO_EYEBROW = "SOUTH AFRICA’S DAM LINING, WATER STORAGE & WATERPROOFING SPECIALISTS";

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
      aria-label="Dam lining, steel reservoirs and roof waterproofing in South Africa"
    >
      <div className="dt-hero__stage">
        <div className="dt-hero__media">
          <Image
            src={FEATURED_PROJECT_IMAGES["barberton-pecan-farm-hdpe-dam-lining"]}
            alt={IMAGE_ALTS[IMAGE_PATHS.barbertonHdpeDamLiningPecanFarm]}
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
        <Link href="/waterproofing/" className="dt-hero__services">
          Roof &amp; home waterproofing
          <ArrowRightIcon className="dt-btn__icon" aria-hidden />
        </Link>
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
