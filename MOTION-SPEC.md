# MOTION-SPEC.md: motion plan for dam-tech.co.za (11 Dec 2026)

**Status: PR A (CSS only) implemented on `claude/cool-albattani-yjykv6` (PR Dam-tech-za/damtech-website#90). PR B (calculators + quote) not started. M24 waits for SEO Strategist sign-off.**

### Implementation log
| Item | State | Notes |
|---|---|---|
| M0 hero fix | Done | `dt-hero-settle`, `dt-rise` removed; static `scale(1.04)` kept. Exposes a 0.0019 font-swap shift on the H1 accent line that the old fade had hidden (logged for SEO Strategist) |
| Tokens | Done | `--dt-ease-in-out`, `--dt-dur-1..3`, `--dt-rise` in `app/brand.css` |
| M2 press | Done | `:active` `translateY(0) scale(0.98)`; existing hover kept |
| M3, M4, M8, M9 | Kept as is | Existing behaviour already matches the spec; no churn |
| M5 reveal | Done | Classes `dt-split-header`, `dt-proof__item`, `dt-process__step`, `dt-tile`, `dt-project`, `site-faq-item`, plus opt-in `[data-reveal]` |
| M6 numerals | Changed | The numerals are HTML text with `-webkit-text-stroke`, so a stroke draw isn't possible without replacing the text with SVG. Shipped instead: the numeral reveals slightly ahead of its step |
| M7 FAQ | Done | Icon rotates 180° as it swaps +/−; answer settles in (no height animation) |
| M10 focus | Dropped | Animating `outline-offset` is neither `transform` nor `opacity` |
| M14, M17 | Moved to PR B | Need class toggles in client components |
| M21 PVC diagram | Done | `pathLength={1}` on steel, rib and dimension paths; entry-range only, so it's fully drawn whenever it's on screen |
| M13 result reveal | Changed | Values settle in (`opacity 0.6→1`, `translateY(4px)→0`, 40 ms stagger) after each successful calculation, replayed via a run counter. No count-up: the results panel is `aria-live`/atomic (a tween would announce intermediate numbers) and the values are preformatted strings. No top-rule draw (the static blue border already marks the card). Calculation code untouched |
| M14 validation | Changed | On a failed calculate only: focus moves to the first invalid field and each invalid field shakes once (`translateX 0,-4,4,-2,0`, 300 ms) via the Web Animations API, so inputs are never remounted. No error-text fade (text stays fully visible). Reduced motion: focus move only, no shake |
| M18 quote disclosure | Done | `details.dt-quote-more` on `/quote/`: icon transition as M7 and the body settles in with `dt-faq-open` (`opacity 0.6→1`, `translateY(-4px)→0`). No height animation; fields stay in the HTML. Reduced motion: static |
| M17 progress | Done | Quote Preparation wizard (`PublicRfqWizard`, the "Quote Preparation" tool on `/calculators/`; the spec said `/rq/`, which is the quick-quote form): a 3 px decorative fill (`aria-hidden`) under the stage pills, `transform: scaleX((stage+1)/7)` from the left with a 400 ms transition; a stage number pops `scale(0.8→1)` when it becomes done. Steps, fields and submit untouched. Reduced motion: static bar, no pop |
| M19 submit | Done | `/quote/` `SimpleQuoteForm`: the dots of the existing "Submitting..." label pulse (`opacity`, 1 s loop, real text characters so the accessible name is unchanged); after success, an `aria-hidden` check draws (`stroke-dashoffset`, 300 ms) while the success page loads. Set immediately before the existing `router.push`, so the redirect is never delayed. Labels, disabled-while-pending and the success page unchanged. Reduced motion: static |
| M22 live dimensions | Not applicable as specced | The size picker does not drive the diagram (the `/pvc-tank-liners/` diagram shows generic labels; SKU pages pass fixed values). Linking them is a shop-UI and copy change, parked |
| M23 causes diagrams | Changed | The FLIP overlay is not applicable as specced: the diagrams (1672×941) are already shown full width, so an overlay fitted to a portrait phone adds nothing, and the existing link to the raw image in a new tab gives native pinch-zoom. Shipped instead: a CSS press cue on `.causes-diagram__zoom` (`:active` → `scale(0.98)`, 150 ms `--dt-ease`), no JS, link behaviour unchanged. Reduced motion: no cue |
| M16 wizard step | Changed | Quote Preparation wizard: on a stage change the new panel slides in from the direction of travel (`translateX(±16px)→0`, `opacity 0.6→1`, 280 ms, Web Animations API). Focus management unchanged (per Project Lead). No exit animation (it would delay the unmount) and no min-height juggling. Nothing on first render or draft restore. Reduced motion: instant switch |
| Reduced-motion gaps | Done | `.calc-selector-card`, `.calc-field-info__popup` added (found by the sweep) |

Author: Animator chat. Binds to `CLAUDE.md`, `SEO-CONTRACT.md` (§9 motion rules, stricter rule wins), Waterline brand (`docs/branding/damtech-brand-guidelines.md`) and the Designer's `DESIGN.md` (branch `claude/sleepy-bell-bn2hk1`, not yet merged).

Aim: motion that feels engineered (precise, short, physical), never decorative, and costs nothing on a rural 4G phone. Most of the site gets **zero added JavaScript**. Every effect below is CSS or SVG, except where a row says **Motion**.

---

## 1. Ground rules (apply to every row)

| Rule | How it's enforced |
|---|---|
| Animate `transform` and `opacity` only (SVG: `stroke-dashoffset` on small inline paths, which is paint-only and causes no layout) | Code review + `perf-lab` CLS = baseline |
| Nothing animates in the hero: image, H1, intro and CTAs are fully painted on the first frame | §2 item M0 |
| Content is visible without JS, before hydration and in browsers without support. Effects **enhance a visible default**; no server CSS sets `opacity:0` waiting for JS | Reveals use CSS scroll-driven animation inside `@supports`; JS-armed effects use the `VerseBanner` pattern (state attribute added only after mount) |
| `prefers-reduced-motion: reduce` means no movement. Instant state changes; colour fades ≤150 ms are allowed | One shared `@media (prefers-reduced-motion: reduce)` block per brand file + `MotionConfig reducedMotion="user"` where Motion is used |
| Space is reserved: nothing that appears later changes layout | Fixed `aspect-ratio`/`min-height`; result panels keep their size, only values change |
| Never delay input: no animation blocks a click, and no interaction waits for an animation to end | Durations ≤ 400 ms on interactive feedback; animations are interruptible |
| Admin, `/api/`, PayFast checkout, pricing math, `public/images/`, headings/metadata/schema: untouched | Diff review + SEO snapshot |

### Tokens (added to `app/brand.css`)

| Token | Value | Use |
|---|---|---|
| `--dt-ease` (exists) | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Default out-ease: entrances, hovers |
| `--dt-ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Things that move and settle in place (tabs, steps, diagram draw) |
| `--dt-dur-1` | 150 ms | Colour, focus, press |
| `--dt-dur-2` | 240 ms | Hover lift, arrow nudge, tab underline, accordion |
| `--dt-dur-3` | 400 ms | Step and result transitions |
| `--dt-dur-4` | 700 ms | Scroll reveal (driven by scroll position, not time, where supported) |
| `--dt-rise` | `16px` | Reveal travel distance (small on purpose: engineered, not floaty) |

## 2. Library decision

**Motion** (`motion`, v15) is the only library allowed, but the full `motion/react` (`motion.div` + `AnimatePresence`) is about 30+ KB gzipped. That breaks the contract's **+10 KB per route** budget. So:

- **Default: no Motion.** Sitewide polish is CSS only (0 KB).
- **Where Motion is needed** (steps that enter and leave, number tweening), use `motion/react-mini` (`useAnimate`, WAAPI-based, about 2.5 KB gz) plus `LazyMotion` + `m` + `domAnimation` only if an exit animation truly needs `AnimatePresence`. I'll check the real cost in `perf-lab` `jsKb` and keep it ≤ +10 KB.
- Load it **only on the routes that use it** (`/calculators/`, `/quote/`, `/pvc-tank-liners/` + SKU pages), inside the client components that are already there. Never in the layout.

If you'd prefer zero new dependencies, items M6–M8 can be done with WAAPI directly (`element.animate`) at the same visual result; say so and I'll drop Motion entirely.

---

## 3. Interaction inventory

Trigger key: **load** (first paint), **scroll** (CSS view timeline), **hover/focus** (pointer: fine; focus-visible always), **press** (`:active`), **state** (React state change).

### Sitewide

| # | Interaction | Where | What moves | Duration / easing | Trigger | Reduced motion | Tech |
|---|---|---|---|---|---|---|---|
| **M0** | **Remove hero entrance (contract fix)** | `/` hero (`.dt-hero__image`, `.dt-hero__headline`, `.dt-hero__details`) | Nothing. Drop `dt-hero-settle` and `dt-rise`; keep the static `scale(1.04)` crop | — | — | Same | CSS. **Coordinate with Designer:** `DESIGN.md` §0 lists the same fix. I propose the Animator does it, in one place |
| M1 | Inner-page heroes | `Hero` photo/blue/ink/cream variants | Nothing (already static). Rule recorded so it stays static | — | — | — | — |
| M2 | Button press + hover | `dt-btn` all variants, header CTA | Hover: `translateY(-2px)`; press: `translateY(0) scale(0.98)`; icon arrow `translateX(4px)` | hover `--dt-dur-2` `--dt-ease`; press `--dt-dur-1` | hover (fine pointer only), focus-visible, press | Colour change only | CSS (tidy existing rules) |
| M3 | Arrow links | `dt-arrow-link`, index links, footer "→" links | Arrow `translateX(4px)`; underline rule `scaleX(0→1)` from left (pseudo-element, no width animation) | `--dt-dur-2` `--dt-ease` | hover/focus-visible | Underline shown static on hover; no move | CSS |
| M4 | Photo tiles | `dt-tile`, `dt-project`, project cards | Image `scale(1→1.04)` inside `overflow:hidden` frame (exists; durations unified) | 600 ms `--dt-ease` | hover (fine pointer only) | None | CSS |
| M5 | **Scroll reveal** of section content below the fold | Section headers (`dt-split-header`), proof rows (`dt-proof`), process steps (`dt-process__step`), service tiles, project grid, FAQ list, related links, footer band. **Never** the hero or anything above the fold | `opacity 0.001→1` would gate text, so: `translateY(var(--dt-rise))→0` plus `opacity 0.6→1`. Text is always legible. Siblings stagger by `--i × 60 ms`, max 4 steps | Scroll-linked: `animation-timeline: view(); animation-range: entry 10% entry 60%`, `--dt-ease` | scroll | `animation: none` (static, fully visible) | **CSS only**, inside `@supports (animation-timeline: view())`. Browsers without support (older Safari, Firefox) show content static. **Zero JS, no IntersectionObserver.** An element already in view at load is past its range, so it renders in its end state |
| M6 | Process band numerals | `dt-process__number` (stroked numerals on ink) | SVG/text stroke draws in: `stroke-dashoffset 1→0` on the outline numeral, fill stays | 900 ms `--dt-ease-in-out`, stagger 120 ms | scroll (view timeline, same as M5) | Drawn static | CSS. The numerals are `aria-hidden`, so no text is gated |
| M7 | FAQ rows | `details.site-faq-item` (48 pages) | `+` icon rotates 45° to `×`; answer text: `translateY(-4px)→0`, `opacity 0.6→1` on open | `--dt-dur-2` `--dt-ease` | state (`[open]`) | Icon swaps instantly; no motion | CSS. No height animation (no `::details-content` / `interpolate-size` sizing tricks, which animate layout). Answers stay in the HTML; FAQ schema parity unchanged |
| M8 | Header | `.site-header` hide-on-scroll (exists), dropdown panel | Keep existing `translateY` slide; dropdown `opacity 0→1` + `translateY(4px)→0` (exists, unify to tokens) | `--dt-dur-2` | scroll / hover / focus | Off (done in PR #90) | CSS |
| M9 | Mobile sticky bar + scroll-to-top | `MobileStickyCta`, `ScrollToTop` | Existing slide-up, unified to `--dt-dur-2` | `--dt-dur-2` `--dt-ease` | scroll position | Instant (done in PR #90) | CSS |
| M10 | Focus ring | All interactive public elements | Outline offset `2px→3px` | `--dt-dur-1` | focus-visible | Static ring | CSS |

### Calculators (`/calculators/`, `CalculatorHub`)

| # | Interaction | What moves | Duration / easing | Trigger | Reduced motion | Tech |
|---|---|---|---|---|---|---|
| M11 | Calculator selector | Active indicator (blue underline under the active tab, per `DESIGN.md` §2 A1, or the active card border today) slides between items: one shared element, `transform: translateX() scaleX()` | 300 ms `--dt-ease-in-out` | state (select) | Jumps instantly | CSS custom properties set from JS on select (a few lines, no library) |
| M12 | Workspace swap | When the selected calculator changes, the form panel content does `opacity 0.6→1` + `translateY(8px)→0`. The panel box keeps its size (`min-height` reserved), so no CLS | `--dt-dur-3` `--dt-ease` | state | Instant swap | **Motion mini** (`useAnimate`) or WAAPI |
| M13 | **Result reveal** | On "Calculate Estimate": each result value counts up from the previous value (or from 0) to the new one with `tabular-nums` (no width shift); the result card's top rule draws left→right `scaleX(0→1)`. The final number is in the DOM immediately for screen readers (`aria-live` keeps announcing the final value only) | Count-up 600 ms `--dt-ease`; rule 400 ms | state (calculate) | Final values shown instantly | **Motion mini** `animate()` on a number (or a 20-line rAF tween). **Display only: pricing math untouched**; the tween reads the computed result, never feeds anything back |
| M14 | Validation error | Invalid field: one horizontal shake `translateX(0,-4,4,-2,0)`; error text `opacity 0→1` | 300 ms | state (failed submit) | Red outline + text only | CSS keyframes, class toggled |
| M15 | "Request a Quote" from the result | Standard M2 press; no page transition | — | — | — | CSS |

### Quote (`/quote/` `SimpleQuoteForm`, `/rq/` `PublicRfqWizard` noindex)

| # | Interaction | What moves | Duration / easing | Trigger | Reduced motion | Tech |
|---|---|---|---|---|---|---|
| M16 | Wizard step change (`/rq/`) | Outgoing step `opacity→0` + `translateX(-16px)`; incoming `translateX(16px)→0` (reverse direction for Back). The container keeps its height for the swap (`min-height` set from the outgoing step), then settles with no animated height. Focus moves to the new step's heading after the transition (keyboard and screen readers) | 280 ms `--dt-ease-in-out` | state (Next/Back/progress click) | Instant swap, focus still moves | **Motion mini** or WAAPI |
| M17 | Progress bar | Fill is `transform: scaleX(step/total)` from the left; completed step dots pop `scale(0.8→1)` | 400 ms `--dt-ease-in-out` | state | Instant | CSS |
| M18 | "More details (optional)" disclosure (per `DESIGN.md` C1) | Same as M7 FAQ | `--dt-dur-2` | state | Instant | CSS |
| M19 | Submit button | Label crossfades to "Sending…" with a 3-dot loader (`opacity` pulse); on success, a check mark draws (`stroke-dashoffset`) before the existing redirect. **The redirect is never delayed** (animation runs while the request is in flight) | Dots 1 s loop; check 300 ms | state (submit) | Static "Sending…" text | CSS + inline SVG |
| M20 | Upload progress (if `DESIGN.md` C3 is approved) | Per-file bar `scaleX(progress)` | Linear, follows progress | state | Same (it's information, not decoration) | CSS |

### Diagrams (SVG polish)

| # | Interaction | Where | What moves | Duration / easing | Trigger | Reduced motion | Tech |
|---|---|---|---|---|---|---|---|
| M21 | **PVC liner diagram draw-in** | `PvcLinerDiagram` (`/pvc-tank-liners/` + 76 SKU pages) | Tank outline and ribs draw (`stroke-dashoffset` via `pathLength="1"`), then the liner fold-over band and floor fade `0.3→1`, then dimension arrows draw. Labels (`<text>`) and `<figcaption>` are **never** hidden | 1.2 s total, 3 phases, `--dt-ease-in-out` | scroll (view timeline, once) | Static drawing | CSS only (`@supports` + view timeline). 0 KB |
| M22 | Liner diagram, live dimensions (SKU and picker) | `PvcLinerPicker` → diagram | When the shopper changes diameter/height, the dimension labels update and the matching dimension arrow pulses (`opacity 0.5→1` once). **No geometry rescale** (keeps it a schematic, avoids implying scale) | 300 ms | state | Labels update only | CSS class toggle |
| M23 | Causes diagrams | `CausesDiagramSection` (residential pages): images with tap-to-enlarge | Enlarge: image `scale` from its tile rect to the overlay (FLIP with `transform` only); backdrop `opacity 0→0.85` | 320 ms `--dt-ease` | press | Instant open | CSS + a small FLIP helper (no library). Images untouched (`public/images/` rule) |
| M24 | **Dam/reservoir liner cross-section (new SVG)**: *optional, needs your OK and SEO chat sign-off* | Candidate: `/dam-liners/` or `/hdpe-dam-lining/`, below the fold | A drawn cross-section of an earth dam: subgrade → geotextile → HDPE liner → anchor trench. Layers draw in bottom-up on scroll; hovering or tapping a layer highlights it with its existing on-page term | 1.4 s staged | scroll + hover/tap | Static labelled drawing | Inline SVG + CSS. **This adds a figure and label text to an indexable page**, so per `SEO-CONTRACT.md` §8/§10 it goes to the SEO chat first, and the layer facts (e.g. anchor trench depth) need your confirmation. Not built unless both approve |

### Explicitly not doing

- No hero motion of any kind (M0), no parallax, no scroll-jacking, no smooth-scroll library, no cursor followers, no page-transition animations between routes.
- No autoplay video or Lottie. `VideoPlayer` stays click-to-play.
- No animated counters on marketing claims ("30+ years" etc.): animating an unverified number draws attention to it (`DESIGN.md` §1).
- `VerseBanner` write-in: kept exactly as it is (already compliant).
- Admin: no changes (calm and utilitarian, per `CLAUDE.md`).

---

## 4. Performance proof plan

Per `SEO-CONTRACT.md` §1, before each commit:

```
npx tsc --noEmit && npm run lint && npm test && npm run build
npx next start -p 3100
node scripts/seo-snapshot.mjs http://127.0.0.1:3100 docs/seo/snapshots/after.json
node scripts/seo-snapshot.mjs --diff docs/seo/snapshots/baseline-2026-12-11.json docs/seo/snapshots/after.json docs/seo/snapshots/diff-latest.md
node scripts/perf-lab.mjs http://127.0.0.1:3100 3 / /dam-liners/ /steel-water-storage-tanks/ /pvc-tank-liners/ /pvc-tank-liners/dmt-pvc-550-05m-2r/ /blog/farm-dam-leak-repair/ /calculators/ /quote/
```

Pass criteria: SEO diff zero findings. Every route within §9: mobile LCP < 2.5 s and ≤ +150 ms, CLS ≤ baseline, TBT ≤ +50 ms, `jsKb` ≤ +10 KB. I'll also run a reduced-motion sweep (no `transform` transitions or animations left) on the same routes, and a no-JS render check that all text is visible.

Note for the record: this container's Playwright needs `executablePath: "/opt/pw-browsers/chromium"`, so I'll run the scripts through a scratch copy with that one line changed and never commit it.

## 5. Delivery order

1. **PR A (CSS only, 0 KB):** M0 hero fix, tokens, M2–M10, M14, M17, M21. Lowest risk, sitewide feel.
2. **PR B (calculators + quote):** M11–M13, M16, M18–M20, M22–M23, with Motion mini only if it measurably beats plain WAAPI.
3. **M24** only after SEO chat sign-off and your confirmation of the layer facts.

## 6. Decisions I need from you

1. Approve the inventory (all, or by number, e.g. "M0–M23 yes, M24 to SEO chat").
2. **Motion mini on `/calculators/` and `/quote/` only**, or **no new dependency** (WAAPI)?
3. **M5 scroll reveal** keeps text at least 60% opaque the whole time, so it never hides copy. OK, or transform-only (no opacity change at all)?
4. **M0**: Animator or Designer does the hero fix (`DESIGN.md` §0 overlaps)?
