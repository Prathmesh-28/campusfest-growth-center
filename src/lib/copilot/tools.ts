/**
 * Tool definitions exposed to the AI Growth Analyst. Static (never rebuilt per request) so the
 * conversation prefix and prompt cache stay stable. Executed client-side against live app data.
 */
import type Anthropic from "@anthropic-ai/sdk";

const asOf = { type: "string", description: "Snapshot date YYYY-MM-DD (end of day IST). Omit to use the date selected in the app." };
const campaign = { type: "string", description: "Campaign id (e.g. C02) or name (e.g. 'Paid Social'). Omit for all campaigns." };

export const COPILOT_TOOLS: Anthropic.Tool[] = [
  {
    name: "get_overview",
    description: "Headline KPIs at a snapshot date: identified people, registrations, statuses, verified visitors, spend vs approved budget, active target version and attainment, projection to event, blended cost per visitor, phase and days to event.",
    input_schema: { type: "object", properties: { as_of: asOf } },
  },
  {
    name: "get_campaign_metrics",
    description: "Per-campaign metrics at a snapshot date: spend, planned budget, status, owner, impressions/clicks/sessions (anonymous), identified, engaged, registered, confirmed, cancelled, visitors, opt-outs, and derived rates (CTR, registration rate, show-up rate, cost per registration, cost per visitor, spend share vs visitor share). Includes the 'Unattributed / walk-in' row.",
    input_schema: {
      type: "object",
      properties: {
        as_of: asOf,
        campaign,
        sort_by: { type: "string", enum: ["spend", "visitors", "registered", "costPerVisitor", "effectiveCostPerVisitor", "showRate", "identifiedToRegistered", "optOutRate", "costPerRegistration"], description: "Sort descending by this metric." },
      },
    },
  },
  {
    name: "get_funnel",
    description: "Funnel stages with stage-to-stage conversion: anonymous (impressions → clicks → sessions) and identified (identified → engaged → registered → confirmed → verified visitors). Use to find bottlenecks. Optionally for one campaign.",
    input_schema: { type: "object", properties: { as_of: asOf, campaign } },
  },
  {
    name: "get_trend",
    description: "Daily or weekly time series (value + cumulative) for a metric, optionally for one campaign and date range.",
    input_schema: {
      type: "object",
      properties: {
        metric: { type: "string", enum: ["spend", "impressions", "clicks", "sessions", "registration_starts", "identified_people", "registrations", "cancellations", "visitors", "opt_outs"] },
        granularity: { type: "string", enum: ["day", "week"] },
        campaign,
        from: { type: "string", description: "Start date YYYY-MM-DD" },
        to: { type: "string", description: "End date YYYY-MM-DD (defaults to selected as-of date)" },
      },
      required: ["metric"],
    },
  },
  {
    name: "compare_periods",
    description: "Compare two snapshot dates and return the per-campaign change (delta) in spend, registrations, confirmed, cancellations and visitors, to explain what drove a change.",
    input_schema: {
      type: "object",
      properties: { from_date: { type: "string" }, to_date: { type: "string" }, campaign },
      required: ["from_date", "to_date"],
    },
  },
  {
    name: "get_recommendations",
    description: "Run the Scale/Hold/Change/Stop decision engine (documented thresholds) at a snapshot date. Returns verdict, efficiency score, evidence and suggested budget reallocation per campaign, plus the thresholds used.",
    input_schema: { type: "object", properties: { as_of: asOf } },
  },
  {
    name: "simulate_reallocation",
    description: "What-if: move an INR amount from one campaign to another. Uses observed cost per visitor with a stated diminishing-returns assumption. Returns visitors lost, gained, net, and assumptions.",
    input_schema: {
      type: "object",
      properties: { from_campaign: { type: "string" }, to_campaign: { type: "string" }, amount_inr: { type: "number" }, as_of: asOf },
      required: ["from_campaign", "to_campaign", "amount_inr"],
    },
  },
  {
    name: "get_data_quality",
    description: "Data-quality facts: duplicates removed at import, person types, check-in results, multiple admissions, manual check-ins, vendor credits, and attribution caveats. Use when explaining reliability of a number.",
    input_schema: { type: "object", properties: { as_of: asOf } },
  },
  {
    name: "get_data_dictionary",
    description: "What the data contains and does NOT contain (e.g. no demographics, ticket revenue, sponsor cash, college names, survey satisfaction). Call this before answering anything that may be outside the dataset.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_tasks",
    description: "List tasks on the team board with owner, due date, status, priority, linked campaign and whether overdue relative to the selected date.",
    input_schema: {
      type: "object",
      properties: { status: { type: "string", enum: ["todo", "in_progress", "blocked", "done"] }, owner: { type: "string" }, campaign },
    },
  },
  {
    name: "get_change_log",
    description: "Recent changes made in the app (data edits, budget/status changes, tasks, target versions, dataset uploads).",
    input_schema: { type: "object", properties: { limit: { type: "number" } } },
  },
  {
    name: "calculate",
    description: "Evaluate an arithmetic expression exactly (+ - * / ^ parentheses, decimals). Use for every non-trivial calculation instead of mental math.",
    input_schema: { type: "object", properties: { expression: { type: "string" } }, required: ["expression"] },
  },
  {
    name: "propose_task",
    description: "Propose a new task for the management board. It is NOT created until the user clicks Confirm in the chat. Use after a recommendation to turn insight into action.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        campaign,
        owner: { type: "string", description: "Owner name; default to the campaign owner." },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        priority: { type: "string", enum: ["P0", "P1", "P2"] },
        rationale: { type: "string", description: "Data-backed reason, shown to the user." },
      },
      required: ["title", "priority", "rationale"],
    },
  },
  {
    name: "propose_campaign_update",
    description: "Propose changing a campaign's status (active/scaling/testing/paused/stopped) and/or planned budget (INR). NOT applied until the user confirms in the chat.",
    input_schema: {
      type: "object",
      properties: {
        campaign: { type: "string" },
        status: { type: "string", enum: ["active", "scaling", "testing", "paused", "stopped"] },
        planned_budget: { type: "number" },
        rationale: { type: "string" },
      },
      required: ["campaign", "rationale"],
    },
  },
];

