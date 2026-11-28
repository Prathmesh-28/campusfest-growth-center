# CampusFest Growth Center: Attendee Growth Command Center

**RISA Labs · Growth APM assignment · Challenge A (Attendee Growth)** · Prathmesh Walimbe

**Live app:** https://campusfest-growth-center-omega-three.vercel.app · **3-slide PDF:** https://campusfest-growth-center-omega-three.vercel.app/RISA-Growth-Strategy-Prathmesh-Walimbe.pdf

This repo answers both parts of the assignment:

| Part | Deliverable | Where |
|---|---|---|
| Part 1: Growth strategy | Exactly 3 slides (PDF): target, bets, monitoring | [`strategy/RISA-Growth-Strategy-Prathmesh-Walimbe.pdf`](strategy/RISA-Growth-Strategy-Prathmesh-Walimbe.pdf) · live at `/strategy` |
| Part 2: Growth Center | Analytics dashboard, campaign and task management, embedded AI analyst | Next.js app in `src/` (deployed on Vercel) |
| README | Research, assumptions, calculations, data sources, framework, setup, tools, limitations | this file + [`docs/`](docs) |

**Headline numbers:**

- **2025, from the data:** 2,050 verified unique external visitors against a goal of 2,200 (93%), on ₹2,74,000 spent.
- **Mumbai 2026 plan:** 2,648 visitors in the base case and 3,509 in the stretch case (+29% / +71%), on the same ₹3,00,000 budget.

---

## 1. Why Challenge A and why Mumbai

- **Challenge A:** the attendee dataset is person-level, so the whole funnel can be traced: anonymous reach → identified people → registrations → status history → verified admission. Every recommendation can be grounded in outcomes rather than in reported values.
- **Mumbai:**
  - It has the largest student pool among the metros. University of Mumbai colleges enrol roughly 7 lakh students *(public estimate, an assumption to verify)*.
  - Suburban rail lets college groups travel cheaply. The two best channels in the data depend on group travel: college partnerships (86% show-up) and referrals (79%).
  - There is an established fest-going culture.

## 2. Folder structure

```
campusfest-growth-center/
├── data/
│   ├── raw/                     # Original source workbooks (never modified)
│   │   ├── attendee-dataset.xlsx          ← chosen track (Challenge A)
│   │   └── sponsor-dataset-reference.xlsx ← Challenge B, kept for reference only
│   └── processed/campusfest-2025.json     # Clean, deduplicated canonical dataset (generated)
├── docs/                        # Deep-dive documentation
│   ├── METRICS.md               # Metric definitions & data-quality rules
│   ├── STRATEGY_MODEL.md        # Slide 1–3 calculations, assumptions, sources
│   ├── COPILOT.md               # AI analyst architecture, tools, test battery
│   └── TESTING.md               # How correctness was verified
├── strategy/                    # Part 1 deliverable (3-slide PDF)
├── scripts/                     # Build & verification scripts (run with tsx)
│   ├── build-dataset.ts         # ETL: raw xlsx → processed JSON (+ public copy)
│   ├── verify-metrics.ts        # 33 checks vs independent pandas recomputation
│   ├── test-copilot.ts          # 19 copilot checks incl. follow-ups, refusals, changed data
│   └── print-model.ts           # Prints the strategy model tables
├── public/data/                 # Dataset served to the browser + downloadable original
└── src/
    ├── app/                     # Routes (one folder per module)
    │   ├── page.tsx             # Command Center (3D hero, KPIs, diagnosis)
    │   ├── dashboard/           # Measure & diagnose
    │   ├── campaigns/           # Manage campaigns, log activity
    │   ├── decisions/           # Scale/Change/Stop board, reallocation what-if
    │   ├── tasks/               # Kanban task board
    │   ├── copilot/             # Full-page AI analyst + demo workflow
    │   ├── data/                # Upload changed data, edit records, targets, assumptions, change log
    │   ├── strategy/            # The 3 slides, rendered from the model
    │   └── api/copilot/         # Server route: Claude call (holds API key)
    ├── components/              # UI, grouped by module
    │   ├── three/               # React-Three-Fiber 3D funnel scene
    │   ├── dashboard/  copilot/  layout/  ui/
    └── lib/                     # All logic (UI-free, testable)
        ├── data/                # Types, parser (shared by ETL & in-app upload), workbook reader
        ├── analytics/           # Snapshot engine, time series, data quality, decision engine
        ├── copilot/             # Tool schemas, executor, offline analyst, client agent loop
        ├── store/               # Persistent store, overlay (edits), simulated seed data
        └── strategy/            # 2026 scenario model + bets/monitoring (feeds the slides)
```

