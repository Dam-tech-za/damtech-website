import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import type { BreadcrumbItem } from "@/lib/seo";
import { ROOF_WATERPROOFING_HERO, SITE_IMAGES, type SiteImage } from "@/lib/images";

type HeroTone = "cream" | "blue" | "ink";

type HeroProps = {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
  compact?: boolean;
  /** Real project photograph for full-bleed and split layouts. */
  image?: Pick<SiteImage, "image" | "alt">;
  /** CSS object-position for the photo (framing only; the file is untouched). */
  imagePosition?: string;
  /** Colour-block tone when there is no photograph. Defaults to cream. */
  tone?: HeroTone;
  /** Optional right-hand panel (enquiry card, key facts) beside the headline. */
  aside?: ReactNode;
  /** Render primary + secondary CTAs below intro (default true). */
  showActions?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  /** ISO date (YYYY-MM-DD) of the last content change, shown as "Last updated". */
  updated?: string;
};

// Opt in by the page's existing path. No client routing or changes to page data.
type ServiceFrame = Pick<HeroProps, "tone" | "image" | "imagePosition"> & {
  layout: "split" | "panorama" | "residential";
};

const serviceFrames: Partial<Record<string, ServiceFrame>> = {
  "/reservoir-lining": { layout: "split", tone: "ink", imagePosition: "center 15%" },
  "/dam-repair-services": { layout: "split", imagePosition: "center 32%" },
  "/steel-water-storage-tanks": { layout: "split", imagePosition: "center 65%" },
  "/agricultural-water-storage": {
    layout: "split",
    image: SITE_IMAGES.steelReservoirServicesCard,
    imagePosition: "center 64%",
  },
  "/dam-liners": { layout: "panorama" },
  "/waterproofing": { layout: "residential" },
  "/roof-waterproofing": {
    layout: "split",
    image: ROOF_WATERPROOFING_HERO,
    imagePosition: "center 62%",
  },
};

function formatUpdatedDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00+02:00`).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Johannesburg",
  });
}

/**
 * Inner-page hero. Homepage uses `HomeHero` instead.
 * - Photos are full bleed by default. Split layouts separate the subject from the copy.
 * - Without: a confident colour block (cream, vivid blue or ink) with oversized type.
 */
export function Hero({
  eyebrow,
  title,
  description,
  children,
  compact = false,
  image: pageImage,
  imagePosition,
  tone = "cream",
  aside,
  showActions = true,
  breadcrumbs,
  updated,
}: HeroProps) {
  const actions = children ?? (showActions ? <HeroActions /> : null);
  const frame = serviceFrames[breadcrumbs?.at(-1)?.path ?? ""];
  const split = frame?.layout === "split";
  const image = frame?.image ?? pageImage;
  const variant = image && !split ? "photo" : (frame?.tone ?? tone);
  const position = frame?.imagePosition ?? imagePosition;
  const onDark = variant !== "cream";

  return (
    <section
      className={`dt-page-hero dt-page-hero--${variant}${compact ? " dt-page-hero--compact" : ""}${
        aside && !split ? " dt-page-hero--with-aside" : ""
      }${frame ? ` dt-page-hero--service dt-page-hero--${frame.layout}` : ""}`}
    >
      {image ? (
        <div className="dt-page-hero__media" aria-hidden={split ? undefined : true}>
          <Image
            src={image.image}
            alt={image.alt}
            fill
            priority
            fetchPriority="high"
            placeholder="blur"
            className="dt-cover"
            style={position ? { objectPosition: position } : undefined}
            sizes={split ? "(min-width: 960px) 50vw, 100vw" : "100vw"}
          />
          {!split && <div className="dt-page-hero__scrim" />}
        </div>
      ) : null}

      <div className="dt-page-hero__inner site-shell">
        <div className="dt-page-hero__copy">
          {breadcrumbs && breadcrumbs.length > 1 ? (
            <Breadcrumbs
              items={breadcrumbs}
              variant={onDark ? "dark" : "light"}
              className="dt-page-hero__crumbs"
            />
          ) : null}
          {eyebrow ? <p className="dt-page-hero__eyebrow">{eyebrow}</p> : null}
          <h1 className="dt-page-hero__title">{title}</h1>
          <p className="dt-page-hero__description">{description}</p>
          {updated ? (
            <p className="dt-page-hero__updated">
              Last updated{" "}
              <time dateTime={updated}>{formatUpdatedDate(updated)}</time>
            </p>
          ) : null}
          {actions ? <div className="dt-page-hero__actions">{actions}</div> : null}
        </div>
        {aside && !split ? <div className="dt-page-hero__aside">{aside}</div> : null}
      </div>
      {aside && split ? <div className="dt-page-hero__band">{aside}</div> : null}
    </section>
  );
}

export function HeroActions() {
  return (
    <>
      <Link href="/quote" className="hero-btn-primary w-full sm:w-auto">
        Request a Quote
      </Link>
      <Link href="/contact" className="hero-btn-secondary w-full sm:w-auto">
        Contact Damtech
      </Link>
    </>
  );
}
