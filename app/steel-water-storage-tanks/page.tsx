import { Hero } from "@/components/Hero";
import { SITE_IMAGES } from "@/lib/images";

import { ServiceIntroSection } from "@/components/ServiceIntroSection";
import { STEEL_TANKS_INTRO } from "@/lib/service-intro-content";

import { PageSeo } from "@/components/PageSeo";

import { PageSectionHeader } from "@/components/PageSectionHeader";

import { ProcessStepsSection } from "@/components/ProcessStepsSection";

import { ProjectProofStrip } from "@/components/ProjectProofStrip";
import { MotionGraphic } from "@/components/MotionGraphic";

import { SectionCta } from "@/components/SectionCta";

import { SiteSection } from "@/components/SiteSection";

import {

  RelatedPageLinks,

  ServiceFaqSection,

  ServiceProseSections,

} from "@/components/ServicePageSections";

import {

  LazyCTA as CTA,

  LazyInternalServiceLinks as InternalServiceLinks,

} from "@/components/lazy";

import { createFaqPageSchema, createServiceSchema } from "@/lib/seo";

import { createPageMetadata, PAGE_SEO } from "@/lib/pages";

import { STEEL_TANKS_CONTENT, STEEL_TANKS_SCHEMA_OFFERS } from "@/lib/service-pages-content";

import { getProjectsMatching } from "@/lib/projects";

import Link from "next/link";

import { CatalogueProductGrid } from "@/components/catalogue/CatalogueProductGrid";

import { getWaterStorageProducts } from "@/lib/catalogue";

const seo = PAGE_SEO["steel-tanks"];

export const metadata = createPageMetadata(seo);

const TWO_RING = [

  ["11 kL", "3 m", "1.55 m"],

  ["20 kL", "4 m", "1.55 m"],

  ["31 kL", "5 m", "1.55 m"],

  ["44 kL", "6 m", "1.55 m"],

  ["60 kL", "7 m", "1.55 m"],

  ["78 kL", "8 m", "1.55 m"],

  ["99 kL", "9 m", "1.55 m"],

  ["122 kL", "10 m", "1.55 m"],

  ["148 kL", "11 m", "1.55 m"],

  ["176 kL", "12 m", "1.55 m"],

  ["206 kL", "13 m", "1.55 m"],

  ["239 kL", "14 m", "1.55 m"],

  ["274 kL", "15 m", "1.55 m"],

  ["312 kL", "16 m", "1.55 m"],

  ["352 kL", "17 m", "1.55 m"],

];

function TankTable({

  title,

  rows,

}: {

  title: string;

  rows: string[][];

}) {

  return (

    <div className="site-data-table">

      <h3 className="site-data-table__title">{title}</h3>

      <table>

        <thead>

          <tr>

            <th>Volume</th>

            <th>Diameter</th>

            <th>Height</th>

          </tr>

        </thead>

        <tbody>

          {rows.map((row) => (

            <tr key={row.join("-")}>

              {row.map((cell) => (

                <td key={cell}>{cell}</td>

              ))}

            </tr>

          ))}

        </tbody>

      </table>

    </div>

  );

}

