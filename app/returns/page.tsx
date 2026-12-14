import { PVC_CANCELLATION, PVC_DAMAGE } from "@/lib/shop/pvc-policy";
import { Hero } from "@/components/Hero";
import { PageSeo } from "@/components/PageSeo";
import { SiteSection } from "@/components/SiteSection";
import { MERCHANT_RETURN_POLICY_COPY } from "@/lib/catalogue/merchant-policies";
import { createMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";

const path = "/returns";

export const metadata = createMetadata({
  title: "Returns and Cancellation | Damtech",
  description:
    "How to cancel a PVC liner or catalogue kit order and report damaged or incorrect goods to Damtech.",
  path,
});

export default function ReturnsPage() {
  return (
    <>
      <PageSeo
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Returns and cancellation", path },
        ]}
      />
      <Hero
        compact
        eyebrow="Legal"
        title="Returns and cancellation"
        description="Cancellation and returns depend on the product you ordered."
      />
      <SiteSection>
        <div className="catalogue-prose space-y-4">
          <h2 id="pvc" className="scroll-mt-32">PVC tank liners</h2>
          <p>{PVC_CANCELLATION}</p>
          <p>{PVC_DAMAGE}</p>
          <p>To cancel or report a problem, email <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> or call {siteConfig.phone} with your order reference.</p>
          <h2 id="kits">Supply-only catalogue kits</h2>
          <p>{MERCHANT_RETURN_POLICY_COPY.summary}</p>
          <h2>Before the invoice is paid</h2>
          <p>{MERCHANT_RETURN_POLICY_COPY.unpaidCancellation}</p>
          <h2>Damaged or incorrect goods</h2>
          <p>{MERCHANT_RETURN_POLICY_COPY.damagedOrWrong}</p>
          <h2>What is not returnable</h2>
          <p>{MERCHANT_RETURN_POLICY_COPY.notReturnable}</p>
          <p>
            {MERCHANT_RETURN_POLICY_COPY.contactIntro}{" "}
            <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>{" "}
            · {siteConfig.phone}. Quote your order reference.
          </p>
        </div>
      </SiteSection>
    </>
  );
}
