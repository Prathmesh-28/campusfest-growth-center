/**
 * Canonical, de-duplicated data model for the CampusFest attendee-growth dataset.
 * All timestamps are epoch milliseconds (true instants). Source timestamps are IST (+05:30).
 * Dates (YYYY-MM-DD) are IST calendar days.
 */

export type PersonType = "external" | "internal" | "staff" | "test";
export type RegStatus = "interested" | "confirmed" | "cancelled" | "waitlisted";
export type CheckinResult = "admitted" | "denied" | "pending";
export type InteractionType =
  | "page_visit"
  | "brochure_download"
  | "registration_start"
  | "event_question_submitted"
  | "nurture_email_sent"
  | "nurture_email_opened"
  | "nurture_email_clicked"
  | "opted_out";

export interface EventInfo {
  name: string;
  historyStart: string; // YYYY-MM-DD
  historyEnd: string;
  startsAt: number;
  endsAt: number;
  timezone: string;
  currency: string;
}

export interface TargetVersion {
  effectiveAt: number;
  identifiedPeopleGoal: number;
  registrationGoal: number;
  visitorsGoal: number;
  budgetInr: number;
  label: string;
}

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  audience: string;
  objective: string;
  ownerId: string;
  ownerName: string;
  createdAt: number;
  plannedStart: number;
  plannedEnd: number;
}

export interface DailyRow {
  id: string; // activity_id
  campaignId: string;
  date: string; // YYYY-MM-DD (IST)
  impressions: number;
  clicks: number;
  reach: number;
  sessions: number;
  regStarts: number;
  spend: number;
  platform: string;
}

export interface Person {
  id: string;
  name: string;
  type: PersonType;
  firstSeen: number;
  firstTouch: string; // campaign | internal_registration | walk_in | event_access
  campaignId: string | null;
}

export interface Interaction {
  id: string;
  personId: string;
  campaignId: string | null;
  ts: number;
  type: InteractionType;
}

export interface Registration {
  id: string;
  personId: string;
  campaignId: string | null;
  ts: number;
}

export interface RegHistory {
  id: string;
  registrationId: string;
  ts: number;
  status: RegStatus;
}

export interface Checkin {
  id: string; // event_id
  personId: string;
  registrationId: string | null;
  campaignId: string | null;
  ts: number;
  result: CheckinResult;
  verified: boolean;
  source: string; // scanner | manual
}

export interface ImportReport {
  source: string;
  importedAt: string;
  rowsRead: Record<string, number>;
  duplicatesRemoved: Record<string, number>;
  warnings: string[];
}

export interface Dataset {
  event: EventInfo;
  targets: TargetVersion[];
  campaigns: Campaign[];
  daily: DailyRow[];
  people: Person[];
  interactions: Interaction[];
  registrations: Registration[];
  regHistory: RegHistory[];
  checkins: Checkin[];
  report: ImportReport;
}

/* ---------- Management layer (editable by the team, persisted) ---------- */

export type CampaignStatus = "active" | "scaling" | "testing" | "paused" | "stopped";

export interface CampaignPlan {
  campaignId: string;
  status: CampaignStatus;
  plannedBudget: number; // INR allocation for the campaign
  ownerName?: string;
  notes?: string;
  updatedAt: number;
}

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type TaskPriority = "P0" | "P1" | "P2";

export interface Task {
  id: string;
  title: string;
  description?: string;
  campaignId?: string | null;
  owner: string;
  dueDate: string; // YYYY-MM-DD
  status: TaskStatus;
  priority: TaskPriority;
  source: "manual" | "copilot" | "decision-engine" | "simulated-seed";
  createdAt: number;
  updatedAt: number;
}

export interface ChangeLogEntry {
  id: string;
  ts: number;
  actor: "user" | "copilot";
  kind: string;
  summary: string;
}
