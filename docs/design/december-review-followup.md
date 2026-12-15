# Damtech website review follow-up

This draft responds to the [14 December review](https://damtech-website-review-dam-tech-co-za-ptuv.pages.grok.bot/). The comparison uses main at 05f057d. Production is unchanged.

## Changes in priority order

1. **Supplier details.** The shared legal address is 926, 33rd Avenue, Villieria, Pretoria 0186, Gauteng, South Africa. It is for notices only. Betty’s Bay remains a service base. The address stays out of service-area structured data.
2. **Privacy.** Optional tracking starts off. Visitors can accept, decline or set separate analytics and advertising preferences, then change them in the footer. Withdrawal clears known first-party tracking data and reloads the page. Quote and contact forms link to the privacy policy. The cookie notice yields to the homepage actions on short screens.
3. **Service visibility.** The homepage introduces all three services and gives waterproofing a direct link over the photograph. The services overview still links to the full range. The original H1, quote and price actions remain. Both regional footer links point to existing Damtech Google profiles. No review scores were added.
4. **Accessibility.** Improved contrast for the footer wordmark, service introduction and step notes. Corrected required radio group semantics and associated form hints and errors.
5. **Search and social previews.** All 24 dam-liner H2s now appear within main in the initial HTML. The Pretoria office phone uses the regional number on Contact and Waterproofing Pretoria. Four province and project pages use 1200 × 630 JPEG share images. Page photography stays WebP.

## Verification and limits

- The production build passed. TypeScript passed. ESLint reported 34 warnings and no errors. All 819 automated tests passed. One independent reviewer checked all workstreams and verified fixes to the initial findings.
- All 145 sitemap URLs returned HTTP 200 locally. The rendered HTML comparison preserved titles, meta descriptions, canonical URLs, robots directives and link destinations in main. Expected differences include the homepage introduction, privacy and address copy, form links, dam-liner content now within main and two regional phone entries. The existing title-length warnings remain. No search ranking improvement is assumed.
- There are 11 published projects and 48 indexable PVC sizes. The other 28 sizes are quote-only and remain outside the sitemap by design.
- Targeted axe checks on home, waterproofing, roof waterproofing, quote, contact, dam liners, steel reservoirs and shop found no violations of the tested contrast, naming, label and ARIA rules at 390 and 1440 px. Checked the 320 px footer and hero separately. No form, order or payment was submitted.
- Browser tests intercepted vendor requests. They covered no prior choice, analytics only, marketing only, acceptance, withdrawal, blocked storage and cart preservation. A synthetic private quote-info URL returned HTTP 500 locally because Supabase was unconfigured. Verify the private flow in a configured environment with a test record before release.

## Still needed

- Confirm the CIPC certificate details, VAT status and any applicable number, approved PAIA manual and Information Officer contact before publication. Obtain legal review of the policies. The registered address alone does not establish compliance.
- Verify the published GTM tags respect the selected categories, and check measurement on a configured preview before rollout. Expect a change in measured visits once opt-in applies.
- Confirm ownership and regional mapping of both Google listings. Request honest feedback from customers with permission to publish. Do not create ratings or testimonials from the links.
- Obtain permission, location, roof type, diagnosed problem, treatment, dated photos and verified outcome for a waterproofing case study. The [roof guide](roof-guide-draft.md) is an editorial draft awaiting technical sign-off.
