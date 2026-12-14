import { PVC_CANCELLATION, PVC_COLLECTION } from "@/lib/shop/pvc-policy";
import Link from "next/link";
import { Hero } from "@/components/Hero";
import { LegalSupplierDetails } from "@/components/LegalSupplierDetails";
import { PageSeo } from "@/components/PageSeo";
import { SiteSection } from "@/components/SiteSection";
import { createMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";

const path = "/terms";

export const metadata = createMetadata({
  title: "Terms of Sale | Damtech",
  description:
    "Terms for PVC liners paid via PayFast and supply-only kits paid by invoice, including lead times, delivery and collection.",
  path,
});

export default function TermsPage() {
  return (
    <>
      <PageSeo
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Terms", path },
        ]}
      />
      <Hero
        compact
        eyebrow="Legal"
        title="Terms of sale"
        description="Choose the terms for your PVC liner or supply-only catalogue kit."
      />
      <SiteSection>
        <div className="catalogue-prose space-y-4">
          <h2 id="pvc" className="scroll-mt-32">PVC tank liners</h2>
          <p>Pay online through PayFast. We start manufacturing after payment is
            confirmed and order checks are complete. Allow 3–5 business days for manufacture.
            We quote delivery separately and confirm timing for your address.</p>
          <p>{PVC_COLLECTION}</p>
          <p>{PVC_CANCELLATION}</p>
          <p><Link href="/returns/#pvc" className="underline">PVC cancellations and damaged goods</Link></p>
          <h2 id="kits">Supply-only catalogue kits</h2>
          <p>
            Catalogue prices are VAT-inclusive for the supply-only kit. Delivery
            and installation are excluded unless Damtech quotes them separately.
          </p>
          <LegalSupplierDetails />
          <h2>Orders and invoices</h2>
          <p>
            Placing an order records the kit, quantity, customer details and
            delivery address. It does not take payment. Damtech sends a tax
            invoice separately. Payment must be made only using the banking
            details on that invoice.
          </p>
          <h2>Fulfilment</h2>
          <p>
            Catalogue kits are delivery only throughout South Africa. DamTech
            does not offer collection for these kits. Delivery is calculated from the kit shipping
            weight in kilograms because kit sizes differ substantially. DamTech
            will confirm the delivery charge on the formal invoice. Delivery is
            never added as a hidden amount to the online kit total.
          </p>
          <h2>Availability and lead times</h2>
          <p>
            Kits are made to order and available to order. Manufacturing takes
            5–10 business days after cleared payment and order checks. Estimated delivery takes a
            further 3–5 business days from dispatch.
          </p>
          <h2>Returns</h2>
          <p>
            Returns are accepted only when a catalogue kit arrives damaged or is
            the wrong product. Made-to-order kits that were supplied correctly
            are not returnable. See the{" "}
            <Link href="/returns/" className="text-water hover:underline">
              returns and cancellation
            </Link>{" "}
            page.
          </p>
          <h2>Custom work</h2>
          <p>
            Installation, modified fittings, non-standard sizes and unusual
            delivery requirements remain quotation items. Use the custom-quote
            form for that work.
          </p>
          <p>
            Contact: <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>{" "}
            · {siteConfig.phone}.
          </p>
        </div>
      </SiteSection>
    </>
  );
}
