# Strategy model: Slides 1–3 calculations

Code: [`src/lib/strategy/model.ts`](../src/lib/strategy/model.ts) (scenarios) and [`src/lib/strategy/bets.ts`](../src/lib/strategy/bets.ts) (bets, monitoring). Print every table with `npm run model`. The slides at `/strategy` render directly from this code.

## Inputs: 2025 evidence (computed, verified by `npm run verify`)

| Channel | Spend | Registrations | Visitors | ₹/reg | Show-up | ₹/visitor |
|---|---:|---:|---:|---:|---:|---:|
| Student Referrals | 19,000 | 350 | 275 | 54.3 | 78.6% | 69 |
| College Partnerships | 31,000 | 450 | 385 | 68.9 | 85.6% | 81 |
| Campus Ambassadors | 42,000 | 520 | 390 | 80.8 | 75.0% | 108 |
| Organic Search | 14,000 | 250 | 195 | 56.0 | 78.0% | 72 |
| Community Groups | 16,000 | 200 | 165 | 80.0 | 82.5% | 97 |
| Paid Social | 93,000 | 680 | 340 | 136.8 | 50.0% | 274 |
| Creator Partners | 59,000 | 350 | 175 | 168.6 | 50.0% | 337 |

Other facts used:

| Fact | Value |
|---|---|
| Confirmed share | 2,500 ÷ 2,800 = 89.3% |
| Registration rate (campaign-sourced) | 2,800 ÷ 3,500 = 80% |
| Identified per landing session | 3,500 ÷ 24,645 = 14.2% |
| Day-uniques | Day 1: 1,430; day 2: 1,345 |
| Days attended per visitor | 2,775 ÷ 2,050 = 1.354 |

## 2026 allocation (₹3,00,000, flat budget, an assumption)

| Line | Amount | Change vs 2025 |
|---|---:|---:|
| Referrals | 50k | +163% |
| College Partnerships | 70k | +126% |
| Ambassadors | 55k | +31% |
| Organic | 20k | +43% |
| Community | 25k | +56% |
| Paid Social | 40k | −57% (retargeting only) |
| Creators | 10k | −83% (pay per attendee) |
| Show-up program | 30k | new |

## Channel formula

```
scale          = budget_2026 / spend_2025
cpr_2026       = cpr_2025 × max(1, scale)^e            # diminishing returns when scaling
registrations  = budget_2026 / cpr_2026 × (1 + squad_uplift if referral/college/ambassador)
show_2026      = min(0.92, show_2025 + show_lift)
visitors       = registrations × show_2026
total          = Σ visitors + competitions × 0.85 + walk_ins, capped at capacity
capacity       = 2 days × 2,500/day ÷ 1.354 days per visitor = 3,693 unique
```

| Parameter (assumptions) | Base | Stretch |
|---|---:|---:|
| Scaling elasticity e | 0.35 | 0.20 |
| Show-up lift (WhatsApp reminders, QR, shuttles) | +4 pp | +8 pp |
| Squad uplift on peer channels | +6% | +15% |
| Competition entrants (pre-registered, 85% show-up) | 0 | 300 |
| Walk-ins | 150 | 220 |

## Results

| | 2025 | Base | Stretch |
|---|---:|---:|---:|
| Landing sessions needed | 24,645 | 27,258 | 34,132 |
| Identified people | 3,500 | 3,871 | 4,847 |
| Registrations | 2,800 | 3,097 | 3,878 |
| Confirmed | 2,500 | 2,765 | 3,462 |
| **Verified visitors** | **2,050** | **2,648** | **3,509** |
| Cost per visitor | ₹134 | ₹113 | ₹85 |
| vs 2025 | — | +29% | +71% |
| Capacity used | — | 72% | 95% |

**Why the base case is believable:**

- It needs only +4 pp show-up, while the 2025 confirmed→attended gap was 23 pp.
- Scaled channels pay a diminishing-returns penalty: referrals' cost per registration rises from ₹54 to ₹76.
- No extra budget is assumed.

## Five bets: contribution and ranking (Slide 2)

Incremental visitors are measured vs 2025 with show-up held at 2025 levels. The show-up lift is credited only to the show-up program, so nothing is counted twice.

**Score = incremental base visitors × confidence ÷ budget (₹k).**

| Rank | Bet | Budget | +Base | +Stretch | Confidence | Score |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Squad Pass referral engine | 50,000 | +272 | +411 | 0.75 | 4.08 |
| 2 | Show-up rescue program | 30,000 | +124 | +271 | 0.80 | 3.30 |
| 3 | College MoUs + competitions | 70,000 | +308 | +719 | 0.70 | 3.08 |
| 4 | Interest-club content engine | 45,000 | +106 | +135 | 0.65 | 1.54 |
| 5 | Ambassador league (pay per attendee) | 55,000 | +103 | +166 | 0.60 | 1.12 |

**Bridge:** 2,050 + 913 (bets) − 339 (paid −194, creators −145, at 2025 show-up) + 25 (walk-ins) ≈ **2,648**.

**Deprioritised:**

- Paid prospecting is cut to a ₹40k retargeting budget. It costs ₹274/visitor (1.9× blended) with 50% show-up and 12% opt-out.
- Creators are cut to ₹10k, paid per attendee. They cost ₹337/visitor (2.4×).

**Rejected:**

- OOH billboards: no attribution path.
- A celebrity headliner as an acquisition lever: the fee exceeds the budget, and capacity caps the upside.

## Monitoring (Slide 3) = decision engine thresholds

[`THRESHOLDS`](../src/lib/analytics/decisions.ts) is the single constant used by the slide, the Decisions page and the copilot:

| Verdict | Rule |
|---|---|
| TEST | < 30 registrations |
| STOP | cost per visitor ≥ 2.0× blended **and** show-up < 60% |
| CHANGE | cost ≥ 1.3× blended, or show-up < 60%, or opt-out > 8%, or matured-cohort registration rate < 75% |
| SCALE | cost ≤ 0.85× blended **and** show-up ≥ 75% (in +25% budget steps) |
| HOLD | otherwise |

**Efficiency score** (0–100) = cost points (50 × (1.6 − cost ratio), clipped) + show-up points (30 over the range 40–90%) + registration-rate points (20 over the range 50–95%).

## Mumbai sizing (assumptions, order of magnitude)

| Segment | Size | Priority |
|---|---:|---|
| Partner-college students (~30 colleges within 15 km) | ~90k | P1 |
| Friends of registrants | ~9k | P1 |
| MMR undergrads reachable on social | ~5 lakh | P2 (retarget only) |
| Interest communities | ~40k | P2 |
| Junior college / young professionals | ~3 lakh | P3 (deprioritised) |

City-level facts (University of Mumbai enrolment ≈ 7 lakh; suburban rail ≈ 70 lakh+ riders/day) are commonly cited public figures. They are labelled as assumptions and should be verified before external use.
