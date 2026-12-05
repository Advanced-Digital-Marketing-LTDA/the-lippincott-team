# LIP-86: Person, business and breadcrumb relationships

**Checked:** 2026-12-05 on a local build (commit `bea5ea6`). Not a live check.
**Script:** `docs/audits/scripts/lip-85-86-verify-jsonld.py people`.

## Profiles (16, all `-2` and `hope-renae` URLs preserved)

Checked: each profile builds at its current URL, the canonical matches the URL, the H1 name matches the JSON-LD `Person.name`, and each has `ProfilePage` + `Person` + `Organization`. Person names are distinct across the profiles.

| Slug | Result |
| --- | --- |
| aimee-wiesner-2, amy-lippincott-2, ashley-walters-2, brenner-barnett-2, brooke-andrade-2, hope-renae, j-r-satchel-2, janet-nicholson-2, jennipher-stringer-2, jenny-sather-2, katie-tuley-2, natalie-buenrostro-2, robert-fincher-2, ryan-zimmerman-2, shannon-collier-2, stacy-hooper-2 | Name/URL/canonical consistent. **Roster and credentials: unverified** (no approved ledger in the repo). |

## Relationship findings (for decision, not changed)

1. No `Person` has an `@id`. Amy Lippincott appears as an unlinked `Person` on the homepage (`employee`), on her profile, and as every article's `author`. They match by name and URL only.
2. Profile `worksFor` is a bare `Organization` named "The Lippincott Team at eXp Realty". The homepage business node is `RealEstateAgent` with `@id` `/#team`, so the profile organization is not that node.
3. No page emits `BreadcrumbList`. Profiles show a visible breadcrumb; the Cypress city page and the other city/district pages checked show none. So there is no markup to compare with the visible hierarchy.
4. `/about/` and the homepage carry only `FAQPage` (and the homepage business node); neither lists the people.

## Not verified

The "approved roster ledger" and credential/role comparison (the 16 identities against an approved source), and everything InLinks generates on the live site. Changing relationships needs the LIP-72 ownership decision.