export default function SteelTanksPage() {

  const breadcrumbs = [

    { name: "Home", path: "/" },

    { name: "Services", path: "/services" },

    { name: "Steel Water Tanks", path: seo.path },

  ];

  return (

    <>

      <PageSeo

        breadcrumbs={breadcrumbs}

        schemas={[

          createServiceSchema({

            name: seo.serviceName ?? seo.title,

            serviceType: seo.serviceName ?? "Corrugated Steel Water Tank Supply",

            description: seo.description,

            path: seo.path,

            offers: [...STEEL_TANKS_SCHEMA_OFFERS],

          }),

          createFaqPageSchema(STEEL_TANKS_CONTENT.faqs),

        ]}

      />

      <Hero
        compact
        image={SITE_IMAGES.steelReservoirHome}
        imagePosition="center 20%"
        eyebrow="Supply and installation"

        title={seo.h1}

        description="Damtech supplies and installs corrugated steel reservoirs for farms, estates, game lodges and commercial sites, from 10 000 L to more than 500 000 L. Standard kits are sold at fixed prices in the shop. Larger tanks and installation are quoted for your site."

        breadcrumbs={breadcrumbs}

      />

      <ServiceIntroSection {...STEEL_TANKS_INTRO} />

      <ProjectProofStrip
        title="Steel tank installations"
        projects={getProjectsMatching(/steel|tank|reservoir/i, 4)}
      />

      <CatalogueProductGrid
        id="steel-water-tank-prices"
        eyebrow="PRICES INCL. VAT"
        title="Steel Water Tank Sizes and Prices"
        intro="Four corrugated steel water tank kits with fixed prices, each with a PVC liner. Prices include 15% VAT. Kits are supply-only: transport and installation are excluded and quoted separately."
        products={getWaterStorageProducts()}
        variant="tanks"
      >
        <div className="catalogue-secondary-actions">
          <Link className="btn-secondary catalogue-cta" href="/steel-water-storage-tanks/10000-litre-fish-pond/">
            10 000 L fish pond
          </Link>
          <Link className="btn-secondary catalogue-cta" href="/steel-water-storage-tanks/15000-litre-fish-pond/">
            15 000 L fish pond
          </Link>
          <Link
            className="btn-secondary catalogue-cta"
            href="/steel-water-storage-tanks/livestock-water-trough/"
          >
            Cattle water trough
          </Link>
        </div>
      </CatalogueProductGrid>

      <SiteSection tone="muted">
        <SectionCta
          title="Buying a standard kit?"
          description="The 10 000 L to 100 000 L reservoir kits, fish pond kits, the cattle trough and PVC tank liners are in the Damtech shop, with prices including VAT. For a larger tank or for installation, request a quote."
          primaryHref="/shop/"
          primaryLabel="Go to the shop"
          secondaryHref="/quote/"
          secondaryLabel="Request a quote"
        />
      </SiteSection>

      <ServiceProseSections sections={STEEL_TANKS_CONTENT.sections.slice(0, 2)} />

      <SiteSection>

        <PageSectionHeader

          id="tank-capacity"

          eyebrow="CAPACITY GUIDE"

          title="Tank Capacity Tables"

          intro="Select a diameter and ring height to match your daily water demand, borehole refill rate and available site footprint. Standard kits with fixed prices are in the shop. Full schedules are available on request for sizes above 500 kL."

        />

      </SiteSection>

      <SiteSection tone="muted">

        <div className="site-prose-sections">

          <TankTable title="Two Rings — 1.55 m" rows={TWO_RING} />

          <TankTable

            title="Three Rings — 2.3 m (selected sizes)"

            rows={[

              ["17 kL", "3 m", "2.3 m"],

              ["89 kL", "7 m", "2.3 m"],

              ["181 kL", "10 m", "2.3 m"],

              ["306 kL", "13 m", "2.3 m"],

              ["523 kL", "17 m", "2.3 m"],

            ]}

          />

          <TankTable

            title="Four Rings — 3.05 m (selected sizes)"

            rows={[

              ["22 kL", "3 m", "3.05 m"],

              ["87 kL", "6 m", "3.05 m"],

              ["195 kL", "9 m", "3.05 m"],

              ["470 kL", "14 m", "3.05 m"],

            ]}

          />

          <p className="text-sm text-subtle">

            Full capacity tables available on request. Sizes up to 500 kL+.

          </p>

        </div>

      </SiteSection>

      <ServiceProseSections sections={STEEL_TANKS_CONTENT.sections.slice(2)} />
      <SiteSection>
        <MotionGraphic
          src="/videos/steel-tank-install-steps.mp4"
          poster="/videos/steel-tank-install-steps-poster.webp"
          name="tank installation animation"
          label="Animated diagram of how a corrugated steel tank goes up: level the base, raise the corrugated rings, fit the columns, line the tank with a floor sheet and PVC liner, connect the inlet, outlet and overflow, and add the optional roof."
        />
      </SiteSection>

      <SiteSection>

        <SectionCta
          title="Need help sizing a tank?"
          description="Tell us daily water use, borehole output and site footprint — we will recommend diameter, ring height and optional roof, and quote supply only or supply and installation."
          primaryHref="/calculators/#steel-tank-size"
          primaryLabel="Use the tank size calculator"
          secondaryHref="/shop/#popular-tank-sizes"
          secondaryLabel="See kit prices in the shop"
        />

      </SiteSection>

      <ProcessStepsSection />

      <ServiceFaqSection faqs={STEEL_TANKS_CONTENT.faqs} />

      <SiteSection tone="muted">

        <RelatedPageLinks links={STEEL_TANKS_CONTENT.relatedLinks} />

      </SiteSection>

      <InternalServiceLinks currentPath={seo.path} />

      <CTA

        title="Need Help Sizing a Reservoir?"

        description="Share your daily water use, pump details and site photos — we will recommend a tank diameter and height that fits."

      />

    </>

  );

}

