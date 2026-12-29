# SEO Contract: dam-tech.co.za

**Owner:** SEO Strategist & Technical Gatekeeper chat · **Baseline:** `docs/seo/snapshots/baseline-2026-12-12b.json` (145 sitemap URLs, `main` @ a3009e5 after the 12 Dec design and motion PRs up to #141; `baseline-2026-12-12.json` (main @ 712a7ec), `baseline-2026-12-11b.json` and the original 173-URL `baseline-2026-12-11.json` are kept for history) · **Effective:** 11 Dec 2026, baseline moved 12 Dec 2026

This contract binds the **Web Designer** and **Animator** chats (and any other session doing design, layout, motion or CSS work). It sits on top of `CLAUDE.md`; where they overlap, the stricter rule wins.

Design and motion work may change **how a page looks**. It must not change **what search engines read**: URLs, titles, descriptions, canonicals, robots, headings, JSON-LD, internal links, indexable text and Core Web Vitals. Anything in those areas goes to the SEO chat first.

---

## 1. How to prove you did not break SEO (required before every commit that touches a public template)

```
npx tsc --noEmit && npm run lint && npm test && npm run build
npx next start -p 3100
node scripts/seo-snapshot.mjs http://127.0.0.1:3100 docs/seo/snapshots/after.json
node scripts/seo-snapshot.mjs --diff docs/seo/snapshots/baseline-2026-12-12b.json docs/seo/snapshots/after.json docs/seo/snapshots/diff-latest.md
node scripts/perf-lab.mjs http://127.0.0.1:3100 3 / /dam-liners/ /steel-water-storage-tanks/ /pvc-tank-liners/ /pvc-tank-liners/dmt-pvc-550-05m-2r/ /blog/farm-dam-leak-repair/
```

- The diff must show **zero** changes to title, description, canonical, robots, OG title/description, headings, JSON-LD, links and route list. A "text blocks missing" or "text visible on mobile before but not after" finding is a failure unless the SEO chat signs it off.
- Put the diff and the perf-lab output in the PR description. A PR with an unexplained SEO diff is not merged.
- Use port 3100 for checks. Never stop the owner's `next dev` on port 3000.
- Only the SEO chat moves the baseline (`baseline-YYYY-MM-DD.json`), after an approved SEO change is live.

---

## 2. URLs (locked)

- **Host:** `https://www.dam-tech.co.za`. `dam-tech.co.za` and `http://` must keep redirecting permanently to `https://www.` (verified 11 Dec 2026).
- **Trailing slash:** every public URL ends in `/` (Next `trailingSlash: true`). Do not change it.
- **The URLs in Appendix A are frozen.** (Since PR #92, the 28 quote-only PVC sizes in it stay live but are `noindex, follow` and out of the sitemap, so the sitemap lists 145.) Do not rename, move, merge, delete or add routes, or change slugs, SKU slugs (`/pvc-tank-liners/dmt-pvc-<gsm>-<dd>m-<rows>r/`) or blog/project slugs.
- **Redirects** (`next.config.*`, `lib/*redirect*`, `lib/blog-url-moves.ts`): untouchable. The old WordPress URLs still earn impressions, and they reach Google only through these 301s.
- **robots.txt** (`app/robots.ts`, `ROBOTS_DISALLOW_PATHS` in `lib/site.ts`) and **sitemap** (`app/sitemap.ts`, `lib/sitemap.ts`, `lib/sitemap-lastmod.generated.ts`): untouchable.
- **Non-indexed routes stay non-indexed:** `/admin/`, `/api/`, `/auth/`, `/q/`, `/rq/`, `/order/`, `/thank-you/`, `/quote/success`, `/category/`, `/author/`, `/feeds/`, `/pvc-tank-liners/checkout/*`. Design work must not touch `/admin/`, `/api/` or the PayFast checkout at all (`CLAUDE.md`).
- Links stay real `<a href>` elements (Next `<Link>`). Never turn a navigational link into a `<button>`, an `onClick` handler, or a link that only appears after JavaScript runs or the user interacts.

## 3. Canonicals and robots meta (locked)

- Every indexable page has a self-referencing absolute canonical: `https://www.dam-tech.co.za<path>/`. It is produced by `createMetadata()` in `lib/seo.ts`; no page sets its own canonical.
- Every indexable page renders `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1`.
- Paginated blog pages (`/blog/page/N/`) are canonical to themselves, **never** to `/blog/`.
- No `noindex`, `nofollow`, `data-nosnippet` or `max-snippet` changes without SEO sign-off.

## 4. Titles and meta descriptions (locked)

The exact current strings are in the baseline file. These are the patterns they follow. New pages are added only through the SEO chat.

| Template | Title pattern | Example |
|---|---|---|
| Service / hub / local pages | `<Primary keyword phrase> \| Damtech` (a few use `\| Damtech South Africa`) | `Farm Dam Lining & Earth Dam Liners … \| Damtech` |
| Blog post | `<Post SEO title> \| Damtech` | `Aluzinc vs Galvanised Steel Water Tanks \| Damtech` |
| Blog index / pages | `Dam Liner & Water Storage Guides \| The Damtech Blog[ — Page N]` | |
| Project (case study) | `<Material> <Job>, <Place> \| Damtech` | `HDPE Dam Lining, Pecan Nut Farm Barberton \| Damtech` |
| Tank product | `<Size> <Product> for Sale South Africa \| Damtech` | `10 000L Fish Pond for Sale South Africa \| Damtech` |
| PVC liner SKU | `<gsm> gsm PVC Tank Liner <D> m × <H> m \| Buy Online` or `\| Request a Quote`, then `\| Damtech` | `550 gsm PVC Tank Liner 3 m × 1.52 m \| Buy Online \| Damtech` |

- Titles 25–62 characters where possible. Descriptions 70–160 characters, one per page, no duplicates (all 173 are unique today).
- OG title/description mirror title/description. OG/Twitter images come from `createMetadata()` or the page's own `opengraph-image`. Do not swap them for decorative art.
- **Prices, lead times, warranties and service areas in titles and descriptions are facts.** Only the SEO chat changes them, with owner approval.

## 5. Headings H1–H6 (locked)

Verified on all 173 URLs: **exactly one `<h1>`**, no skipped levels, no empty headings.

- Heading **wording and order are frozen** (`CLAUDE.md`). You may restyle a heading but not reword, re-level, split, merge, reorder or remove it.
- One `<h1>` per page, rendered by the `Hero` component (or the blog/project masthead). A design must not add a second H1, demote it, or render the H1 only on desktop.
- Style with classes, not by changing the level. Visual size is free: a heading can look like a label and keep its level, and a big display line that is not a heading stays a `<p>`/`<span>`.
- Eyebrows, kicker labels, stat numbers, card meta and button text must **not** be headings.
- Headings and their body text are server-rendered and visible in the initial HTML on mobile and desktop. They must not be injected by JavaScript, hidden with `display:none`/`visibility:hidden`, or placed in a collapsed accordion unless they already are today.

## 6. Structured data (locked: must stay as complete as today)

Coverage in the baseline:

| Template | Required JSON-LD (all present today) |
|---|---|
| Every page (`app/layout.tsx`) | `Organization` (with `hasMerchantReturnPolicy`; no ShippingService since P1-4), `LocalBusiness`+`GeneralContractor`, `WebSite` |
| Every page except `/` | `BreadcrumbList` matching the visible breadcrumb |
| Service, hub and local pages | `Service` (37), `FAQPage` where the page shows an FAQ (48), `Offer`/`OfferCatalog` where prices are shown |
| Tank products, PVC hub | `Product` + `Offer` |
| PVC liner SKUs | `Product` + `Offer` (with own `shippingDetails` 3–5 + 3–5 days and `hasMerchantReturnPolicy`) on the 48 online sizes; the 28 quote-only sizes have none and are `noindex, follow` |
| Blog posts | `BlogPosting` + `WebPage` |
| Projects | `CreativeWork` |

- JSON-LD is built only in `lib/seo.ts`, `lib/catalogue/*`, `lib/shop/pvc-merchant.ts` and rendered through `PageSeo`. Design work does not edit these files.
- **Visible-content parity:** every FAQ question/answer, price, product name and breadcrumb in the JSON-LD must stay visible on the page. Removing or hiding an FAQ block, price row or breadcrumb breaks the schema and can trigger a manual action.
- No fake `Review`/`AggregateRating`, no invented `areaServed`, certifications, years or prices (`CLAUDE.md`).

## 7. Internal links (locked)

- Header navigation, footer link set, breadcrumbs, "related pages" blocks, region/province link lists, project ↔ region links, calculator links and the PVC "same size in other gsm" links must keep the **same destinations and the same (or richer) anchor text**.
- Footer and header links are on every one of the 173 pages. Dropping one removes a link from 173 pages.
- Don't replace text links with icon-only links. An icon link needs an accessible name, and the anchor text must say what the destination is ("Western Cape dam liners", not "Learn more →").
- Carousels, tabs and accordions must render every link in the initial HTML (no lazy-loaded link lists).

## 8. Indexable text and images

- Body copy, prices, specs, FAQs and project facts are **substantive copy** and frozen (`CLAUDE.md`). Shortening or truncating them, hiding them behind "Read more" on mobile, or moving them into images or canvas is a content change → SEO chat.
- Mobile and desktop must render the same text (Google indexes mobile-first). The snapshot's "text visible on mobile" check enforces this.
- `public/images/` is untouchable: frame images with CSS `object-position` only. Keep every `alt`. Decorative images get `alt=""`.
- All `<img>`/`next/image` elements keep explicit `width`/`height` or `fill` with a sized parent. The hero/LCP image keeps `priority` (eager, `fetchpriority=high`) and is never lazy-loaded, hidden or swapped for a CSS background.

## 9. Core Web Vitals budget (hard limits)

Lab baseline 11 Dec 2026 (`perf-lab.mjs`, 3 runs, median; GTM and Meta Pixel blocked in the lab, so field values run higher):

| Route | Mobile LCP | Mobile CLS | Mobile TBT | Desktop LCP |
|---|---|---|---|---|
| `/` | 2.21 s | 0.002\* | 89 ms | 0.89 s |
| `/dam-liners/` | 2.03 s | 0.034 | 126 ms | 1.64 s |
| `/steel-water-storage-tanks/` | 2.08 s | 0.027 | 128 ms | 1.61 s |
| `/pvc-tank-liners/` | 2.06 s | 0.014 | 119 ms | 0.45 s |
| PVC SKU page | 2.04 s | 0.003 | 116 ms | 0.46 s |
| Blog post | 2.03 s | 0.003 | 113 ms | 0.48 s |

\* Re-measured after PR #90 (hero entrance fade removed, 11 Dec 2026). The 0.002 is the Archivo font swap nudging the hero H1, which the old fade had hidden. It is accepted as the baseline; the SEO chat will remove it with a metric-matched fallback font. Other rows are from the original 11 Dec run.

**Budgets for any design or animation change:**

- **LCP < 2.5 s** mobile (lab and field p75), and no route may get more than **+150 ms** slower than the table above.
- **CLS = 0 added.** A change may not raise any route's CLS above its baseline. The target for new components is 0. Field p75 must stay < 0.1.
- **INP < 200 ms** field; lab TBT no more than **+50 ms** over baseline per route.
- **JS:** no more than **+10 KB gzipped** per route over baseline (`jsKb` in perf-lab). No new animation library loaded on every page without SEO sign-off; load it per route and lazily, below the fold.
- **Fonts:** no new font families or weights without sign-off. Keep `font-display` and preloads as they are.
- Marketing attribution (GTM, Meta Pixel, UTM capture) is never removed or weakened to improve a score (`CLAUDE.md`).

**Motion rules (Animator):**

1. Animate only `transform` and `opacity`. Never animate `width`, `height`, `top`, `left`, `margin`, `padding` or `font-size`, or anything that moves surrounding layout.
2. **Never fade, slide or scale in the LCP element** (hero image, hero H1, hero intro) from `opacity:0` or off-screen. It must be fully painted on the first frame. Entrance effects start below the fold.
3. Reserve space for anything that appears later (fixed `aspect-ratio`/`min-height`), so reveals never push content.
4. Content must be visible with JavaScript disabled and before hydration. Scroll-reveal may enhance, never gate. No `opacity:0` in server CSS waiting for an IntersectionObserver.
5. Respect `prefers-reduced-motion: reduce` (no motion, content shown).
6. No autoplay video or Lottie above the fold on mobile. Below the fold: lazy, muted, with poster, sized box.
7. Sticky/floating bars must not cover the H1 or primary CTA on load (the mobile sticky bar already waits until past the hero).

## 10. Change process

| Change | Who decides |
|---|---|
| Colours, spacing, type scale, layout grid, component styling, motion within §9 | Designer / Animator. Run §1 and attach the diff. |
| Any URL, redirect, canonical, robots, sitemap, title, description, heading wording/level, JSON-LD, internal link target, indexable copy | SEO chat only; owner approval for facts, prices and lead times |
| New page or template | SEO chat writes the URL, title, description, H1 and schema first; design follows |
| Removing a section that holds headings, FAQs, prices or links | SEO chat first |

The SEO chat publishes the open items in its handover (`docs/seo/`) and refreshes this contract when an approved SEO change goes live.

---

## 11. SEO change log (why each URL, title, H1, canonical or schema change was made)

| Date | PR | Change | Why |
|---|---|---|---|
| 29 Dec 2026 | Search recovery | Brand first on home. Product titles and fit guidance on the 10 000 L steel tank and livestock trough. Installation and local repair titles, descriptions and supporting copy on HDPE and Pretoria. Service schema follows the descriptions. | Owner-approved search intent work. See [release notes](docs/seo/search-recovery-2026-12.md). |
| 11 Dec 2026 | Liner guide (P1-1, P1-3) | FAQPage answers on HDPE-only pages drop the PVC 3 m roll figure and PVC order area; PVC installed per-m² and installed example prices removed ("installation quoted per site") | Correctness: HDPE rolls are about 7 m wide; installation is priced per site (owner) |
| 11 Dec 2026 | PVC 550 / 800 gsm (P1-2) | `/pvc-dam-lining/` Service offer "850 gsm PVC liner installation" becomes "800 gsm"; copy says 800 gsm on request | Align with home and /shop/ (owner) |
| 11 Dec 2026 | Shipping schema (P1-4) | `hasShippingService` removed from the sitewide Organization; the catalogue ShippingService (5–10 + 3–5 business days) now sits only on catalogue product offers; business days Mon–Fri | One lead time per product: PVC tank liners 3–5 days made-to-order, reservoir catalogue 5–10 (owner) |
| 11 Dec 2026 | Homepage repetition cut (P3-11, #108) | `/`: H2 "Experience You Can Trust. Results That Last." and the second H3 "30+ Years Combined Team Experience" removed; H3 "Locally Owned" and "Practical, High-Value Solutions" moved unchanged under H2 "Built on Experience. Backed by Quality."; duplicate quality tiles, CTA chips and the footer "Planning a dam…" band removed on `/` only. No links, metadata or JSON-LD changed | Ranking topics kept on `/`: experience, local ownership, value, warranty, sectors and nationwide service all still sit under "Built on Experience" and the warranty panel (owner, 11 Dec 2026) |
| 11 Dec 2026 | Calculator first (P3-12, #109) | `/calculators/`: H2 "Choose the Right Calculator for Your Project" and its 6 use-case H3s removed (every calculator is still named in the server-rendered selector); the intro H2s (Dam Lining Area, Steel Water Tank Size, Water Requirement, Waterproofing Area) keep their wording but now follow the workspace. H1 still first; anchors such as `#steel-tank-size` unchanged | The tool now shows above the fold on phones (workspace top 2,549 → 1,187 px at 390); the removed grid duplicated the selector (owner, 11 Dec 2026) |
| 12 Dec 2026 | Baseline moved | `baseline-2026-12-11b.json` → `baseline-2026-12-12.json` (main @ 712a7ec). The 386 findings between them are all logged above: Organization `hasShippingService` removed on 145 routes and inline on catalogue offers (P1-4); 850 → 800 gsm and PVC installation "quoted per site" in FAQ/Service JSON-LD and copy (P1-1, P1-2, P1-3); warranty strip wording (P1-5); homepage and calculator heading cuts (P3-11, P3-12). No title, description, canonical, robots or route change | P1–P4 merged and verified live; speed PRs #111, #112, #114 and #116 had 0 findings |
| 12 Dec 2026 | Pretoria enquiry card (owner fact) | `/waterproofing-pretoria/` hero card line "Written quote · free assessment Rooi-Els to Kleinmond" becomes "Written quote · call-out fee confirmed before we visit". Other area pages keep the default line. No heading, metadata, link or JSON-LD change | Owner, 12 Dec 2026: Pretoria and Centurion assessments carry a call-out fee, quoted first |
| 12 Dec 2026 | Shop jump bar (#125) | `/shop/` gains the sticky jump-bar label "Steel tanks" (Fish ponds, Livestock and PVC liners already exist as page text). No heading, metadata or link-target change | Layout-only shop improvement approved by the owner |
| 12 Dec 2026 | Baseline moved again | `baseline-2026-12-12.json` → `baseline-2026-12-12b.json` (main @ a3009e5). The only findings between them are the two logged above (Pretoria enquiry card, #129; shop jump bar, #125). Design PRs #120–#139 and the HyperFrames videos #140–#141 changed no text, heading, link, metadata or schema | Keeps team diffs at 0 so real regressions stand out |
| 14 Dec 2026 | December review | Homepage shop link, separate PVC terms and returns, kit timing and PVC fulfilment copy, FAQs and merchant data. Organisation return description directs PVC buyers to the separate policy. PVC offers link directly to it and omit fixed transit. Sitemap dates use full history including shared product copy. | Owner confirmed policies and timing. No change to URLs, product amounts or indexability. |

## Appendix A: locked URL inventory (173, from `sitemap.xml` on 11 Dec 2026)

### Service, hub, local, utility and shop pages (50)

- `/`
- `/about-us-waterproofing-company/`
- `/agricultural-water-storage/`
- `/blog/`
- `/calculators/`
- `/concrete-reservoir-repair/`
- `/concrete-waterproofing/`
- `/contact/`
- `/dam-liners/`
- `/dam-lining-cost-south-africa/`
- `/dam-repair-services/`
- `/eastern-cape-dam-liners/`
- `/faq/`
- `/farm-dam-liners/`
- `/foundation-waterproofing/`
- `/free-state-dam-liners/`
- `/hdpe-dam-lining/`
- `/johannesburg-dam-liners/`
- `/kwazulu-natal-dam-liners/`
- `/limpopo-dam-liners/`
- `/mining-dam-liners/`
- `/mpumalanga-dam-liners/`
- `/north-west-dam-liners/`
- `/northern-cape-dam-liners/`
- `/overberg-dam-liners/`
- `/pretoria-dam-liners/`
- `/privacy/`
- `/projects/`
- `/pvc-dam-lining/`
- `/pvc-tank-liners/`
- `/quote/`
- `/reservoir-lining/`
- `/returns/`
- `/roof-waterproofing/`
- `/services/`
- `/shop/`
- `/steel-water-storage-tanks/`
- `/terms/`
- `/torch-on-dam-lining/`
- `/torch-on-waterproofing/`
- `/waterproofing-gansbaai/`
- `/waterproofing-grabouw/`
- `/waterproofing-hermanus/`
- `/waterproofing-kleinmond/`
- `/waterproofing-membranes-and-coatings/`
- `/waterproofing-overstrand/`
- `/waterproofing-pretoria/`
- `/waterproofing-pringle-bay/`
- `/waterproofing/`
- `/western-cape-dam-liners/`

### Steel tank products (7)

- `/steel-water-storage-tanks/10000-litre-fish-pond/`
- `/steel-water-storage-tanks/10000-litre-water-tank/`
- `/steel-water-storage-tanks/100000-litre-water-tank/`
- `/steel-water-storage-tanks/15000-litre-fish-pond/`
- `/steel-water-storage-tanks/20000-litre-water-tank/`
- `/steel-water-storage-tanks/50000-litre-water-tank/`
- `/steel-water-storage-tanks/livestock-water-trough/`

### Projects (case studies) (11)

- `/projects/barberton-pecan-farm-hdpe-dam-lining/`
- `/projects/centurion-hdpe-dam-liner/`
- `/projects/grabouw-hdpe-farm-dam/`
- `/projects/hoedspruit-bitumen-dam-lining/`
- `/projects/north-west-game-lodge-hdpe-dam-lining/`
- `/projects/stellenbosch-hdpe-dam-liner/`
- `/projects/tulbagh-steel-water-tank/`
- `/projects/tzaneen-torch-on-bitumen-concrete-dam-18m/`
- `/projects/villiersdorp-hdpe-dam-lining/`
- `/projects/western-cape-steel-reservoir-12m/`
- `/projects/worcester-bitumen-earth-dam-lining/`

### Blog posts (27)

- `/blog/aluzinc-vs-galvanised-steel-water-tanks/`
- `/blog/aluzinc-water-storage-tanks/`
- `/blog/borehole-irrigation-storage-sizing/`
- `/blog/borehole-shortage-water-storage/`
- `/blog/dam-lining-materials-environmental-impact/`
- `/blog/dam-lining-sandy-clay-soils/`
- `/blog/drought-proof-farm-dam-el-nino/`
- `/blog/el-nino-farm-water-storage-infrastructure/`
- `/blog/el-nino-south-africa-farm-water-security/`
- `/blog/farm-dam-drought-water-levels/`
- `/blog/farm-dam-leak-repair/`
- `/blog/farm-dam-load-shedding-contamination/`
- `/blog/farm-dam-water-quality-livestock/`
- `/blog/farm-dam-water-saving-tips/`
- `/blog/galvanised-steel-water-tanks-south-africa/`
- `/blog/hdpe-dam-liner-benefits/`
- `/blog/hdpe-vs-lldpe-dam-liner/`
- `/blog/integrating-borehole-water-farm-dams/`
- `/blog/livestock-water-el-nino-steel-tanks-troughs/`
- `/blog/prevent-farm-dam-liner-failure/`
- `/blog/rainfall-dam-design-capacity/`
- `/blog/reservoir-vegetation-management/`
- `/blog/steel-reservoir-cost-benefit/`
- `/blog/steel-reservoir-leak-repair/`
- `/blog/steel-reservoir-maintenance/`
- `/blog/steel-water-tank-base-ring-beam-vs-slab/`
- `/blog/steel-water-tank-base-sizes/`

### Blog pagination (2)

- `/blog/page/2/`
- `/blog/page/3/`

### PVC tank liner SKUs (76)

- `/pvc-tank-liners/dmt-pvc-550-03m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-03m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-03m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-04m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-04m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-04m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-05m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-05m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-05m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-06m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-06m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-06m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-07m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-07m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-07m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-08m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-08m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-08m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-09m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-09m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-09m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-10m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-10m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-10m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-11m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-11m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-11m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-12m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-12m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-12m-4r/`
- `/pvc-tank-liners/dmt-pvc-550-13m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-13m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-14m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-14m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-15m-2r/`
- `/pvc-tank-liners/dmt-pvc-550-15m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-16m-3r/`
- `/pvc-tank-liners/dmt-pvc-550-17m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-03m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-03m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-03m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-04m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-04m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-04m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-05m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-05m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-05m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-06m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-06m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-06m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-07m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-07m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-07m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-08m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-08m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-08m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-09m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-09m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-09m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-10m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-10m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-10m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-11m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-11m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-11m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-12m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-12m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-12m-4r/`
- `/pvc-tank-liners/dmt-pvc-800-13m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-13m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-14m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-14m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-15m-2r/`
- `/pvc-tank-liners/dmt-pvc-800-15m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-16m-3r/`
- `/pvc-tank-liners/dmt-pvc-800-17m-3r/`
