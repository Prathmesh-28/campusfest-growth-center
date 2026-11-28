# AI Growth Analyst: architecture

```
Browser (has the live data: source + overlay edits + plans + tasks + as-of date)
  │  useCopilot()  ── agent loop (max 10 steps)
  │     ├─ POST /api/copilot {messages}  ──►  Next.js route (holds ANTHROPIC_API_KEY)
  │     │                                    └─ Claude Opus 5.5: adaptive thinking, effort=medium,
  │     │                                       14 tools, cached system prompt, server-side refusal fallback
  │     ◄─ assistant content (text / tool_use)
  │     ├─ execute tool_use blocks locally  (src/lib/copilot/executor.ts)
  │     └─ send tool_result → repeat until end_turn
  └─ No key / API error → runLocalAnalyst() (same executor, deterministic intent parsing)
```

**Why the tools run client-side:** the team's edits live in the browser. Running tools there means the analyst *always* sees exactly what the dashboard shows, including a just-edited spend row or a different snapshot date. The server never needs the dataset, and the API key never reaches the client.

**Conversation discipline:**

- The history is append-only and keeps thinking blocks unchanged.
- The system prompt and tool list are static, which keeps the prompt cache warm and passes Opus 5.5's history-binding check.
- UI context (as-of date, dataset) is added to the *new* user turn only, never to earlier turns.
- If a replayed thinking block is ever rejected, the route strips thinking blocks once and retries.

## Tools

| Tool | Purpose |
|---|---|
| `get_overview` | KPIs vs active target, budget, projection, phase |
| `get_campaign_metrics` | 30+ fields per campaign incl. rates & costs; filter/sort |
| `get_funnel` | Stage counts & conversions (anonymous vs identified kept apart) |
| `get_trend` | Daily/weekly series for 10 metrics, by campaign/date range |
| `compare_periods` | Deltas between two snapshot dates: what drove a change |
| `get_recommendations` | Decision engine verdicts, evidence, reallocations, thresholds |
| `simulate_reallocation` | Budget-move what-if with stated assumptions |
| `get_data_quality` | Duplicates, person types, check-in results, caveats |
| `get_data_dictionary` | What exists **and what does not** (for honest refusals) |
| `list_tasks` / `get_change_log` | Execution state |
| `calculate` | Exact arithmetic (safe parser, no `eval`) |
| `propose_task` / `propose_campaign_update` | Create a **pending** card; nothing changes until the user clicks Confirm |

## Behaviour rules (system prompt, [`src/lib/copilot/tools.ts`](../src/lib/copilot/tools.ts))

- Use only the tools for numbers, re-querying each turn.
- Use `calculate` for maths.
- Label assumptions, and treat attribution as a source relationship, not lift.
- Check the data dictionary and say plainly when the data cannot answer.
- Respect the snapshot date.
- Give recommendations as a verdict plus 2–4 numbers, impact and risk.
- Never claim an action happened before the user confirms it.

## Offline analyst ([`src/lib/copilot/local-analyst.ts`](../src/lib/copilot/local-analyst.ts))

The offline analyst handles intents in this order:

1. help
2. out-of-scope refusal
3. calculation
4. task proposal
5. campaign change proposal
6. reallocation what-if
7. period comparison
8. recommendations
9. funnel / bottleneck
10. comparison
11. trend
12. tasks
13. data quality
14. single campaign / "why" follow-up
15. ranking
16. overview

It keeps context (last campaigns, intent, metric), so *"Tell me about paid social" → "and creators?" → "why?"* works. Each answer is composed from tool output, and the tool calls are shown under the answer.

## Demonstrated workflow (AI Analyst page, right-hand panel)

1. Understand: "Are we on track for the visitor target?"
2. Diagnose: "Where is the biggest bottleneck, and which campaigns cause it?"
3. Follow-up: "Why is Paid Social underperforming compared to Student Referrals?"
4. Recommend: "What should we scale, change or stop?"
5. What-if: "Move ₹20,000 from Creator Partners to College Partnerships?"
6. Act: "Create a task for Paid Social to fix the show-up rate, P0" → **Confirm** → task on the board, logged.
7. Honesty: "Which college sent the most attendees, and what was their average age?" → the data can't answer, and the analyst offers the closest answer it can.
