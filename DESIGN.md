# DESIGN.md: homepage, calculators and quote proposal (11 Dec 2026)

**Status (11 Dec 2026): tiers A and C implemented** on this branch, under the owner's 11 Dec delegation (the specialist chats decide within their own roles; the owner is asked only for business facts and merges). §0 (hero motion) is handed to the Web Animator, since motion is their role. Tier B is with the SEO Strategist and nothing in it has been done. Tracking: local `HANDOFF.md`.
Author: Web Designer chat · Binds to: `CLAUDE.md`, `SEO-CONTRACT.md` (stricter rule wins), Waterline (`docs/branding/damtech-brand-guidelines.md`).

Audit screenshots (1440 px and 390 px, production build of `main` @ 8f4ec9d; the folder is gitignored, so the images are not in git): `docs/design/screenshots/before-2026-12-11/`, covering `/`, `/calculators/`, `/quote/`, `/dam-liners/` and `/projects/barberton-pecan-farm-hdpe-dam-lining/`.

Every item below has a tier:

- **A (design only):** CSS or markup restyling. No change to headings, indexable text, links, metadata or schema. I can do these once you approve this file.
- **B (needs SEO chat sign-off):** removes or reorders headings or indexable text. Per `SEO-CONTRACT.md` §5, §8 and §10, I hand these to the SEO chat and do nothing until it agrees.
- **C (conversion):** behaviour changes in client components on `/calculators/` and `/quote/`. Field names and the URLs they post to stay the same. One small server-side change is flagged where it applies.

---

## 0. Contract breach found during the audit (fix first, A)

The home hero animates the **LCP elements in from `opacity: 0`**, which `SEO-CONTRACT.md` §9 rule 2 forbids:

- `.dt-hero__headline` (the H1): `dt-rise` 0.9 s, 0.25 s delay (`app/brand.css:538`)
- `.dt-hero__details` (intro and CTAs, ≥1024 px): `dt-rise`, 0.4 s delay (`app/brand.css:709`)
- `.dt-hero__image`: scales from 1.12 to 1.04 on load (`app/brand.css:515`). The contract also forbids scaling in the LCP element.

**Fix:** paint all three on the first frame. Drop the `dt-rise` and `dt-hero-settle` animations on the hero, and keep the static `scale(1.04)` crop. Hover lifts and tile zooms elsewhere stay. This should also help mobile LCP.

## 1. Homepage: cut repetition, tighten hierarchy

**What the audit shows.** The page is 13,800 px tall on desktop and 21,600 px on mobile, and it makes the same points repeatedly:

