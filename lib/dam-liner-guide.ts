/**
 * Dam liner size guide: dam surface and liner to order for two typical earth
 * dams, using the method Damtech quotes with (lib/dam-liner-area.ts). The
 * per-m² rate applies to the dam surface (floor + walls).
 *
 * Prices: PUBLISHED_LINER_PRICES stays null until the owner has approved
 * customer-facing ranges (operations session). Pages show no prices while it
 * is null. Never put cost, margin or unapproved draft figures here: this file
 * is public.
 */
import { linerArea } from "./dam-liner-area.ts";

export const GUIDE_SIDE_SLOPE = 2;

export type GuideDam = { id: string; topLength: number; topWidth: number; depth: number };

/** Owner's choice: two worked examples (top size, 2:1 side slopes). */
export const GUIDE_DAMS: readonly GuideDam[] = [
  { id: "10x10x2", topLength: 10, topWidth: 10, depth: 2 },
  { id: "20x20x3", topLength: 20, topWidth: 20, depth: 3 },
];

export type GuideRow = {
  id: string;
  label: string;
  floor: string;
  volumeKl: number;
  surfaceM2: number;
  orderM2: number;
};

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function guideRow(d: GuideDam): GuideRow {
  const a = linerArea({ shape: "earth", topLength: d.topLength, topWidth: d.topWidth, depth: d.depth, sideSlope: GUIDE_SIDE_SLOPE });
  // Prismoidal volume from the floor to the top edge.
  const top = d.topLength * d.topWidth;
  const bottom = a.floorLength * a.floorWidth;
  const mid = ((d.topLength + a.floorLength) / 2) * ((d.topWidth + a.floorWidth) / 2);
  const volumeM3 = (d.depth / 6) * (top + 4 * mid + bottom);
  return {
    id: d.id,
    label: `${d.topLength} × ${d.topWidth} m, ${d.depth} m deep`,
    floor: `${a.floorLength} × ${a.floorWidth} m`,
    volumeKl: roundTo(volumeM3, 10),
    surfaceM2: Math.round(a.surfaceArea),
    orderM2: Math.round(a.orderArea),
  };
}

export const GUIDE_ROWS: readonly GuideRow[] = GUIDE_DAMS.map(guideRow);

export type PriceRange = readonly [number, number];
export type LinerKey = "pvc_550" | "pvc_850" | "hdpe_1_0" | "hdpe_1_5" | "hdpe_2_0";

export type PublishedLinerPrices = {
  /** Who approved publishing, and when (for the record). */
  approvedBy: string;
  approvedOn: string;
  /** Rand per m² of dam surface (floor + walls), incl. VAT. Omit what is not offered. */
  perM2: Partial<Record<LinerKey, { supply?: PriceRange; installed?: PriceRange }>>;
  /** Worked examples, incl. VAT, by guide dam id: { "10x10x2": { pvc_550: { supply: 16500 } } }. */
  examples?: Partial<Record<string, Partial<Record<LinerKey, { supply?: number; installed?: number }>>>>;
  notes?: readonly string[];
};

/**
 * Owner-approved customer-facing prices (operations session, 3 Dec 2026, "1. Yes").
 * PVC only. HDPE: owner said wait, so it stays "price on request".
 */
export const PUBLISHED_LINER_PRICES: PublishedLinerPrices | null = {
  approvedBy: "André de Lange (owner)",
  approvedOn: "2026-12-03",
  perM2: {
    // Installation is quoted per site (owner, 11 Dec 2026).
    pvc_550: { supply: [125, 140] },
    pvc_850: { supply: [175, 200] },
  },
  examples: {
    "10x10x2": { pvc_550: { supply: 17_500 } },
    "20x20x3": { pvc_550: { supply: 64_000 } },
  },
  notes: [
    "Includes a 1 m anchor trench strip around the top; digging the trench is part of earthworks, which are excluded, as is transport (quoted by distance).",
    "Lead time is usually 3 to 5 business days, or 5 to 10 when our installation crews are fully booked, and our crew installs about 1 000 m² of lining a day.",
  ],
};

/** One sentence on the published PVC rates, or null when none are published. */
export function pvcRateSentence(): string | null {
  const p = PUBLISHED_LINER_PRICES?.perM2.pvc_550;
  if (!p?.supply) return null;
  return `PVC 550 gsm dam lining costs ${formatRange(p.supply)} per m² of dam surface supplied, incl. VAT; installation is quoted per site. Smaller dams sit at the top of the range and large dams at the bottom.`;
}

export const LINER_LABELS: Record<LinerKey, string> = {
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

/** Liner to order uses Damtech's PVC method (3 m rolls); HDPE (rolls about 7 m wide) is laid out per dam. */
export function guideIncludesPvc(liners: readonly LinerKey[]): boolean {
  return liners.some((l) => l.startsWith("pvc"));
}

/** FAQ entries built from the guide, so the numbers on the page and in the schema match. */
export function guideFaqs(liners: readonly LinerKey[] = ["pvc_550"]): { question: string; answer: string }[] {
  const pvc = guideIncludesPvc(liners);
  const r20 = GUIDE_ROWS.find((r) => r.id === "20x20x3")!;
  const r10 = GUIDE_ROWS.find((r) => r.id === "10x10x2")!;
  return [
    {
      question: "How much dam liner do I need for a 20 x 20 m dam that is 3 m deep?",
      answer: `A 20 × 20 m dam (measured at the top), 3 m deep with 2:1 side slopes, has a floor of ${r20.floor} and about ${r20.surfaceM2} m² of dam surface to line, including 1 m of liner into an anchor trench around the top. It holds roughly ${groupThousands(r20.volumeKl)} kL. ${
        pvc
          ? `Because PVC comes in 3 m rolls that overlap, about ${r20.orderM2} m² of PVC liner is used.`
          : "HDPE comes in rolls about 7 m wide that are welded on site, so the liner to order is worked out from the dam's layout when we quote."
      } Damtech confirms the final area after measuring the dam.`,
    },
    {
      question: "How much liner does a small 10 x 10 m dam need?",
      answer: `A 10 × 10 m dam, 2 m deep with 2:1 slopes, has about ${r10.surfaceM2} m² of dam surface (floor and walls). ${
        pvc
          ? `With PVC roll overlaps and offcuts, about ${r10.orderM2} m² of liner is used.`
          : "The HDPE liner to order depends on the roll layout and is confirmed when we quote."
      }`,
    },
  ];
}
