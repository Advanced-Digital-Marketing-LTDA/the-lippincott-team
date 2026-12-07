# December 2026 HAR market refresh

Checked December 7, 2026. Base: `e561f6a` (fetched main). Task branch: `content/har-market-statistics-2026-12`. These are review notes, not website copy.

## Replacements

- [HAR Greater Houston housing update](https://www.har.com/content/department/mls?m=11&y=2026), released November 11, reports **October 2026**, not November or December. Its Greater Houston single-family series (distinct from its existing-only and all-property series): $320,000 closed-sale median (down 3.0% year over year), $421,100 average (essentially unchanged), 59 average days on market to sell (unchanged), 5.5 months of inventory (up from 5.1 year over year), 40,253 active listings (up 6.8%), 6,445 pending sales (down 17.6%), and 6,348 closings (down 14.9%). DOM is not an active-listing median. The HAR newsroom/latest archive did not expose a newer completed monthly sales report at the time of this run.
- [HAR mortgage-rate table](https://www.har.com/mortgage/rates-nearby), presented by FRED: national 30-year fixed average 7.21% on December 3 and November 25; 15-year fixed average 6.50% on December 3. Rates are not local quotes. For 360 months at 7.21%, monthly principal and interest amounts round to $1,739 on $256,000 and $2,066 on $304,000.
- Ten content files changed: home, buy, sell, Northwest Houston, Cypress, Katy, Tomball, Waller ISD, and two market articles. Preserve URLs, actual reporting period of separate city data, team proof, layout, and contact integrations.

## Preserved figures

- City and ZIP trend pages (including Cypress, Hockley, Katy, Magnolia, Tomball, Waller, Prairie View and 77433): newer tables can include differing sales, lease, and property filters. The selected property type and aggregation behind DOM were not verified. Leave local medians, counts, listing days, completed-sale days, lease amounts and dates unchanged rather than importing incomparable figures.
- Towne Lake, Fairfield, Cane Island, Coles Crossing and Grand Lakes: direct HAR masterplan requests returned 403, and search snapshots had divergent or stale counts. A crawl date is not the date the listing figures were measured. Preserve the existing snapshots, including the previously identified Fairfield comparison discrepancy. No inferred month-to-month direction.
- Keep other neighborhood comparisons, school/appraisal figures, independently cited historical claims, and all metrics specifically about The Lippincott Team unchanged. Do not infer any new sale-to-list ratio from the HAR tables.

## Scope and validation

Screened all 74 tracked content documents and the tracked shared source for market mentions, source URLs, date labels and numeric repeats. Reviewed the 26 files matching the main market/source patterns alongside the November claim ledger. No content-only test was added; three stale fixture expectations in the existing market-claim suite were refreshed.
