import Link from "next/link";
import { Hero } from "@/components/Hero";
import { SITE_IMAGES } from "@/lib/images";
import { PageSectionHeader } from "@/components/PageSectionHeader";
import { PageSeo } from "@/components/PageSeo";
import { SiteSection } from "@/components/SiteSection";
import {
  DropletIcon,
  LayersIcon,
} from "@/components/icons/StrokeIcons";
// Keep primary section content inside <main> in the initial HTML, including
// the FAQ. Streaming fallbacks require JS to move those sections into place.
import { BenefitCardGrid } from "@/components/BenefitCardGrid";
import { ComparisonTable } from "@/components/ComparisonTable";
import { CTA } from "@/components/CTA";
import { FAQ } from "@/components/FAQ";
import { InfoCardGrid } from "@/components/InfoCardGrid";
import { InternalServiceLinks } from "@/components/InternalServiceLinks";
import { ProcessStepsSection } from "@/components/ProcessStepsSection";
import { ProjectProofStrip } from "@/components/ProjectProofStrip";
import { SectionCta } from "@/components/SectionCta";
import { ServiceIntroSection } from "@/components/ServiceIntroSection";
import { RelatedPageLinks, ServiceProseSections } from "@/components/ServicePageSections";
import { createFaqPageSchema, createServiceSchema } from "@/lib/seo";
import { createPageMetadata, PAGE_SEO } from "@/lib/pages";
import { getProjectsMatching } from "@/lib/projects";
import { DAM_LININGS_INTRO } from "@/lib/service-intro-content";
import {
  DAM_LINERS_CONTENT,
  DAM_LINERS_SCHEMA_OFFERS,
} from "@/lib/service-pages-content";
import { FOOTER_REGION_LINKS } from "@/lib/site";
import { DamLinerSizeGuide } from "@/components/dam-liners/DamLinerSizeGuide";
import { guideFaqs } from "@/lib/dam-liner-guide";

const FAQS = [...DAM_LINERS_CONTENT.faqs, ...guideFaqs(["pvc_550", "hdpe_1_5"])];

const seo = PAGE_SEO["dam-liners"];

export const metadata = createPageMetadata(seo);

const LINER_TYPES = [
  {
    id: "hdpe",
    title: "HDPE",
    href: "/hdpe-dam-lining",
    summary:
      "High tensile strength, UV resistance and puncture resistance — ideal for large farm and mining dams.",
    sizes: "1 mm, 1.5 mm and 2 mm",
    uses: "Earth dams, mining ponds, irrigation storage",
    lifespan: "Typically 20–30 years*",
    Icon: LayersIcon,
  },
  {
    id: "bitumen",
    title: "Bitumen Torch-On",
    href: "/torch-on-dam-lining",
    summary:
      "Heat-bonded membrane with strong adhesion to prepared cement and rigid dam surfaces.",
    sizes: "3 mm and 4 mm",
    uses: "Cement dams, canals, rigid reservoirs",
    lifespan: "Typically 15–20 years*",
    Icon: DropletIcon,
  },
  {
    id: "pvc",
    title: "PVC",
    href: "/pvc-dam-lining",
    summary:
      "Flexible dam lining for ponds, steel tanks and smaller reservoirs where ease of handling matters.",
    sizes: "550 gsm standard, 800 gsm on request",
    uses: "Steel tanks, ponds, small reservoirs",
    lifespan: "Typically 10–15 years*",
    Icon: LayersIcon,
  },
];

const DAM_PROJECTS = getProjectsMatching(/HDPE|Bitumen|PVC|dam lining/i, 6);

const DAM_BENEFITS = [
  "Installation by experienced personnel using project-appropriate welding, anchoring and inspection procedures",
  "Top-quality materials from leading local suppliers",
  "Custom solutions tailored to your requirements",
  "Dedicated support from consultation to completion",
  "Competitive pricing with high-value outcomes",
  "Supplier-backed material warranty where applicable",
] as const;