Design rule: **all numbers live in `src/lib`.** The pages, the slides, the copilot and the test scripts read the same functions, so they cannot disagree.

## 3. Data sources: what is a fact and what is assumed

| Kind | What | Source |
|---|---|---|
| **Sourced data** | Campaigns, daily marketing, people, interactions, registrations, status history, check-ins, targets | `Attendee Dataset.xlsx` (synthetic, supplied by RISA) |
| **Computed facts** | Every KPI, conversion and cost per visitor in the app and on the slides | `src/lib/analytics`, verified by `npm run verify` |
| **Simulated** (labelled in the UI) | Campaign plan budgets/status, starter task board | `src/lib/store/seed.ts` |
| **Assumptions** (labelled) | Pre-event show-up rate (70%), walk-in share (6%), Mumbai segment sizes, venue capacity (2,500/day), scaling penalty, program uplifts, bet confidence | `src/lib/analytics/engine.ts` (`DEFAULT_ASSUMPTIONS`), `src/lib/strategy/model.ts` |

Data-quality rules taken from the dataset's own Read-me are applied by one parser ([`src/lib/data/parse.ts`](src/lib/data/parse.ts)), which serves both the build script and in-app uploads:

- Duplicate import IDs are removed: 2 daily rows, 4 status versions and 20 check-ins.
- Timestamps are treated as IST wall clock.
- Status is the latest version as of the snapshot date.
- Attendance counts only **admitted + verified + external** people, each counted once. Internal, staff and test records are excluded.
- Vendor credits are counted as negative spend.
- Walk-ins are unattributed, and their cost is unknown, not zero.

Full definitions are in [docs/METRICS.md](docs/METRICS.md).

## 4. Key 2025 findings (from the data)

| Campaign | Spend | Registered | Verified visitors | Show-up | ₹ / visitor | Verdict |
|---|---:|---:|---:|---:|---:|---|
| Student Referrals | ₹19,000 | 350 | 275 | 79% | ₹69 | SCALE |
| Organic Search | ₹14,000 | 250 | 195 | 78% | ₹72 | SCALE |
| College Partnerships | ₹31,000 | 450 | 385 | 86% | ₹81 | SCALE |
| Community Groups | ₹16,000 | 200 | 165 | 83% | ₹97 | SCALE |
| Campus Ambassadors | ₹42,000 | 520 | 390 | 75% | ₹108 | SCALE |
| Paid Social | ₹93,000 | 680 | 340 | 50% | ₹274 | CHANGE |
| Creator Partners | ₹59,000 | 350 | 175 | 50% | ₹337 | STOP |
| Walk-ins (unattributed) | — | — | 125 | — | unknown | — |

- **Paid social and creators took 55% of spend but delivered only 27% of attributed visitors.**
- 575 of the 2,500 people who were still confirmed never arrived. The no-show gap is the cheapest growth lever available.

## 5. Strategy model (Part 1)

The full working is in [docs/STRATEGY_MODEL.md](docs/STRATEGY_MODEL.md). Reproduce it with `npm run model`.

