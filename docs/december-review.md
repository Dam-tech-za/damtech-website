# Damtech website fixes, 14 December 2026

Reviewed against production revision 716740b. Numbers follow the agreed implementation priority. Original review numbers appear in parentheses.

## Buying and operations

1. **PVC terms (1).** The required checkout links open the PVC sections of /terms/ and /returns/ in a new tab. PayFast confirmation and order checks precede manufacture. Buyers may cancel for a full refund until manufacture starts. Allow 3–5 business days for manufacture. Quote delivery separately. For collection, send a ready notice and ask for order confirmation. Request prompt damage reports with optional photos. Statutory rights remain intact. Invoice-only kits have 5–10 business days for manufacture after cleared payment and checks, then 3–5 business days from dispatch for delivery. The shopping feed and offer markup no longer promise fixed PVC transit. No pricing or payment processing change.
2. **Procurement (3).** Missing delivery totals block quantity edits. The status calculation requires a complete progress result and verifies the version and returned row on update. A receipt or reversal can commit before status reconciliation. If warned, refresh, verify the recorded delivery against the order and correct the status if necessary. Never enter a second receipt to retry a status change.
3. **Dashboard (2).** New enquiries use an exact count. Stage, quote, asset and period queries now read all pages ordered by ID, checking totals and repeated IDs. Failed or inconsistent reads suppress the figures. Tests cover 2,001, 3,001 and 5,001 records, truncated pages and failed reads. Pagination preserves current database permissions. It does not provide a transactional snapshot across concurrent edits.
4. **Phone prices (4).** The home hero links to the existing shop alongside Quote and Services. Keep prices in the shop. Compare shop visits with completed enquiries before drawing conclusions about conversions.
5. **Homepage loading (5).** The browser defers rendering the distant verse banner and loading its handwriting font, with reserved space. Hero priority, both primary font preloads and marketing integrations remain in place. Lab timings vary with machine load. Check field data after release.
6. **Build dependencies (14).** Updated cross-spawn and the typescript-eslint dependency tree in the lockfile. No framework change.
7. **Offline tests (8).** The keepalive test injects a fake sender, checks the same idempotency key on retries and one recovery notification. The unit runner rejects outbound Node socket attempts, including those caught by application code.

## Accessibility, search and pricing

8. **Keyboard focus (6).** The floating mobile actions become inert when hidden above the scroll threshold or near the footer.
9. **Sitemap (7).** The generator includes homepage components, shared kit timing, PVC policy, and the 48 online size URLs. Use a full clone and run `node --experimental-strip-types scripts/generate-sitemap-lastmod.mjs` after changing content. Review the diff. CI checks for drift with `--check`. Never substitute the deployment date.
10. **Reservoir pricing (12).** The data-free column manifest in `supabase/pricing-columns.json` records the two public tables checked against Damtech Admin on 14 December. Refresh from information_schema.columns after schema changes. The calculator test checks explicit selections. Server diagnostics identify which read failed without logging prices or customer values. No migration or production data write was needed.
11. **Contrast (10).** Reveal animations move content without fading body text.
12. **Reduced motion (9).** Both installation clips react to system preference changes during playback. Automatic playback respects manual pauses.

## Reproducing the checks

Use Node 22.18+ or 24 with a full Git checkout. Install dependencies with npm ci, then run the following.

```sh
npx next typegen
npm run typecheck
npm run lint
npm test
npm audit
npm run test:layout
npm run build
npx next start -p 3102
```

In a second terminal run the following with Playwright Chromium installed. For system Chromium set PW_CHROMIUM and CHROMIUM_PATH to its executable before testing.

```sh
node scripts/check-december-review.mjs 3102
BLOCK_THIRD_PARTY=1 node scripts/perf-lab.mjs http://127.0.0.1:3102 3 /
```

The browser checks stop before submission. They do not charge a card, create an order, send mail or edit production records. The pricing manifest verifies names and types only. The procurement and dashboard tests use synthetic data.

## Release measurements and remaining performance work

The owner approved release with the mobile blocking-time gap logged for follow-up. The table compares three-run medians on the same cloud computer using the repository lab profile. The final run was isolated. Earlier runs varied with load.

| Mobile homepage | 716740b | Release candidate | Project budget |
| --- | ---: | ---: | ---: |
| Largest contentful paint | 1.820 s | 2.020 s | 2.360 s against the approved reference |
| Total blocking time | 285 ms | 206 ms | 139 ms |
| Cumulative layout shift | 0.002 | 0.002 | 0.002 |
| Initial transfer | 540 KB | 488 KB | |
| Scripts | 193 KB | 193 KB | |

The banner saved 52 KB upfront. Main content appeared 200 ms later in this comparison, still within the reference allowance. The lab recorded 67 ms more blocking than the target. Do not claim a faster customer experience from these samples. Repeat the isolated test on the reference machine, profile long tasks before changing scripts, and compare mobile p75 LCP, INP and CLS in Vercel Speed Insights after enough traffic accumulates. Investigate LCP at or above 2.5 s, INP at or above 200 ms or CLS at or above 0.1. Lab blocking time and field INP measure different things.

Chromium checks at 390 × 844 and 1440 × 900 passed for both checkout options, policy links and both motion clips. The mobile quote button ended at 779 px and the price link at 835 px. The two existing layout fixtures passed. npm audit reported zero affected packages including development tools.
