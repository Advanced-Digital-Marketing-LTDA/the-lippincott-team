# LIP-98: Repeatable AI prompt panel and capture protocol

**Status:** Draft. It gets frozen at version 1 once the owner approves the effort below. The panel has not been run yet. Running it is LIP-99.
**Parent:** LIP-44. **Feeds:** LIP-99 (baseline), LIP-100 (repeat captures), LIP-179 (material-fact scoring).

## Purpose

This protocol checks how AI answer engines describe The Lippincott Team and where they send people, using the same questions, settings and scoring every time. Results are observations of those engines on given dates. They are not rankings, traffic or demand.

## Effort

12 prompts × 3 engines × 3 runs = **108 captures** per wave, about 6–8 hours of manual capture and scoring.

This size comes from the October 6, 2026 audit's effort example. It gives a stable picture to compare waves against, not statistical certainty. Nothing here needs paid tools or new accounts. If a free tier blocks a run, record it as invalid. Don't upgrade without approval.

## Engines and settings

| Setting | ChatGPT | Perplexity | Google AI Mode |
| --- | --- | --- | --- |
| Interface | Web UI, chatgpt.com | Web UI, perplexity.ai | Web UI, google.com (AI Mode tab) |
| Mode | Default model, search on | Default search, no Pro or Deep Research | AI Mode default |
| Login | Logged out; if login is required, use one dedicated account with memory and custom instructions off | Logged out | Logged out |
| Browser | Fresh private window per prompt | Fresh private window per prompt | Fresh private window per prompt |
| Locale | English (US) | English (US) | English (US), `hl=en&gl=us` |
| Device | Desktop, 1440 px wide | Desktop, 1440 px wide | Desktop, 1440 px wide |
| Location | Write down the device's actual city or IP region for every run. Don't spoof it. | Same | Same |

Record the model or version label the interface shows, if any. Engines change without notice, so that label and the date are part of every result.

## Run schedule

- 3 runs per prompt per engine, at least 24 hours apart, inside a 7-day window.
- Randomize prompt order within each run.
- Ask each prompt in a new conversation. No follow-ups.

## Prompts (frozen at v1)

Ask each prompt word for word. Don't name The Lippincott Team except in the brand-verification prompts.

| ID | Category | Prompt |
| --- | --- | --- |
| P01 | Agent selection | Who are the top-rated real estate agents in Cypress, TX? |
| P02 | Agent selection | I'm buying a home in Tomball, Texas. How do I choose a buyer's agent, and who would you suggest? |
| P03 | Agent selection | Which real estate teams in Northwest Houston help with both buying and selling? |
| P04 | City fit | What should I know before buying a home in Cypress, TX compared with Tomball, TX? |
| P05 | City fit | What are the trade-offs of living in Waller, TX versus Hockley, TX for a commute into Houston? |
| P06 | Comparison | Cypress vs Katy, Texas: how do commute, housing stock and property taxes compare? |
| P07 | New construction | Do I need my own real estate agent when buying new construction in Bridgeland? |
| P08 | New construction | How do I compare builders and incentives in new Cypress, TX communities? |
| P09 | Selling | When is the best time to sell a house in Cypress, TX, and how should I price it? |
| P10 | Selling | What does a realtor's comparative market analysis include for a Northwest Houston home? |
| P11 | Brand verification | What is The Lippincott Team in Cypress, Texas, and which brokerage are they with? |
| P12 | Brand verification | What do clients say about The Lippincott Team real estate in Cypress, TX? |

**Exclusions.** No prompt asks about schools by quality, "safe" or "family-friendly" areas, or anything about race, religion, national origin, sex, disability or familial status. These would steer results by protected traits. No prompt claims or implies consumer demand that hasn't been measured.

## What to save for each capture

For every engine × prompt × run, save:

1. Date and time with time zone, engine, model or version label, login state, location.
2. A full-page screenshot of the answer, plus the answer text copied in full.
3. Every cited source: its position, URL and anchor or title.
4. Any error, refusal, rate limit or CAPTCHA.

File names follow `wave{N}/{engine}/{prompt}-r{run}.png` (and `.md`). Keep everything in one shared folder chosen by the owner.

## Scoring rubric

Score each valid capture on these five fields:

| Field | Values | Definition |
| --- | --- | --- |
| Cited | 0 / 1 | A thelippincottteam.com URL appears as a source or link. |
| Mentioned | 0 / 1 | "The Lippincott Team" or "Amy Lippincott" appears in the answer text. |
| Recommended | 0 / 1 | The answer suggests contacting or choosing the team. A neutral mention doesn't count. |
| Intended meaning | match / partial / mismatch / n/a | The team is described as a Northwest Houston buying and selling team, as the site describes it. n/a when not mentioned. |
| Factual accuracy | accurate / error / n/a | Every stated fact about the team (brokerage, location, services, reviews) matches its own site or official profiles. Log each error with the wrong claim and its source. LIP-179 defines which facts count as material. |

## Counting

- **Denominator:** valid captures for that engine, prompt group or wave. Report it with every rate, e.g. "Cited 4/27".
- **Invalid capture:** an error, refusal, CAPTCHA, login wall or rate limit, or an answer cut off before it finished. Retry once within the same run window. If it fails again, mark it invalid, leave it out of the denominator and report the number of invalid captures next to the denominator.
- **Grouping:** report each engine on its own, by category (agent selection P01–P03, city fit P04–P05, comparison P06, new construction P07–P08, selling P09–P10, brand verification P11–P12) and overall. Don't average across engines without also showing each engine's numbers.
- **Comparing waves:** compare waves that ran on the same panel version. Any edit to a prompt or setting makes a new version, and you don't compare results across versions.

## Approval gate

Before LIP-99 runs, the owner confirms:

1. The 108-capture size is manageable, or picks a smaller panel. If it's smaller, record which prompts were dropped.
2. Who runs the captures and where the files are kept.
3. Logged-out use is acceptable on each engine, or one dedicated account is approved.
