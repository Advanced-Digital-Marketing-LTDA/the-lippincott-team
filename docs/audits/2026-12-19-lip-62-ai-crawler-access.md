# LIP-62: AI search crawler access vs training controls

**Checked:** 2026-12-19, live site `https://thelippincottteam.com/` and repo commit `9d56259`.
**Scope:** Read only. I changed no robots.txt, Cloudflare or site setting. A crawler reaching the site says nothing about citations or rankings.

## Summary

| Crawler | Role | What robots.txt says | What the site returned (spoofed UA) | Real access from provider IPs |
| --- | --- | --- | --- | --- |
| OAI-SearchBot | Search (ChatGPT search) | Allowed (named, grouped with `*`) | 200 | Unknown |
| PerplexityBot | Search (Perplexity) | Allowed (via `*`) | 200 | Unknown |
| ChatGPT-User | User-triggered fetch | Allowed (via `*`); OpenAI says robots.txt may not apply | 200 | Unknown |
| Perplexity-User | User-triggered fetch | Allowed (via `*`); Perplexity says it generally ignores robots.txt | 200 | Unknown |
| OAI-AdsBot | Ad landing-page checks | Allowed (named, grouped with `*`) | 200 | Unknown |
| GPTBot | Training | Allowed (via `*`) | 200 | Unknown |
| ClaudeBot | Training | Allowed (via `*`) | 200 | Unknown |
| Google-Extended | Training control (token, not a fetcher) | Allowed (via `*`) | n/a | n/a |

No rule blocks a search or training crawler. Every bot shares one rule group, so the site has no separate policy for search and training.

## What the rules say

Live `/robots.txt` matches the repo source `src/pages/robots.txt.ts`:

```
User-agent: OAI-AdsBot
User-agent: OAI-SearchBot
User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/
Disallow: /tina-island/

Sitemap: https://thelippincottteam.com/sitemap-index.xml
```

- The homepage sends no `X-Robots-Tag` header and has no `robots` or `googlebot` meta tag.
- The `src/` code has no `nosnippet`, `max-snippet` or `data-nosnippet` controls.
- `/llms.txt` returns 200.

## What the site returned

I requested the homepage from this environment and changed the user agent on each request:

| User agent | HTTP | Bytes | Cloudflare cache |
| --- | --- | --- | --- |
| Chrome (browser) | 200 | 226,241 | DYNAMIC |
| OAI-SearchBot/1.3 | 200 | 226,241 | DYNAMIC |
| ChatGPT-User/1.0 | 200 | 226,241 | DYNAMIC |
| OAI-AdsBot/1.0 | 200 | 226,241 | DYNAMIC |
| GPTBot/1.3 | 200 | 226,241 | DYNAMIC |
| PerplexityBot/1.0 | 200 | 226,239 | DYNAMIC |
| Perplexity-User/1.0 | 200 | 226,241 | DYNAMIC |
| ClaudeBot/1.0 | 200 | 226,241 | DYNAMIC |
| Googlebot/2.1 | 200 | 226,241 | DYNAMIC |

The site is served through Cloudflare (`server: cloudflare`). These requests came from a non-provider IP with a spoofed user agent. Cloudflare identifies verified bots by IP and signature, so a 200 here doesn't show that a real crawler gets through.

## Published provider identities

These IP lists were retrieved on 2026-12-19. Use them to match log entries to real crawlers:

| Crawler | IP list | `creationTime` | Prefixes |
| --- | --- | --- | --- |
| OAI-SearchBot | https://openai.com/searchbot.json | 2026-01-02 | 39 |
| GPTBot | https://openai.com/gptbot.json | 2026-09-22 | 18 |
| ChatGPT-User | https://openai.com/chatgpt-user.json | 2026-12-11 | 364 |
| OAI-AdsBot | https://openai.com/adsbot.json | 2026-05-12 | 2 |
| PerplexityBot | https://www.perplexity.ai/perplexitybot.json | 2026-11-18 | 21 |
| Perplexity-User | https://www.perplexity.ai/perplexity-user.json | 2026-10-28 | 10 |

What the providers say each crawler does:

- **OpenAI** ([bots documentation](https://developers.openai.com/api/docs/bots)): OAI-SearchBot "is for search", and sites opted out of it "will not be shown in ChatGPT search answers." GPTBot crawls content "that may be used in training." For ChatGPT-User, "robots.txt rules may not apply." OpenAI says "Each setting is independent."
- **Perplexity** ([bots guide](https://docs.perplexity.ai/guides/bots)): PerplexityBot surfaces and links sites in Perplexity search and "is not used to crawl content for AI foundation models." Perplexity-User "generally ignores robots.txt rules."
- **Anthropic** ([crawler help article](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), dated November 4, 2026): if a site restricts ClaudeBot, that "signals that the site's future materials should be excluded from our AI model training datasets." Anthropic publishes its bot IPs at https://claude.com/crawling/bots.json.
- **Google** ([Search generative AI control](https://support.google.com/webmasters/answer/16908024)): to limit training, use Google-Extended. Inclusion in Search AI features is a separate Search Console control (see LIP-83).

## Unknowns

1. **Cloudflare edge rules.** [AI Crawl Control](https://developers.cloudflare.com/ai-crawl-control/) (page updated 2026-08-14) can allow or block individual AI crawlers. Bot Fight Mode, firewall rules and managed robots.txt can also block or challenge verified bots without changing the origin robots.txt. None of these can be seen without dashboard access to the thelippincottteam.com zone.
2. **Logs from real crawlers.** No Cloudflare analytics or origin logs were available. The check that would answer this: in Cloudflare, go to AI Crawl Control (or Security > Bots), set the window to the last 30 days, and look at allowed, blocked and challenged requests for OAI-SearchBot, PerplexityBot, ChatGPT-User and Perplexity-User. Match source IPs to the lists above.
3. **Separate policy for search and training.** The owner hasn't decided whether training crawlers (GPTBot, ClaudeBot, Google-Extended) get different rules from search crawlers. Any change is a separate owner decision.

## Status

- **Done:** recorded what the rules say and what the site returned, split into search, user-triggered and training.
- **Still open:** confirming real crawler access at the Cloudflare edge needs read access to the Cloudflare dashboard for the zone.
