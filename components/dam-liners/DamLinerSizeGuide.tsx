import Link from "next/link";
import { PageSectionHeader } from "@/components/PageSectionHeader";
import { SiteSection } from "@/components/SiteSection";
import {
  GUIDE_DEFAULTS,
  GUIDE_ROWS,
  LINER_LABELS,
  PUBLISHED_LINER_PRICES,
  formatRange,
  groupThousands,
} from "@/lib/dam-liner-guide";

type Props = {
  /** Which liners to show example prices for, once prices are published. */
  liners?: readonly string[];
  id?: string;
};

/**
 * Liner area and material for common dam sizes (same method as the public
 * calculator). Price columns and the per-m² table appear only once the owner
 * has approved published ranges.
 */
export function DamLinerSizeGuide({ liners = ["pvc_550", "hdpe_1_5"], id = "liner-size-guide" }: Props) {
  const prices = PUBLISHED_LINER_PRICES;
  const priceCols = prices?.examples ? liners.filter((l) => GUIDE_ROWS.some((r) => prices.examples?.[r.id]?.[l])) : [];
  const perM2 = prices ? Object.entries(prices.perM2).filter(([key]) => liners.includes(key)) : [];

  return (
    <>
      <SiteSection>
        <PageSectionHeader
          id={id}
          eyebrow="SIZE GUIDE"
          title="How Much Dam Liner Do You Need?"
          intro="Lined area and liner to order for common earth dam sizes, worked out with the same method as our Dam Lining Area calculator. Use it to budget before we measure your dam."
        />
      </SiteSection>
      <SiteSection tone="muted">
        <div className="site-prose-sections">
          <div className="site-data-table">
            <h3 className="site-data-table__title">Liner area by dam size</h3>
            <table>
              <thead>
                <tr>
                  <th scope="col">Dam (top, depth)</th>
                  <th scope="col">Floor</th>
                  <th scope="col">Holds about</th>
                  <th scope="col">Lined area</th>
                  <th scope="col">Liner to order</th>
                  {priceCols.map((l) => <th key={l} scope="col">{LINER_LABELS[l] ?? l}, incl. VAT</th>)}
                </tr>
              </thead>
              <tbody>
                {GUIDE_ROWS.map((r) => (
                  <tr key={r.id}>
                    <td>{r.label}</td>
                    <td>{r.bottom}</td>
                    <td>{groupThousands(r.volumeKl)} kL</td>
                    <td>{groupThousands(r.linerAreaM2)} m²</td>
                    <td>{groupThousands(r.materialM2)} m²</td>
                    {priceCols.map((l) => {
                      const range = prices?.examples?.[r.id]?.[l];
                      return <td key={l}>{range ? formatRange(range) : "On request"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-subtle">
            {`Assumes ${GUIDE_DEFAULTS.sideSlope}:1 side slopes, ${GUIDE_DEFAULTS.freeboard} m freeboard, ${GUIDE_DEFAULTS.overlap} m seam overlap and a ${GUIDE_DEFAULTS.anchorTrench} m anchor trench around the top, plus ${GUIDE_DEFAULTS.wastage}% for cutting and detailing. Steeper or gentler slopes, rounded corners and outlets change the figures. `}
            <Link href="/calculators/#dam-lining-area">Work out your own dam</Link>
            {" or "}
            <Link href="/quote/">send us the measurements</Link>
            {" and we will confirm the area."}
          </p>

          {perM2.length ? (
            <div className="site-data-table">
              <h3 className="site-data-table__title">Price ranges per m², incl. VAT</h3>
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
                      <td>{LINER_LABELS[key] ?? key}</td>
                      <td>{v?.supply ? formatRange(v.supply) : "Not offered"}</td>
                      <td>{v?.installed ? formatRange(v.installed) : "Not offered"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {prices?.minimumCharge ? <p className="text-sm text-subtle">{`Minimum job charge: R ${groupThousands(prices.minimumCharge)} incl. VAT.`}</p> : null}
              {prices?.notes?.length ? (
                <ul className="text-sm text-subtle">{prices.notes.map((n) => <li key={n}>{n}</li>)}</ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </SiteSection>
    </>
  );
}