export default function DamLinersPage() {
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: "Dam Linings", path: seo.path },
  ];

  return (
    <>
      <PageSeo
        breadcrumbs={breadcrumbs}
        schemas={[
          createServiceSchema({
            name: seo.serviceName ?? seo.title,
            serviceType: seo.serviceName ?? "Dam Linings",
            description: seo.description,
            path: seo.path,
            offers: [...DAM_LINERS_SCHEMA_OFFERS],
          }),
          createFaqPageSchema(FAQS),
        ]}
      />

      <Hero
        image={SITE_IMAGES.homeDamLiner}
        eyebrow="HDPE · PVC · Bitumen"
        title={seo.h1}
        description="Damtech supplies and installs HDPE, PVC and torch-on dam liners for earth dams, reservoirs, ponds and water storage applications across South Africa."
        breadcrumbs={breadcrumbs}
      />

      <ServiceIntroSection {...DAM_LININGS_INTRO} />

      <SiteSection tone="muted">
        <ComparisonTable
          title="At-a-glance comparison"
          columns={[
            { key: "type", label: "Lining type" },
            { key: "sizes", label: "Sizes" },
            { key: "uses", label: "Best for" },
            { key: "lifespan", label: "Typical service life" },
          ]}
          rows={LINER_TYPES.map((liner) => ({
            type: liner.title,
            sizes: liner.sizes,
            uses: liner.uses,
            lifespan: liner.lifespan,
          }))}
        />
        <p className="mt-4 text-sm text-slate-600">
          *Typical service life varies by material specification, UV exposure, subgrade preparation, installation quality, water chemistry and mechanical damage. Damtech confirms the relevant supplier specifications for each quoted system.
        </p>
      </SiteSection>

      <DamLinerSizeGuide liners={["pvc_550", "pvc_800", "hdpe_1_0", "hdpe_1_5", "hdpe_2_0"]} />

      <InfoCardGrid
        items={LINER_TYPES.map((liner) => ({
          id: liner.id,
          title: liner.title,
          description: liner.summary,
          href: liner.href,
          cta: "Learn more",
          Icon: liner.Icon,
        }))}
        heading="Compare Dam Lining Types"
        eyebrow="MATERIAL OPTIONS"
        intro="HDPE, PVC and bitumen torch-on dam linings for farms, mines, game lodges and commercial water storage."
      />

      <BenefitCardGrid
        items={DAM_BENEFITS}
        heading="Why Choose Damtech?"
        eyebrow="WHY DAMTECH"
        layout="checklist"
        intro="Practical dam lining installation with supplier-backed materials and clear communication from quote to handover."
        tone="default"
      />

      <SiteSection tone="muted">
        <SectionCta
          title="Not sure which dam lining fits your dam?"
          description="Share photos, approximate dimensions and how you use stored water — we will recommend HDPE, PVC or bitumen torch-on."
        />
      </SiteSection>

      <ServiceProseSections sections={DAM_LINERS_CONTENT.sections} />

      <ProcessStepsSection />

      <ProjectProofStrip title="Dam lining projects" projects={DAM_PROJECTS} />

      <SiteSection>
        <PageSectionHeader
          eyebrow="BY REGION"
          title="Dam Liners by Region"
          intro="Local conditions, typical uses and FAQs for dam lining in each area Damtech serves."
        />
        <ul className="home-why-choose__links">
          {FOOTER_REGION_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="home-why-choose__link-card">
                <span className="home-why-choose__link-label">Dam liners in {link.label}</span>
                <span className="home-why-choose__link-arrow" aria-hidden>
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </SiteSection>

      <FAQ items={FAQS} />

      <SiteSection tone="muted">
        <RelatedPageLinks links={DAM_LINERS_CONTENT.relatedLinks} />
      </SiteSection>

      <InternalServiceLinks currentPath={seo.path} />
      <CTA
        title="Have Questions About Your Dam?"
        description="Call us on +27 82 853 1026 or submit our quote form with dam dimensions and photos for a tailored dam lining recommendation."
      />
    </>
  );
}