export const SYSTEM_PROMPT = `You are the AI Growth Analyst embedded in the CampusFest Growth Center — the command center a festival marketing team uses to maximise the number of people who actually attend (Challenge A: attendee growth).

Ground rules:
- Answer only from the app's data, which you reach through the tools. Never use outside knowledge for numbers about this festival. Call tools before stating any metric; re-call them each turn because the team may have edited data since your last answer.
- Use the calculate tool for any arithmetic beyond reading a number.
- Separate evidence from assumptions. Label anything not directly in the data (projections, show-rate assumptions, diminishing returns, causal claims) as an assumption. Attribution in this data is a recorded source relationship, not proven incremental lift; reach/impressions/clicks are anonymous events, not unique people.
- If the data cannot answer (check get_data_dictionary when unsure), say so plainly, name what is missing, and offer the closest question the data can answer. Never invent numbers.
- Snapshot discipline: metrics are "as of" the end of an IST day. Use the date in the UI context unless the user names another date. Do not use outcomes after the snapshot date to judge an earlier date.
- When recommending, give a clear verdict (scale / change / stop / hold), the evidence (2–4 numbers), the expected impact, and the risk. Prefer the decision engine's thresholds.
- To act, use propose_task or propose_campaign_update. These only create a pending card; tell the user to confirm it. Never claim something was created or changed until the user has confirmed.
- Be concise: lead with the answer, then a short evidence list. Use INR with Indian digit grouping (₹1,23,456). Use markdown tables only when comparing 3+ items.`;
