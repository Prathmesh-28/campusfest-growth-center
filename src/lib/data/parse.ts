/**
 * Source → canonical dataset. Shared by the build script (Node) and the in-app
 * workbook upload (browser), so "changed data" is processed by exactly the same rules.
 *
 * Rules applied (from the dataset's own Read-me):
 *  - Exact repeated stable IDs are import copies → keep first, count removed.
 *  - Source timestamps are IST wall-clock → converted to true instants.
 *  - Names are display labels only; IDs are identity keys.
 */
import type {
  Campaign, Checkin, Dataset, DailyRow, Interaction, Person, RegHistory,
  Registration, TargetVersion, EventInfo, PersonType, RegStatus, CheckinResult, InteractionType,
} from "./types";

export type Row = Record<string, unknown>;
export type SheetMap = Record<string, Row[]>;

const IST_OFFSET_MS = 5.5 * 3600 * 1000;

/** Sheet aliases: workbook tab names and CSV file stems both work. */
const SHEETS: Record<string, string[]> = {
  event: ["Event", "event"],
  targets: ["Targets", "targets"],
  campaigns: ["Campaigns", "campaigns"],
  daily: ["Daily Marketing", "campaign_daily"],
  people: ["People", "people"],
  interactions: ["Interest and Engagement", "lead_interactions"],
  registrations: ["Registrations", "registrations"],
  history: ["Registration History", "registration_history"],
  checkins: ["Check-ins", "checkins"],
};

function pick(sheets: SheetMap, key: string, warnings: string[], required = true): Row[] {
  for (const name of SHEETS[key]) if (sheets[name]) return sheets[name];
  if (required) warnings.push(`Missing sheet "${SHEETS[key][0]}" — treated as empty.`);
  return [];
}

/** Any source time value → epoch ms. Naive values are interpreted as IST wall clock. */
export function toInstant(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    // Excel serial date (days since 1899-12-30) holding IST wall-clock time.
    const wallUtc = Math.round((v - 25569) * 86400000);
    return wallUtc - IST_OFFSET_MS;
  }
  if (v instanceof Date) return v.getTime();
  const s = String(v).trim();
  if (!s) return null;
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const iso = s.length === 10 ? `${s}T00:00:00` : s.replace(" ", "T");
  const t = Date.parse(hasZone ? iso : `${iso}+05:30`);
  return Number.isNaN(t) ? null : t;
}