| Message | Times it appears |
|---|---|
| Four "quality" pillars (materials, leak prevention, installation, durability) | 3 sets: the strip under the hero, the four tiles under the warranty photo, the four closing CTA tiles |
| Warranty statement | 3: proof row 05, the warranty panel, the closing CTA chips |
| "30+ Years Combined Team Experience" (H3) | 2: proof list and the Why Choose section. This claim is still **unverified** (`docs/branding/owner-action-items.md` #7) |
| "Farms, mines, game lodges & commercial" | 5+ |
| Quote calls to action at the bottom | 2 back to back: the "Request a FREE Quote" section, then the footer "Planning a dam…" band |

The Maintenance section uses an icon grid with a floating rounded caption card. The PVC shop widget and the closing chips are rounded white cards. All three are off-system. The project grid leaves the Tulbagh tile alone on the last row.

**A (design only):**

1. **Maintenance & Aftercare:** rebuild as a Waterline editorial split. Full-height photo on one side; on the other, the four H4 items as hairline-ruled rows with no icon tiles. Remove the floating caption card styling but keep its text.
2. **Project grid:** let the 7th tile span the full row as a 21:9 strip, so nothing sits alone.
3. **Warranty panel:** visually demote its four feature tiles (smaller, quieter type on ink, no column boxes), so the warranty statement leads.
4. **Closing CTA:** turn the three rounded chips into a plain hairline list. Square off the four tiles to match the proof list.
5. **PVC liner widget:** 4 px radius, hairline border, no shadow, to match the `dt-*` forms.
6. **Rhythm:** cut vertical section padding by about 25% (`--dt-section-y` clamp). Keep the cream / white / ink / blue alternation. Estimated saving: about 1,500 px on mobile.

**B (to the SEO chat, with this list):**

1. Delete the four warranty-panel feature tiles (*Premium Materials / Leak Prevention First / Expert Installation / Built to Last*). They duplicate the hero strip. They contain text only, no headings.
2. Delete the four closing CTA tiles and three chips (*No Obligation… / Supplier-backed material warranty… / Serving farms… / Proudly operating…*). They are the third copy of the same message. Text only.
3. Merge **Why Choose Us** (H2 plus three H3s) into **Built on Experience**. This removes the duplicate "30+ Years" H3 and keeps "Locally Owned" and "Practical, High-Value Solutions" as new proof rows. It changes headings, so it needs SEO sign-off; the "30+" wording also needs your confirmation.
4. On the homepage only, drop the footer "Planning a dam…" band, because the "Request a FREE Quote" section sits directly above it. This removes one H2-styled line and two links from `/` only.

## 2. `/calculators/`

**What the audit shows.** The calculator workspace starts at **y ≈ 2,320 px on desktop and 2,550 px on mobile**, below the hero, a four-paragraph SEO intro and a 10-card selector. The selector and the "Choose the Right Calculator" grid of six cards with "Use calculator" buttons do the same job. The FAQ and use cases are stacks of rounded white cards.

**A:**

1. **Selector:** make the 10 rounded cards a flat, wrapping tab row (name plus "Best for" line, active tab underlined in blue). This saves about 250 px before the workspace.
2. **Workspace:** a square input panel and an ink results panel, keeping the existing labels.
3. **Use-case grid:** typographic rows (need, then the recommended calculator, then an arrow link), not cards with buttons. The links and anchor text stay the same.
4. **FAQ:** the standard Waterline FAQ rows. Every answer stays visible exactly as today.

**B:**

1. Move the four-paragraph SEO intro (with its H2/H3s) below the workspace. This reorders headings.
2. Delete the "Choose the Right Calculator" grid, since the selector does the same job.

## 3. `/quote/`

**What the audit shows (390 px).** The form is good, but:

- **Location, size and timeframe are hidden** behind the "Optional project details" toggle, so most enquiries arrive without them.
- The mobile sticky bar's **"Request Quote" button shows on the quote page itself** and covers the field being typed into.
- Below the form, four follow-ups stack up: the Quote Preparation line, Related Services, a rounded "Need help choosing a service?" card with tiles and chips, and the footer band.
- The side panel is three separate rounded cards.

**A:**

1. Hide the sticky bar on `/quote/` and `/quote/*` (the same pattern already used for `/rq`). Call and WhatsApp stay in the form footer and header. *SEO note:* this removes the sticky bar's self-link from `/quote/` only. I'll show it in the diff.
2. Side panel: one ink panel with hairline sections ("Why request a quote?", "What to include", "Prefer to talk?") instead of three cards.
3. The "Need help choosing…" CTA becomes a flat cream Waterline band. Its tiles and chips get the same treatment as homepage item A4.

**C (conversion, client components only):**

1. **Essential fields up front.** Visible order: Name, Email, Phone, Service, Province, **Town / site location**, **Size** (depends on service: dam type and lining area, tank kL, or waterproofing m² and surface), **Preferred timeframe**, Message. Company, material preference and number of assets stay under a smaller "More details (optional)" disclosure. **No new required fields:** the required set and server validation stay exactly as they are, and the field `name`s don't change, so `submit-simple-quote` needs no change.
2. **Calculator → quote handoff.** `lib/calculator-rfq-prefill.ts` already builds and stores a `QuotePrefill`, but `/quote/` never reads it. The result card's "Request a Quote" stays a real `<Link href="/quote/">` (contract §7); on click it also stores the prefill. On mount, `SimpleQuoteForm` reads and clears it, then fills in Service, the size fields, Location/Province and a message listing the calculator inputs and results. A cream strip above the form says *"From your Dam Lining Area estimate: 20 × 20 × 3 m, slope 1:2, about 612 m²"* with a Clear button. Nothing goes in the URL, so the canonical and analytics page paths stay clean. Calculator pricing math isn't touched. *Limit:* the simple quote action saves `calculator: null`, so the figures reach the admin as message text, not structured data. Storing them structured would be a separate server change, not part of this proposal.
3. **Site photos before the thank-you page.** Add an optional "Site photos or drawings" picker in the form: up to 5 files, JPG/PNG/WebP/PDF, 20 MB each (the existing limits in `app/actions/rfq-upload.ts`). On submit, the RFQ is created exactly as today. The form then uploads each file through the **existing** `createRfqUploadUrlAction` and the Supabase signed URL (the same path the upload page uses), with the button reading "Uploading 2 of 3…". Then it moves on to `/quote/success/`. A failed upload never blocks: the success page still shows the existing upload link. If submission falls back to email (database down), uploads are skipped and a note says so.
   **Needs your explicit OK:** the upload action needs the RFQ id, which `createRfqFromPublic` already returns but `submitSimpleQuote` doesn't pass to the browser. This is a **one-field addition to the action's success result** (`rfqId`). It's not `/api/`, not a schema change and not a migration, but it's server code on the RFQ path, so I'm asking first. Uploads still need the private token, so exposing the id grants no access. I'll also confirm the upload rate limit allows 5 files in a row before shipping.

## 4. Service and project templates (A, small)

- `/dam-liners/` overview photo: drop the rounded corners and shadow so it's a square-edged photo with a hairline caption bar, as on the homepage.
- Project detail: replace the five boxed fact cards (*Location / Province / Service / System / Scope*, with "Scope" alone on its own row) with **one horizontal spec strip** (`<dl>`, hairline dividers, wrapping to 2 columns on mobile). Replace the three icon "Result" cards (one alone on a row) with numbered hairline rows. Same headings, same text.

## 5. Not doing / for you to decide

- **1 Corinthians banner:** kept as is. It's your content, not mine to remove.
- **Credentials:** no new badges. If you want trust markers, only the approved ones: B-BBEE EME Level 4 (cert 9468921708); supplier-backed material warranty of up to 10 years where stated in the quotation; 12-month workmanship warranty. Adding the B-BBEE line anywhere is new indexable text, so it goes through the SEO chat.
- **Residential photography:** still colour blocks (`docs/branding/damtech-photography-requirements.md`).
- **Next.js 16.4.2:** `next build` now stops once with a "known security vulnerability" warning and goes through on a rerun. Upgrading is a dependency change, not design work. It's yours (or a separate session's) to schedule.

## 6. How I'll prove it

After implementation, per `SEO-CONTRACT.md` §1:

```
npx tsc --noEmit && npm run lint && npm test && npm run build
npx next start -p 3100
node scripts/seo-snapshot.mjs http://127.0.0.1:3100 docs/seo/snapshots/after.json
node scripts/seo-snapshot.mjs --diff docs/seo/snapshots/baseline-2026-12-11.json docs/seo/snapshots/after.json docs/seo/snapshots/diff-latest.md
node scripts/perf-lab.mjs http://127.0.0.1:3100 3 / /dam-liners/ /steel-water-storage-tanks/ /pvc-tank-liners/ /pvc-tank-liners/dmt-pvc-550-05m-2r/ /blog/farm-dam-leak-repair/
```

Then I'll re-shoot screenshots at 1440 and 390 px into `docs/design/screenshots/after-<date>/`. Target: zero title, description, canonical, robots, heading, JSON-LD or link differences (apart from the explained `/quote/` sticky self-link), and no route over its §9 budget. Tier B items ship only in a later, separate PR after SEO sign-off.

**Approve by replying with the tiers or items you want, e.g. "0, A, C1–C2 yes; C3 yes incl. rfqId; send B to SEO chat".**
