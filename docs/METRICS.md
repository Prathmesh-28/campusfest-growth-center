# Metric definitions & data-quality rules

All metrics are **snapshots at the end of a selected IST day** (`as-of`). A record counts only if its timestamp is at or before `as-of 23:59:59.999 +05:30`. Implementation: [`src/lib/analytics/engine.ts`](../src/lib/analytics/engine.ts).

## Import rules ([`src/lib/data/parse.ts`](../src/lib/data/parse.ts))

| Rule | Effect on the supplied data |
|---|---|
| Exact repeated stable IDs are import retries → keep first | −2 daily rows, −4 status versions, −20 check-ins |
| Excel datetimes are IST wall clock → converted to true instants | e.g. R0001 registered 2025-03-02 10:00 IST |
| Names are display labels; IDs are identity | Joins use `person_id`, `registration_id`, `campaign_id` |
| The same parser runs in the ETL script and on in-app uploads | Changed data is processed identically |

## People & funnel

| Metric | Definition |
|---|---|
| Identified people | Distinct `person_type = external` people with `first_seen_at ≤ as-of` (3,625 final, including 125 walk-ins / event-access identities) |
| Engaged | Distinct external people with a page visit, brochure download, registration start, question or email click in the campaign context |
| Registered people | Distinct external people with a registration created ≤ as-of (2,800). Internal registrations (40) are excluded |
| Status | Latest registration-history version effective ≤ as-of (confirmed / cancelled / waitlisted / interested). A person holding several registrations counts once, preferring a confirmed one |
| Verified visitors | Distinct external people with a check-in where `result = admitted` and `verification = verified`, ≤ as-of (2,050). Denied (50), pending/unverified (30), and internal/staff/test admissions (40) are excluded. 725 people admitted more than once count once |
| Walk-ins | Verified visitors without a registration (125), shown as *Unattributed* with cost unknown (not zero) |

## Money & efficiency

| Metric | Definition |
|---|---|
| Spend | Σ `marketing_spend_inr` for activity dates ≤ as-of (net; vendor credits are negative) = ₹2,74,000 |
| Cost per registration | Campaign spend ÷ registered people attributed to that campaign |
| Cost per verified visitor | Campaign spend ÷ verified visitors whose registration came from that campaign (post-event only) |
| Expected visitors (pre-event) | Confirmed now × assumed show-up rate (default 70%, editable). After the event start: actual visitors |
| Effective cost per visitor | Spend ÷ expected visitors. Used by the decision engine both before and after the event |
| Blended cost per visitor | Total spend ÷ attributed (registered) visitors = ₹142.3 (walk-ins excluded from the denominator because their cost is unknown) |
| Show-up rate | Verified visitors ÷ registered people (per campaign). Show-up of confirmed = visitors ÷ confirmed |
| Registration rate | Registered ÷ identified. The decision engine uses the **matured cohort** (people identified ≥ 14 days before as-of, n ≥ 20) to remove recency lag |
| Opt-out rate | Distinct people who opted out ÷ identified |

## Attribution

The **recorded acquisition source**: `registrations.campaign_id` for registrants, and `people.first_campaign_id` for unregistered people. In this dataset, the registration campaign always equals the first campaign (verified: 0 mismatches), so first-touch and acquisition-source attribution give identical results. Attribution is a source relationship, **not** incremental lift.

## Anonymous vs identified

Impressions, clicks, reach, landing sessions and form-start events are anonymous platform counts. They are shown in the funnel as a separate band, and **no conversion rate is computed across the anonymous → identified boundary**. Reach is never summed as "unique people".

## Projection (before the event)

```
registrations_at_event = registered_now + run_rate(last 14 days) × days_to_event
visitors = registrations_at_event × confirmed_share_now × show_rate_assumption × (1 + walk_in_share)
range = show_rate ± 10 pp
```

`show_rate_assumption` and `walk_in_share` are explicit assumptions (the Data & Edits page). The 2025 *actual* show-up (77% of confirmed) is deliberately **not** used when replaying 2025, because that would be leakage.
