/**
 * Schematic cross-section of a lined earth dam (MOTION-SPEC M24), drawn in
 * code, not a photo. Server-rendered: the labels and caption are real text
 * and are never hidden; the liner draw-in is CSS-only (see brand-pages.css).
 */
export function LinerCrossSection() {
  return (
    <figure className="dt-xsection" data-reveal>
      <svg
        viewBox="0 0 640 260"
        role="img"
        aria-label="Cross-section sketch of a lined earth dam: the HDPE liner lies on a prepared subgrade, with geotextile underlay on stony ground, and its edges are buried in anchor trenches along the crest."
        className="dt-xsection__svg"
      >
        {/* subgrade (earth) */}
        <path d="M0 60 H120 L220 210 H420 L520 60 H640 V260 H0 Z" className="dt-xsection__earth" />
        {/* anchor trenches, backfilled */}
        <path d="M50 60 V96 H76 V60 M564 60 V96 H590 V60" className="dt-xsection__trench" />
        {/* water */}
        <path d="M156 112 H484 L418 207 H222 Z" className="dt-xsection__water" />
        {/* geotextile underlay, just beneath the liner */}
        <path d="M120 67 L220 217 H420 L520 67" className="dt-xsection__geo" />
        {/* liner: from one anchor trench, over the crest, down and up, into the other */}
        <path
          d="M58 92 V60 H120 L220 210 H420 L520 60 H582 V92"
          pathLength={1}
          className="dt-xsection__liner"
        />

        {/* labels and leaders */}
        <path d="M100 58 V36" pathLength={1} className="dt-xsection__lead" />
        <text x="100" y="28" textAnchor="middle" className="dt-xsection__label">
          Crest
        </text>
        <path d="M63 98 L48 138" pathLength={1} className="dt-xsection__lead" />
        <text x="12" y="154" className="dt-xsection__label">
          Anchor trench
        </text>
        <path d="M476 120 L510 120" pathLength={1} className="dt-xsection__lead" />
        <text x="516" y="124" className="dt-xsection__label">
          HDPE liner
        </text>
        <path d="M320 218 V230" pathLength={1} className="dt-xsection__lead" />
        <text x="320" y="252" textAnchor="middle" className="dt-xsection__label">
          Geotextile underlay
        </text>
        <text x="560" y="238" textAnchor="middle" className="dt-xsection__label">
          Subgrade
        </text>
      </svg>
      <figcaption className="dt-xsection__caption">
        How an HDPE dam liner is built up: the subgrade is cleared, graded and compacted, geotextile
        underlay is used on stony ground, and the welded liner is anchored in trenches along the crest.
        Schematic, not to scale.
      </figcaption>
    </figure>
  );
}
