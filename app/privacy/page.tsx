import { Hero } from "@/components/Hero";
import { LegalSupplierDetails } from "@/components/LegalSupplierDetails";
import { PageSeo } from "@/components/PageSeo";
import { SiteSection } from "@/components/SiteSection";
import { LEGAL_ENTITY } from "@/lib/legal-entity";
import { createMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";

const path = "/privacy";

export const metadata = createMetadata({
  title: "Privacy Policy | Damtech",
  description:
    "How Damtech collects and uses customer details for quotes, catalogue orders and invoices in South Africa.",
  path,
});

export default function PrivacyPage() {
  return (
    <>
      <PageSeo
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Privacy policy", path },
        ]}
      />
      <Hero
        compact
        eyebrow="Legal"
        title="Privacy policy"
        description="How Damtech uses your details for quotes and orders, and how you can control optional analytics and advertising."
      />
      <SiteSection>
        <div className="catalogue-prose space-y-4">
          <p>
            {LEGAL_ENTITY.legalName} (“Damtech”, “we”) is the responsible party
            under the Protection of Personal Information Act 4 of 2013 (POPIA).
            We use personal information to respond to enquiries, prepare
            invoices and process catalogue orders. We do not sell personal
            information.
          </p>
          <LegalSupplierDetails heading="Who we are" headingId="who-we-are" />
          <h2>What we collect</h2>
          <p>
            Depending on the form you submit, this may include your name,
            business name, email address, phone number, billing address,
            delivery address, VAT number, purchase-order number and project
            notes. Catalogue orders also store the SKU, quantity and price
            snapshot for that order. If you allow marketing, your enquiry
            may also include your entry page, referring site, campaign tags and
            advertising click identifiers so we can see how you found us.
          </p>
          <h2>How we use it</h2>
          <p>
            We use this information to confirm orders, send invoices, arrange
            delivery, answer RFQs and keep records required for South African
            tax and consumer law. That processing is needed to take steps at
            your request, to perform the supply contract, and to meet legal
            duties. Order confirmation emails are sent through our email
            provider. Hosting and database providers store the records so our
            team can fulfil the work.
          </p>
          <h2>How long we keep it</h2>
          <p>
            Enquiry and order records are kept while we complete the work and
            for as long as South African tax and consumer law requires. Tax
            invoices and the records that support them are kept for at least
            five years from the end of the relevant tax year. After that we
            delete or de-identify the information unless a dispute, warranty
            claim or legal duty requires a longer hold.
          </p>
          <h2>Analytics</h2>
          <p>
            We count views of public pages separately from optional cookies. These
            daily totals continue if you reject optional cookies. Our counter stores
            only the date, public page path and total views. It uses no cookies or
            visitor identifiers and excludes private links. Like other web requests,
            the count request passes through our hosting provider.
          </p>
          <p>
            You can request a quote or place an order without allowing optional
            cookies. We store your choice in this browser until you change it
            or clear your site data. Use Cookie settings in the footer to
            change your choices or withdraw consent.
          </p>
          <p>
            With analytics enabled, we use Google Tag Manager, Google Analytics
            and Vercel Speed Insights to measure visits and site performance.
            With marketing enabled, we use Meta Pixel to measure advertising
            and store campaign details for your browser session. These services
            may receive your IP address and page URL and may set cookies or
            similar identifiers. Withdrawal stops future tracking in this
            browser. It cannot recall information already sent.
          </p>
          <h2>What we do not collect online</h2>
          <p>
            We do not collect card numbers or banking credentials through this
            website. Payment is made against the official Damtech invoice using
            the banking details shown on that invoice.
          </p>
          <h2>Your rights</h2>
          <p>
            Under POPIA you may ask us for access to the personal information
            we hold about you, ask us to correct it, object to our processing,
            or ask us to delete it where no legal duty requires us to keep it.
            To do that, email{" "}
            <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> or
            call {siteConfig.phone}. If you are not satisfied, you may complain
            to the Information Regulator (South Africa) at{" "}
            <a
              href="https://inforegulator.org.za/"
              target="_blank"
              rel="noopener noreferrer"
            >
              inforegulator.org.za
            </a>
            .
          </p>
          <h2>Contact</h2>
          <p>
            Questions about this policy:{" "}
            <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> or{" "}
            {siteConfig.phone}.
          </p>
        </div>
      </SiteSection>
    </>
  );
}
