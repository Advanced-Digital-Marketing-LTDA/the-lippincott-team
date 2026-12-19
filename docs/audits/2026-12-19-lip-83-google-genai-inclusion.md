# LIP-83: Google Search generative AI inclusion

**Checked:** 2026-12-19, live site `https://thelippincottteam.com/` and repo commit `9d56259`.
**Scope:** Read only. I didn't open or change the Search Console control.

## Result

The setting in effect is **not yet confirmed**. Google shows it inside Search Console, and this check had no Search Console access. This record doesn't treat Google's documented default as the answer.

## What Google documents

Source: [Search generative AI control](https://support.google.com/webmasters/answer/16908024), read 2026-12-19.

- Google rolled the control out to all websites worldwide as of August 31, 2026.
- It governs AI Overviews, AI Mode and generative AI features in Google Discover.
- It's under **Settings > Search generative AI** in Search Console.
- It has three choices: **Include** (the default for a property with no parent), **Exclude**, and **Inherit control from parent** (the default for a property with a parent).
- A property inherits from its closest parent that has stopped inheriting. If no parent has, it follows the top-level domain property.
- It does not affect AI training. Google-Extended handles that.
- Google says excluded content drops out within 1–2 days of the change, and some content may take longer.

## What the site itself shows

These signals are separate from the Search Console control:

- robots.txt allows Googlebot and Google-Extended. No rule names either one (see LIP-62).
- The homepage sends no `X-Robots-Tag` header and has no `robots` or `googlebot` meta tag.
- The `src/` code has no `nosnippet`, `max-snippet` or `data-nosnippet` controls.

Nothing on the site limits Search AI features or training.

## Check for the Search Console owner

1. In Search Console, list every property that covers the site: the `thelippincottteam.com` domain property, plus any URL-prefix properties such as `https://thelippincottteam.com/` or `https://www.thelippincottteam.com/`.
2. For each property, open **Settings > Search generative AI** and note the selected choice. If it says "Inherit control from parent", note which parent it follows.
3. Screenshot each page, showing the property name and the selected choice.
4. Record the results here. If the page isn't available for a property, write down the exact message Search Console shows.

Don't change the setting. Any change is a separate decision for the owner.

## Status

- **Done:** recorded what Google documents and what the site itself shows.
- **Still open:** reading the setting in effect needs verified owner access to Search Console.
