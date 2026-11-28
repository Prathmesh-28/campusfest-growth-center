/**
 * SIMULATED management data (not in the source dataset): campaign plan allocations and a starter
 * task board, so the execution tools have realistic content. Clearly labelled in the UI.
 */
import type { CampaignPlan, Task } from "@/lib/data/types";

const t0 = Date.parse("2025-04-20T18:00:00+05:30");

export const SEED_PLANS: Record<string, CampaignPlan> = {
  C01: { campaignId: "C01", status: "active", plannedBudget: 45000, updatedAt: t0 },
  C02: { campaignId: "C02", status: "active", plannedBudget: 95000, updatedAt: t0 },
  C03: { campaignId: "C03", status: "active", plannedBudget: 60000, updatedAt: t0 },
  C04: { campaignId: "C04", status: "active", plannedBudget: 35000, updatedAt: t0 },
  C05: { campaignId: "C05", status: "active", plannedBudget: 20000, updatedAt: t0 },
  C06: { campaignId: "C06", status: "active", plannedBudget: 15000, updatedAt: t0 },
  C07: { campaignId: "C07", status: "active", plannedBudget: 20000, updatedAt: t0 },
};

const task = (id: string, title: string, campaignId: string | null, owner: string, dueDate: string, status: Task["status"], priority: Task["priority"], description?: string): Task => ({
  id, title, campaignId, owner, dueDate, status, priority, description, source: "simulated-seed", createdAt: t0, updatedAt: t0,
});

export const SEED_TASKS: Task[] = [
  task("T-001", "Post-mortem: why Paid Social show-up was 50%", "C02", "Arjun Verma", "2025-04-25", "todo", "P0", "Compare paid-social registrants' engagement vs referrals; check if form starts came from low-intent placements."),
  task("T-002", "Renegotiate creator contracts to pay-per-verified-attendee", "C03", "Nisha Rao", "2025-05-05", "todo", "P1"),
  task("T-003", "Sign MoUs with 10 more partner colleges for 2026", "C04", "Meera Iyer", "2025-05-15", "in_progress", "P1"),
  task("T-004", "Design squad pass (register 5, get fast-lane entry)", "C05", "Dev Malhotra", "2025-05-10", "todo", "P1"),
  task("T-005", "Build WhatsApp reminder flow for confirmed registrants", null, "Arjun Verma", "2025-05-20", "todo", "P0", "D-7, D-1 and morning-of reminders with QR pass; measure show-up lift vs holdout."),
  task("T-006", "Reconcile 305 manual check-ins against scanner logs", null, "Meera Iyer", "2025-04-24", "done", "P2"),
];
