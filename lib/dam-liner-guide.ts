/**
 * Dam liner size guide: liner area and material to order for common earth
 * dam sizes, worked out with the same method and defaults as the public Dam
 * Lining Area calculator (/calculators/#dam-lining-area). Planning figures,
 * not a quote.
 *
 * Prices: PUBLISHED_LINER_PRICES stays null until the owner has approved
 * customer-facing ranges (operations session). Pages show no prices while it
 * is null. Never put cost or margin here: this file is public.
 */
import { damLiningAreas } from "./calculators-logic.ts";

/** Same fixed planning defaults as the public calculator. */
export const GUIDE_DEFAULTS = { sideSlope: 2, freeboard: 0.5, overlap: 0.3, anchorTrench: 1, wastage: 10 } as const;

export type GuideDam = { id: string; topLength: number; topWidth: number; depth: number };

/** Common farm and irrigation dam sizes (top length x top width x depth, 2:1 side slopes). */
export const GUIDE_DAMS: readonly GuideDam[] = [
  { id: "10x10x2", topLength: 10, topWidth: 10, depth: 2 },
  { id: "15x15x2", topLength: 15, topWidth: 15, depth: 2 },
  { id: "20x20x3", topLength: 20, topWidth: 20, depth: 3 },
  { id: "30x20x3", topLength: 30, topWidth: 20, depth: 3 },
  { id: "40x30x3", topLength: 40, topWidth: 30, depth: 3 },
  { id: "50x40x4", topLength: 50, topWidth: 40, depth: 4 },
];

export type GuideRow = {
  id: string;
  label: string;
  bottom: string;
  volumeKl: number;
  linerAreaM2: number;
  materialM2: number;
};

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function guideRow(d: GuideDam): GuideRow {
  const { sideSlope } = GUIDE_DEFAULTS;
  const bottomLength = Math.max(d.topLength - 2 * sideSlope * d.depth, 1);
  const bottomWidth = Math.max(d.topWidth - 2 * sideSlope * d.depth, 1);
  const areas = damLiningAreas({ ...GUIDE_DEFAULTS, topLength: d.topLength, topWidth: d.topWidth, bottomLength, bottomWidth, depth: d.depth });
  // Prismoidal volume from floor to top edge.
  const top = d.topLength * d.topWidth;
  const bottom = bottomLength * bottomWidth;
  const mid = ((d.topLength + bottomLength) / 2) * ((d.topWidth + bottomWidth) / 2);
  const volumeM3 = (d.depth / 6) * (top + 4 * mid + bottom);
  return {
    id: d.id,
    label: `${d.topLength} × ${d.topWidth} m, ${d.depth} m deep`,
    bottom: `${bottomLength} × ${bottomWidth} m`,
    volumeKl: roundTo(volumeM3, 10),
    linerAreaM2: roundTo(areas.rawLinerArea, 5),
    materialM2: roundTo(areas.materialArea, 5),
  };
}

export const GUIDE_ROWS: readonly GuideRow[] = GUIDE_DAMS.map(guideRow);

export type PriceRange = readonly [number, number];

export type PublishedLinerPrices = {
  /** Who approved publishing, and when (shown nowhere; for the record). */
  approvedBy: string;
  approvedOn: string;
  /** Rand per m² incl. VAT, by liner. Omit a liner or scope that is not offered. */
  perM2: Partial<Record<"pvc_550" | "pvc_850" | "hdpe_1_0" | "hdpe_1_5" | "hdpe_2_0", { supply?: PriceRange; installed?: PriceRange }>>;
  /** Approved example totals incl. VAT by guide dam id and liner, e.g. { "20x20x3": { hdpe_1_5: [a, b] } }. */
  examples?: Partial<Record<string, Partial<Record<string, PriceRange>>>>;
  minimumCharge?: number | null;
  notes?: readonly string[];
};

/** Null until the owner approves publishing ranges. */
export const PUBLISHED_LINER_PRICES: PublishedLinerPrices | null = null;

export const LINER_LABELS: Record<string, string> = {
  pvc_550: "PVC 550 gsm",
  pvc_850: "PVC 850 gsm",
  hdpe_1_0: "HDPE 1.0 mm",
  hdpe_1_5: "HDPE 1.5 mm",
  hdpe_2_0: "HDPE 2.0 mm",
};

/** 12345 -> "12 345" (plain spaces, same on server and client). */
export function groupThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatRand(n: number): string {
  return `R ${groupThousands(n)}`;
}

export function formatRange([a, b]: PriceRange): string {
  return a === b ? formatRand(a) : `${formatRand(a)} – ${formatRand(b)}`;
}

/** FAQ entries built from the guide, so the numbers on the page and in the schema match. */
export function guideFaqs(): { question: string; answer: string }[] {
  const r20 = GUIDE_ROWS.find((r) => r.id === "20x20x3")!;
  const r10 = GUIDE_ROWS.find((r) => r.id === "10x10x2")!;
  return [
    {
      question: "How much dam liner do I need for a 20 x 20 m dam that is 3 m deep?",
      answer: `With 2:1 side slopes and 0.5 m freeboard, a 20 × 20 m dam that is 3 m deep has about ${r20.linerAreaM2} m² of lined surface and holds roughly ${groupThousands(r20.volumeKl)} kL to the top. Allow about ${r20.materialM2} m² of liner material once seam overlaps, the anchor trench and cutting waste are added. Damtech confirms the final area after measuring the dam.`,
    },
    {
      question: "How much liner does a small 10 x 10 m dam need?",
      answer: `A 10 × 10 m dam, 2 m deep with 2:1 slopes, has about ${r10.linerAreaM2} m² of lined surface. With overlaps, a 1 m anchor trench and 10% waste, plan for roughly ${r10.materialM2} m² of liner.`,
    },
  ];
}
