# LIP-73: navigation swaps, history and generated content

**Run:** 2026-12-05, local static build of commit `bea5ea6` served on 127.0.0.1, Chromium 1280x900 (Playwright 1.62). Not a live check.
**Script:** `docs/audits/scripts/lip-73-navigation.cjs`.

## Covered (repo output only)

Routes: home, about, pricing article, Cypress city page, reviews, contact.

- Direct load of all six: one H1, distinct title and canonical per route, JSON-LD parses, one `inlinks.js` tag, no duplicate script sources.
- Client navigation: home to about, about to home, home to contact, home to region page, region to Cypress, blog index to the pricing article. Each reflected its own title, canonical, H1 and JSON-LD.
- Repeated swaps (about/home three times, then reviews, home, contact) and three back and two forward steps: every state matched that route's own title, canonical, H1 and JSON-LD; script count stayed constant.
- Home to reviews does a full reload by design (`src/layouts/Base.astro:89` sets `data-astro-reload` on /reviews/ links).
- No page errors or console errors other than blocked external requests.

## Not covered

- InLinks-generated FAQ, entity and link output: the script is blocked from this environment, so stale generated FAQ/entity/link content after swaps is untested. Those fixes (LIP-70, LIP-71) are also open.
- Live site, review widget behaviour, contact submission (not authorized), reCAPTCHA (key unset locally).
- Team profiles and the other templates beyond the six above.

No new defects found in repo output.
