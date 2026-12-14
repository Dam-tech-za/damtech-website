# Waterline homepage and purchase flow

The seven selected changes use existing brand tokens, project images, Archivo and Inter. No dependencies, configuration changes, database migrations or new routes are required.

## What changed

1. The homepage groups the quotation and shop links above the waterline. Services sit at the next section boundary. Mobile visitors can choose a regional number from the phone icon. The mobile action bar yields to the liner picker.
2. Desktop and mobile menus share the existing navigation destinations. The desktop link opens the hub and the adjacent button toggles the grouped panel. Keyboard users can enter a panel with Tab and dismiss it with Escape.
3. Shorter photo frames, editorial proof rows, condensed maintenance and process sections and a smaller directory reduce scrolling. Heading order and all seven proof statements remain intact. Do not hide the descriptions or rearrange the headings without an SEO review.
4. The PVC selector uses the existing catalogue to compare VAT-inclusive prices in cents. The difference appears only when both variants can be bought online. The existing result still controls checkout, quote links and availability. The mobile summary repeats the selected price visually without a second live announcement.
5. Stellenbosch leads the project gallery. Two supporting projects and four compact photographic entries retain the original anchors, alt text and case study order. Barberton remains the hero.
6. Inline examples distinguish PVC fabric weight from HDPE thickness. Operating bases appear beside coverage. The supplier conditions and warranty wording are unchanged.
7. Hover, focus and price feedback use native controls and CSS. Reduced motion suppresses the new animations. No client animation dependency is required.

## Implementation and verification

1. Check out the PR and use Node 22. Run `npm ci` with the committed lockfile.
2. Run `node --experimental-strip-types scripts/generate-sitemap-lastmod.mjs --check`, `npx next typegen`, `npx tsc --noEmit`, `npm run lint` and `npm test`.
3. Run `npm run build` and `npx next start -p 3100`. Compare against a separate production build of the PR base using the snapshot and lab commands in SEO-CONTRACT.md. Keep the registered SEO baseline intact.
4. Check the header at 320, 390, 768, 1024 and 1440 px. Test both dropdowns, rapid hover changes, Tab, Escape, touch, both regional phone links, mobile services and reduced motion. Inspect all project captions and focus outlines.
5. Check the picker on /, /shop/ and /pvc-tank-liners/. Select three rows and 5 m. Compare both grades and colours against the current catalogue. Try the largest three-row option, then switch to two rows. Check size constraints, quote-only handling, URL state on the PVC page and the purchase destination without submitting a payment.
6. Review GitHub checks and the Vercel preview. Verify the public URL set, titles, headings, visible copy, canonical URLs, robots, schema, image descriptions and internal links. Record any performance exceptions before merging. After deployment repeat the smoke checks on production and monitor Search Console and field Web Vitals.
7. To roll back, revert the PR commit and redeploy the previous build. No data rollback is needed.

## Search guidance

- [Google mobile-first indexing](https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing)
- [Crawlable links](https://developers.google.com/search/docs/crawling-indexing/links-crawlable)
- [Core Web Vitals](https://developers.google.com/search/docs/appearance/core-web-vitals)

## Verification against main at 392b54e

- All 145 sitemap destinations returned HTTP 200 on the candidate build. The sitemap was byte-identical. Compared the previous production build plus live HTML for three dynamic routes with the candidate. The repository's diff found zero regressions using the snapshot extractors on server HTML with styles applied in Chromium at 390 and 1366 px. The check used local captured pages with scripts disabled. The approved historical SEO baseline was not modified.
- A separate comparison included internal anchor text, image alt text and inline text. The only removed main-content tokens were the decorative proof numerals 01–07. New inline text includes material examples, the operating bases, the catalogue-derived grade difference, and a mobile summary of dimensions and VAT price. Navigation has new group labels. No pricing or checkout code changed.
- The quote heading moved from 15,368 to 11,956 px down the page at 390 px wide, and from 10,463 to 7,984 px at 1440 px wide. These observations describe layout only. No conversion uplift is assumed.
- The independent source review identified menu switching, mobile tap interception and older browser fallback issues. After corrections the reviewer found no remaining material source issues. The final menu centring and narrow header adjustments were also checked in Chromium with the revised stylesheet. At 320 px the menu button ends 10 px inside the screen.
- Verified 550 and 800 gsm options, blue and black, online and quote-only sizes, height-dependent diameter limits, checkout URLs and the shareable PVC selection URL. No orders were placed.
