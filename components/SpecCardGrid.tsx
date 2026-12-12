import { PageSectionHeader } from "@/components/PageSectionHeader";
import { SiteSection } from "@/components/SiteSection";

type SpecItem = {
  label: string;
  value: string;
};

type SpecCardGridProps = {
  specs: readonly SpecItem[];
  heading?: string;
  eyebrow?: string;
  intro?: string;
  headingId?: string;
  tone?: "default" | "muted";
};

/** Specification list: label and value rows with hairline rules. */
export function SpecCardGrid({
  specs,
  heading = "Specifications",
  eyebrow = "TECHNICAL DETAIL",
  intro,
  headingId = "specifications-heading",
  tone = "default",
}: SpecCardGridProps) {
  return (
    <SiteSection tone={tone} aria-labelledby={headingId}>
      <PageSectionHeader
        id={headingId}
        eyebrow={eyebrow}
        title={heading}
        intro={intro}
      />
      <dl className="dt-spec-list">
        {specs.map((spec) => (
          <div key={spec.label} className="dt-spec-list__row">
            <dt className="dt-spec-list__label">{spec.label}</dt>
            <dd className="dt-spec-list__value">{spec.value}</dd>
          </div>
        ))}
      </dl>
    </SiteSection>
  );
}