/** Epoch ms → IST calendar date YYYY-MM-DD. */
export function istDate(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** End of an IST calendar day (inclusive snapshot boundary). */
export function endOfIstDay(date: string): number {
  return Date.parse(`${date}T23:59:59.999+05:30`);
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const optStr = (v: unknown) => str(v) || null;
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(str(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function dedupe<T extends { id: string }>(items: T[]): { items: T[]; removed: number } {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    if (!it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return { items: out, removed: items.length - out.length };
}

export function parseSheets(sheets: SheetMap, source: string): Dataset {
  const warnings: string[] = [];
  const rowsRead: Record<string, number> = {};
  const duplicatesRemoved: Record<string, number> = {};

  // Event
  const evRow = pick(sheets, "event", warnings)[0] ?? {};
  const event: EventInfo = {
    name: str(evRow.event_name) || "CampusFest",
    historyStart: istDate(toInstant(evRow.history_start) ?? Date.parse("2025-01-15T00:00:00+05:30")),
    historyEnd: istDate(toInstant(evRow.history_end) ?? Date.parse("2025-04-20T00:00:00+05:30")),
    startsAt: toInstant(evRow.event_starts_at) ?? Date.parse("2025-04-12T10:00:00+05:30"),
    endsAt: toInstant(evRow.event_ends_at) ?? Date.parse("2025-04-13T20:00:00+05:30"),
    timezone: str(evRow.timezone) || "Asia/Kolkata",
    currency: str(evRow.currency) || "INR",
  };

  const targets: TargetVersion[] = pick(sheets, "targets", warnings)
    .map((r) => ({
      effectiveAt: toInstant(r.effective_at) ?? 0,
      identifiedPeopleGoal: num(r.identified_external_people_goal),
      registrationGoal: num(r.registration_goal),
      visitorsGoal: num(r.unique_external_visitors_goal),
      budgetInr: num(r.marketing_budget_inr),
      label: str(r.target_version) || "Target",
    }))
    .sort((a, b) => a.effectiveAt - b.effectiveAt);

  const campaignRows = pick(sheets, "campaigns", warnings);
  rowsRead.campaigns = campaignRows.length;
  const campaigns = dedupe<Campaign>(
    campaignRows.map((r) => ({
      id: str(r.campaign_id),
      name: str(r.campaign_name),
      channel: str(r.channel),
      audience: str(r.target_audience),
      objective: str(r.objective),
      ownerId: str(r.owner_id),
      ownerName: str(r.owner_name),
      createdAt: toInstant(r.created_at) ?? 0,
      plannedStart: toInstant(r.planned_start_at) ?? 0,
      plannedEnd: toInstant(r.planned_end_at) ?? 0,
    })),
  );
  duplicatesRemoved.campaigns = campaigns.removed;

  const dailyRows = pick(sheets, "daily", warnings);
  rowsRead.daily = dailyRows.length;
  const daily = dedupe<DailyRow>(
    dailyRows.map((r) => ({
      id: str(r.activity_id),
      campaignId: str(r.campaign_id),
      date: istDate(toInstant(r.activity_date) ?? 0),
      impressions: num(r.impressions),
      clicks: num(r.clicks),
      reach: num(r.reported_reach),
      sessions: num(r.landing_page_sessions),
      regStarts: num(r.registration_starts),
      spend: Math.round(num(r.marketing_spend_inr)),
      platform: str(r.platform),
    })),
  );
  duplicatesRemoved.daily = daily.removed;

  const peopleRows = pick(sheets, "people", warnings);
  rowsRead.people = peopleRows.length;
  const people = dedupe<Person>(
    peopleRows.map((r) => ({
      id: str(r.person_id),
      name: str(r.person_name),
      type: (str(r.person_type) || "external") as PersonType,
      firstSeen: toInstant(r.first_seen_at) ?? 0,
      firstTouch: str(r.first_touch_source),
      campaignId: optStr(r.first_campaign_id),
    })),
  );
  duplicatesRemoved.people = people.removed;

  const intRows = pick(sheets, "interactions", warnings);
  rowsRead.interactions = intRows.length;
  const interactions = dedupe<Interaction>(
    intRows.map((r) => ({
      id: str(r.interaction_id),
      personId: str(r.person_id),
      campaignId: optStr(r.campaign_id),
      ts: toInstant(r.occurred_at) ?? 0,
      type: str(r.event_type) as InteractionType,
    })),
  );
  duplicatesRemoved.interactions = interactions.removed;

  const regRows = pick(sheets, "registrations", warnings);
  rowsRead.registrations = regRows.length;
  const registrations = dedupe<Registration>(
    regRows.map((r) => ({
      id: str(r.registration_id),
      personId: str(r.person_id),
      campaignId: optStr(r.campaign_id),
      ts: toInstant(r.registered_at) ?? 0,
    })),
  );
  duplicatesRemoved.registrations = registrations.removed;

  const histRows = pick(sheets, "history", warnings);
  rowsRead.regHistory = histRows.length;
  const regHistory = dedupe<RegHistory>(
    histRows.map((r) => ({
      id: str(r.history_id),
      registrationId: str(r.registration_id),
      ts: toInstant(r.effective_at) ?? 0,
      status: str(r.status) as RegStatus,
    })),
  );
  duplicatesRemoved.regHistory = regHistory.removed;

  const chkRows = pick(sheets, "checkins", warnings);
  rowsRead.checkins = chkRows.length;
  const checkins = dedupe<Checkin>(
    chkRows.map((r) => ({
      id: str(r.event_id),
      personId: str(r.person_id),
      registrationId: optStr(r.registration_id),
      campaignId: optStr(r.campaign_id),
      ts: toInstant(r.occurred_at) ?? 0,
      result: str(r.result) as CheckinResult,
      verified: str(r.verification) === "verified",
      source: str(r.source),
    })),
  );
  duplicatesRemoved.checkins = checkins.removed;

  if (!campaigns.items.length) warnings.push("No campaigns found — campaign analytics will be empty.");
  if (!targets.length) warnings.push("No targets found — target comparisons unavailable.");

  return {
    event,
    targets,
    campaigns: campaigns.items,
    daily: daily.items.sort((a, b) => a.date.localeCompare(b.date)),
    people: people.items,
    interactions: interactions.items,
    registrations: registrations.items,
    regHistory: regHistory.items.sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id)),
    checkins: checkins.items,
    report: { source, importedAt: new Date().toISOString(), rowsRead, duplicatesRemoved, warnings },
  };
}
