import Link from "next/link";
import { PageSectionHeader } from "@/components/PageSectionHeader";
import { SiteSection } from "@/components/SiteSection";
import {
  GUIDE_ROWS,
  GUIDE_SIDE_SLOPE,
  LINER_LABELS,
  PUBLISHED_LINER_PRICES,
  formatRand,
  formatRange,
  groupThousands,
  guideIncludesPvc,
  type LinerKey,
} from "@/lib/dam-liner-guide";

type Props = {
  /** Which liners to show prices for, once prices are published. */
  liners?: readonly LinerKey[];
  id?: string;
};

/**
 * Dam surface and liner to order for two typical dams (Damtech's quoting
 * method). Once the owner approves published ranges, a per-m² price table
 * and the worked example prices appear.
 */
export function DamLinerSizeGuide({ liners = ["pvc_550", "hdpe_1_5"], id = "liner-size-guide" }: Props) {
  const prices = PUBLISHED_LINER_PRICES;
  const showOrder = guideIncludesPvc(liners);
  const hasHdpe = liners.some((l) => l.startsWith("hdpe"));
  const rollNote = showOrder
    ? `Liner to order allows for PVC's 3 m rolls overlapping and offcuts${hasHdpe ? "; HDPE comes in rolls about 7 m wide and is laid out per dam" : ""}.`
    : "HDPE comes in rolls about 7 m wide that are welded on site, so the liner to order is worked out from your dam's layout when we quote.";
  const perM2 = prices ? liners.filter((l) => prices.perM2[l]).map((l) => [l, prices.perM2[l]!] as const) : [];
  const exampleCols = prices?.examples
    ? liners.flatMap((l) =>
        (["supply", "installed"] as const)
          .filter((scope) => GUIDE_ROWS.some((r) => prices.examples?.[r.id]?.[l]?.[scope]))
          .map((scope) => ({ l, scope })),
      )
    : [];

  return (
    <>
      <SiteSection>
        <PageSectionHeader
          id={id}
          eyebrow="SIZE GUIDE"
          title="How Much Dam Liner Do You Need?"
          intro={`Dam surface is the floor plus the walls, measured the way we quote.${
            showOrder ? " Liner to order adds the roll overlaps and offcuts." : ""
          } Two typical farm dams as worked examples.`}
        />
      </SiteSection>
      <SiteSection tone="muted">
        <div className="site-prose-sections">
          {perM2.length ? (
            <div className="site-data-table">
              <h3 className="site-data-table__title">Price per m² of dam surface, incl. VAT</h3>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Liner</th>
                    <th scope="col">Supply only</th>
                    <th scope="col">Supplied and installed</th>
                  </tr>
                </thead>
                <tbody>
                  {perM2.map(([key, v]) => (
                    <tr key={key}>
                      <td>{LINER_LABELS[key]}</td>
                      <td>{v.supply ? formatRange(v.supply) : "Not offered"}</td>
                      <td>{v.installed ? formatRange(v.installed) : "Installation quoted per site"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-sm text-subtle">Smaller dams sit at the top of the range and large dams at the bottom.</p>
            </div>
          ) : null}

          <div className="site-data-table">
            <h3 className="site-data-table__title">Worked examples</h3>
            <table>
              <thead>
                <tr>
                  <th scope="col">Dam (top, depth)</th>
                  <th scope="col">Floor</th>
                  <th scope="col">Holds about</th>
                  <th scope="col">Dam surface</th>
                  {showOrder ? <th scope="col">Liner to order</th> : null}
                  {exampleCols.map(({ l, scope }) => (
                    <th key={`${l}-${scope}`} scope="col">{`${LINER_LABELS[l]} ${scope === "supply" ? "supplied" : "installed"}, incl. VAT`}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GUIDE_ROWS.map((r) => (
                  <tr key={r.id}>
                    <td>{r.label}</td>
                    <td>{r.floor}</td>
                    <td>{groupThousands(r.volumeKl)} kL</td>
                    <td>{groupThousands(r.surfaceM2)} m²</td>
                    {showOrder ? <td>{groupThousands(r.orderM2)} m²</td> : null}
                    {exampleCols.map(({ l, scope }) => {
                      const v = prices?.examples?.[r.id]?.[l]?.[scope];
                      return <td key={`${l}-${scope}`}>{v ? `about ${formatRand(v)}` : "On request"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-subtle">
            {`Top size measured at the top of the bank, ${GUIDE_SIDE_SLOPE}:1 side slopes, walls lined to the top and 1 m into an anchor trench around it. ${rollNote} ${
              perM2.length && prices?.notes?.length
                ? prices.notes.join(" ")
                : "Prices for these liners are on request. Earthworks, including digging the anchor trench, are quoted per site."
            } `}
            <Link href="/calculators/#dam-lining-area">Work out your own dam</Link>
            {" or "}
            <Link href="/quote/">send us the measurements</Link>
            {" and we will confirm the area."}
          </p>
        </div>
      </SiteSection>
    </>
  );
}