- **Funnel:** landing sessions → identified (14.2%) → registered (80%) → confirmed (89.3%) → verified visitors (per-channel show-up). All of these rates come from 2025.
- **Per-channel model:**
  - cost per registration in 2026 = 2025 cost per registration × (2026 budget ÷ 2025 spend)^e, with e = 0.35 for the base case and 0.2 for stretch (diminishing returns).
  - visitors = registrations × (2025 show-up + program lift).
- **Base case: 2,648** = 2,050 (2025) + 913 (five bets) − 339 (paid/creator cuts) + 25 (more walk-ins).
- **Stretch case: 3,509**, which is 95% of the capacity cap. The cap is 3,693 unique visitors: 2,500 per day × 2 days ÷ 1.35 days per visitor.
- **Prioritisation framework:** score = incremental visitors × confidence ÷ budget (₹k), i.e. confidence-weighted visitors per ₹1,000. The ranking:
  1. Squad Pass (4.1)
  2. Show-up rescue (3.3)
  3. College MoUs + competitions (3.1)
  4. Content engine (1.5)
  5. Ambassador league (1.1)
- **Deprioritised:**
  - Paid prospecting (cut to retargeting).
  - Creators (cut to pay-per-attendee).
- **Rejected:** OOH billboards, and a celebrity headliner used as an acquisition lever.
- **Monitoring (Slide 3):** the thresholds are the *same constants* the decision engine uses (`THRESHOLDS` in [`src/lib/analytics/decisions.ts`](src/lib/analytics/decisions.ts)):
  - **Scale:** cost ≤ 0.85× blended and show-up ≥ 75%.
  - **Change:** cost ≥ 1.3×, show-up < 60%, opt-out > 8%, or a matured-cohort registration rate below 75%.
  - **Stop:** cost ≥ 2× together with weak show-up.
  - **Test:** fewer than 30 registrations.

## 6. Product (Part 2): how each requirement is met

| Requirement | Implementation |
|---|---|
| **Measure** | KPI tiles vs the active target version; full funnel (anonymous events kept separate from identified people); campaign scorecard (10 metrics + verdict, sortable, heat-coded); weekly trends with goal lines; budget vs plans; projection to event with stated method |
| **Diagnose** | Auto-diagnosis ("what is driving performance"); biggest-drop detection; spend share vs outcome share; status mix and show-up by campaign; campaign drill-down; period comparison |
| **Decide** | Scale / Hold / Change / Stop / Test engine with evidence and an efficiency score; efficiency 2×2 map; suggested reallocations; reallocation what-if simulator |
| **Execute** | Campaign status, budget and owner edits; create campaigns; log daily activity; kanban tasks (owners, due dates, priority, drag-and-drop, overdue against the snapshot date); one-click "create task" and "apply" from decisions; full change log. **Every edit recomputes all analytics.** |
| **Persistence** | Edits are an overlay on immutable source data, persisted in localStorage. Uploaded workbooks are stored in IndexedDB. Export state, reset all, and restore original are available |
| **Time travel** | Global "snapshot as of" date (slider and presets). No later outcome leaks into an earlier snapshot. Target versions switch on 15 March |
| **Changed-data testing** | Upload a modified `.xlsx` with the same sheets. It is parsed by the same ETL rules and every page and the copilot answer from it. "Restore original" brings back the supplied data |
| **AI analyst** | See §7 |
| **3D / design** | React-Three-Fiber funnel: ring sizes are the live funnel counts and orbs are campaigns (size = visitors, colour = verdict). Tilt cards, motion and glass UI |

## 7. Embedded AI Growth Analyst

Architecture and tool list: [docs/COPILOT.md](docs/COPILOT.md).

- **Grounded in live data.** Claude (`claude-opus-5-5`, adaptive thinking) calls **14 tools**. The tools execute *in the browser* against the same data the dashboard shows, including unsaved edits and the selected snapshot date. Each answer lists the data calls it used.
- **Tools:**
  - overview, campaign metrics, funnel, trend, period comparison
  - decision engine, reallocation simulator
  - data quality, data dictionary (what the data does *not* contain)
  - tasks, change log, exact calculator
  - two write tools, `propose_task` and `propose_campaign_update`
