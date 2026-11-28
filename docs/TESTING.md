# Testing

## 1. Metric correctness: `npm run verify` (33 checks)

An independent pandas recomputation from the raw workbook (deduplicated IDs, latest status, external + admitted + verified) is used as the oracle. The checks cover:

- Totals: identified 3,625 · registered 2,800 · confirmed 2,500 · cancelled 183 · visitors 2,050 · walk-ins 125 · spend ₹2,74,000 · budget ₹3,00,000 · goal 2,200.
- Seven campaigns × (registered, visitors, spend).
- **Leakage:** visitors on 2025-04-11 (before the event) = 0.
- **Target versioning:** launch plan (1,800) on 14 March and revised plan (2,200) on 15 March.

## 2. Copilot behaviour: `npm run test:copilot` (19 checks)

| Category | Checks |
|---|---|
| Understand | Post-event overview (2,050 vs 2,200, "short by 150"); mid-campaign overview uses the launch plan and a projection |
| Diagnose | Funnel bottleneck; ranking by lowest show-up; period comparison 1 Mar → 1 Apr |
| Compare / follow-ups | Paid Social vs Referrals; "Tell me about paid social" → "and creators?" → "why?" |
| Recommend / what-if | Decision engine verdicts; ₹20k reallocation with assumptions |
| Act | Task proposal recorded as *pending*; campaign pause proposal |
| Honesty | Age/demographics → "can't answer"; revenue → "can't answer" |
| Calculation | 93000/340 = 273.5 |
| **Changed data** | Adding ₹50k Paid Social spend changes both the campaign answer (₹1,43,000) and the budget answer (₹3,24,000) |

## 3. Build & UI

- `npm run build` and `eslint` pass with no errors.
- Every page was rendered from the production build in headless Chrome and screenshots were reviewed, including the WebGL 3D scene.
- The strategy PDF was printed through Chrome. It was checked to be **exactly 3 pages** with no overflow.

## How a reviewer can test changed data

1. Data & Edits → edit any spend cell (e.g. a Paid Social day) → Dashboard / Decisions / copilot update immediately.
2. Data & Edits → **Upload changed workbook** (same sheet names as the original; the original can be downloaded there) → the whole app re-computes from the new file. **Restore original** reverts.
3. Data & Edits → add a target version or change the show-up assumption → projections and attainment update.
4. Move the snapshot date: the target version, phase (projection vs actual) and all metrics follow.
