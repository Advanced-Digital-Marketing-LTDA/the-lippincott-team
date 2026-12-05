# LIP-85: Article markup vs visible authors and dates

**Checked:** 2026-12-05 on a local build (`pnpm build:local`, repo commit `bea5ea6`). Not a live check: thelippincottteam.com is not reachable from this environment, so the released site and InLinks output are unverified.
**Script:** `docs/audits/scripts/lip-85-86-verify-jsonld.py blog`, run against `dist/client/blog/*/index.html`.

## Result

The repo already emits one controlled `BlogPosting` per article (`src/lib/blog-schema.ts`, rendered by `src/components/islands/BlogBody.astro`). No code change was needed.

- 25 article pages built, all 23 audited URLs among them. Each has exactly one JSON-LD block, which parses, and exactly one `BlogPosting`.
- For all 25: `headline` equals the visible H1; `author.name` equals the visible byline (Amy Lippincott on every post); `mainEntityOfPage` equals the canonical; the author `url` resolves to a built profile (`/about/amy-lippincott-2/`); the visible date equals the JSON date (`dateModified` when the page says "Updated", `datePublished` when it says "Published"); no `dateModified` precedes `datePublished`.
- Two newer posts have `dateModified` equal to `datePublished` (`how-agents-use-local-market-data-to-advise-homebuyers-on-price`, `pricing-your-houston-home-right-now-october-2026-update`), which reflects their source dates.
- Client-side navigation to the pricing article keeps one `BlogPosting` (see LIP-73 evidence).

## Not verified / open

- The author `Person` has no `@id`, so it is not linked to the `Person` on the homepage or the profile `ProfilePage`. See LIP-86.
- "Author links resolve to the intended approved Person" needs the approved roster and ownership contract (LIP-72, decided by Andrew). Only the repo-side link target was checked.
- Live output, including any InLinks-generated article objects, was not checked.