- **Insight → action, with confirmation.** The write tools only create a pending card. The user clicks **Confirm**, and the task lands on the board or the budget/status changes and is logged.
- **Honest about uncertainty:**
  - The system prompt and the data dictionary force the analyst to say when the data can't answer (demographics, revenue, sponsor cash, NPS, …).
  - It labels assumptions such as projected show-up, diminishing returns and attribution ≠ lift.
- **No API key? Still works.** A deterministic offline analyst uses the same tools: intent parsing, follow-up context, refusals, task proposals, what-ifs. It is not a set of canned answers; it is tested on changed data. It is also the fallback if the API errors.

**Enabling Claude:** set `ANTHROPIC_API_KEY` (and optionally `COPILOT_MODEL`) in Vercel → Project → Settings → Environment Variables, then redeploy.

## 8. Setup

```bash
npm install
npm run data:build     # raw xlsx → data/processed + public/data (already committed)
npm run dev            # http://localhost:3000
npm run verify         # 33 metric checks vs independent recomputation
npm run test:copilot   # 19 copilot checks (follow-ups, refusals, calculations, changed data)
npm run model          # print the strategy model tables
npm run build          # production build
```

Optional `.env.local` (see `.env.example`): `ANTHROPIC_API_KEY=...`

## 9. Testing (summary — details in [docs/TESTING.md](docs/TESTING.md))

- `verify-metrics.ts` checks totals, 7 campaigns × 3 metrics, target-version switching and a leakage check, all against a pandas recomputation. **33/33 pass.**
- `test-copilot.ts` covers overview, mid-campaign projection, recommendations, comparison, follow-ups ("and creators?" → "why?"), funnel, what-if, period comparison, out-of-scope refusals, calculator, ranking, task and campaign proposals, and **changed data** (+₹50k spend shows up in answers). **19/19 pass.**
- Manual: every page was checked in a production build with headless Chrome, and the PDF was checked to be exactly 3 pages.

## 10. Tools used

| Tool | Use | Plan |
|---|---|---|
| Next.js 16 (App Router), React 19, TypeScript, Tailwind 4 | App framework | Open source |
| three.js · @react-three/fiber · drei | 3D funnel scene | Open source |
| Recharts · motion · lucide-react · react-markdown | Charts, animation, icons, chat rendering | Open source |
| Zustand · idb-keyval | Persistent state (localStorage / IndexedDB) | Open source |
| SheetJS (xlsx 0.20.3, CDN build) | Parse workbooks (ETL + upload) | Open source |
| Anthropic TypeScript SDK · Claude Opus 5.5 | AI analyst (tool use, adaptive thinking, server-side refusal fallback) | Pay-as-you-go API key (optional) |
| pandas (Python) | Independent recomputation used as test oracle | Open source |
| Claude Code | Pair-programming the codebase, analysis and docs | — |
| Vercel · GitHub | Hosting & version control | Hobby / free |

All code in `src/` and `scripts/` was written for this project. No templates were reused beyond the `create-next-app` scaffold.

## 11. Known limitations

- **Persistence is per browser** (localStorage / IndexedDB). There is no shared multi-user database. A team deployment would move the overlay to Supabase or Postgres; the overlay design makes that a storage swap, not a rewrite.
- **Pre-event verdicts can't see show-up.** On 1 March 2025, Paid Social reads as HOLD because its 50% show-up is only observable at the event. This is why Slide 3 tracks reconfirmation and reminder-read rates as *leading* indicators, and why the show-up assumption is editable.
- **Attribution is the recorded acquisition source**, not causal lift. Holdouts (Slide 3) are the plan for measuring lift.
- **The 2026 model is an extrapolation** from one synthetic year. Mumbai segment sizes and capacity are assumptions.
- **The offline analyst is less flexible than Claude** on free-form phrasing. Set an API key for the full experience.
- **New campaigns created in the app have no people records**; only spend and activity can be logged for them.
