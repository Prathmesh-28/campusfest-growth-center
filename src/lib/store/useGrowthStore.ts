"use client";
/**
 * Single persisted store for everything the team changes:
 * as-of date, campaign plans, overlay edits, tasks, assumptions, change log and copilot chat.
 * Persisted to localStorage (key below). Uploaded source workbooks are kept in IndexedDB.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Campaign, CampaignPlan, ChangeLogEntry, DailyRow, Task, TargetVersion } from "@/lib/data/types";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "@/lib/analytics/engine";
import { EMPTY_OVERLAY, type Overlay } from "./overlay";
import { SEED_PLANS, SEED_TASKS } from "./seed";
import type { ChatMessage, Proposal } from "@/lib/copilot/types";

export const STORE_KEY = "campusfest-growth-center-v1";

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export interface GrowthState {
  asOf: string;
  datasetSource: "original" | "uploaded";
  uploadedName: string | null;
  plans: Record<string, CampaignPlan>;
  overlay: Overlay;
  tasks: Task[];
  assumptions: Assumptions;
  log: ChangeLogEntry[];
  chat: ChatMessage[];
  proposals: Record<string, Proposal>;
  apiHistory: unknown[];

  setAsOf: (d: string) => void;
  setDatasetSource: (s: "original" | "uploaded", name?: string | null) => void;
  updatePlan: (campaignId: string, patch: Partial<CampaignPlan>, actor?: "user" | "copilot") => void;
  addCampaign: (c: Campaign, plan: Omit<CampaignPlan, "campaignId" | "updatedAt">) => void;
  addDaily: (row: Omit<DailyRow, "id">) => string;
  editDaily: (id: string, patch: Partial<DailyRow>) => void;
  deleteDaily: (id: string) => void;
  addTarget: (t: TargetVersion) => void;
  addTask: (t: Omit<Task, "id" | "createdAt" | "updatedAt">, actor?: "user" | "copilot") => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  setAssumptions: (a: Partial<Assumptions>) => void;
  pushChat: (m: ChatMessage) => void;
  replaceChat: (m: ChatMessage[]) => void;
  clearChat: () => void;
  setApiHistory: (h: unknown[]) => void;
  addProposal: (p: Proposal) => void;
  resolveProposal: (id: string, status: "confirmed" | "dismissed") => void;
  logChange: (kind: string, summary: string, actor?: "user" | "copilot") => void;
  resetAll: () => void;
}

const initial = () => ({
  asOf: "2025-04-20",
  datasetSource: "original" as const,
  uploadedName: null,
  plans: structuredClone(SEED_PLANS),
  overlay: structuredClone(EMPTY_OVERLAY),
  tasks: structuredClone(SEED_TASKS),
  assumptions: { ...DEFAULT_ASSUMPTIONS },
  log: [] as ChangeLogEntry[],
  chat: [] as ChatMessage[],
  proposals: {} as Record<string, Proposal>,
  apiHistory: [] as unknown[],
});

export const useGrowthStore = create<GrowthState>()(
  persist(
    (set, get) => {
      const logChange = (kind: string, summary: string, actor: "user" | "copilot" = "user") =>
        set((s) => ({ log: [{ id: uid("L"), ts: Date.now(), actor, kind, summary }, ...s.log].slice(0, 200) }));
      return {
        ...initial(),
        logChange,
        setAsOf: (asOf) => set({ asOf }),
        setDatasetSource: (datasetSource, name = null) => {
          set({ datasetSource, uploadedName: name });
          logChange("dataset", datasetSource === "original" ? "Switched to original source dataset" : `Loaded uploaded workbook “${name}”`);
        },
        updatePlan: (campaignId, patch, actor = "user") => {
          const prev = get().plans[campaignId] ?? { campaignId, status: "active", plannedBudget: 0, updatedAt: Date.now() };
          const next = { ...prev, ...patch, updatedAt: Date.now() };
          set((s) => ({ plans: { ...s.plans, [campaignId]: next } }));
          const parts = Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(", ");
          logChange("campaign", `${campaignId}: ${parts}`, actor);
        },
        addCampaign: (c, plan) => {
          set((s) => ({
            overlay: { ...s.overlay, extraCampaigns: [...s.overlay.extraCampaigns, c] },
            plans: { ...s.plans, [c.id]: { ...plan, campaignId: c.id, updatedAt: Date.now() } },
          }));
          logChange("campaign", `Created campaign ${c.id} “${c.name}” (${c.channel}), budget ₹${plan.plannedBudget.toLocaleString("en-IN")}`);
        },
        addDaily: (row) => {
          const id = `AD-${row.campaignId}-${row.date.replace(/-/g, "").slice(4)}-U${Math.random().toString(36).slice(2, 5)}`;
          set((s) => ({ overlay: { ...s.overlay, dailyAdds: [...s.overlay.dailyAdds, { ...row, id }] } }));
          logChange("data", `Logged activity ${row.campaignId} on ${row.date}: spend ₹${row.spend}, ${row.clicks} clicks`);
          return id;
        },
        editDaily: (id, patch) => {
          set((s) => ({ overlay: { ...s.overlay, dailyEdits: { ...s.overlay.dailyEdits, [id]: { ...s.overlay.dailyEdits[id], ...patch } } } }));
          logChange("data", `Edited ${id}: ${Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(", ")}`);
        },
        deleteDaily: (id) => {
          set((s) => ({ overlay: { ...s.overlay, dailyDeletes: [...s.overlay.dailyDeletes, id] } }));
          logChange("data", `Removed daily record ${id}`);
        },
        addTarget: (t) => {
          set((s) => ({ overlay: { ...s.overlay, extraTargets: [...s.overlay.extraTargets, t] } }));
          logChange("targets", `New target version “${t.label}”: visitors ${t.visitorsGoal}, registrations ${t.registrationGoal}, budget ₹${t.budgetInr.toLocaleString("en-IN")}`);
        },
        addTask: (t, actor = "user") => {
          const task: Task = { ...t, id: `T-${(get().tasks.length + 1).toString().padStart(3, "0")}-${Math.random().toString(36).slice(2, 5)}`, createdAt: Date.now(), updatedAt: Date.now() };
          set((s) => ({ tasks: [task, ...s.tasks] }));
          logChange("task", `Created task “${task.title}” → ${task.owner}, due ${task.dueDate}`, actor);
          return task;
        },
        updateTask: (id, patch) => {
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t)) }));
          if (patch.status) logChange("task", `Task ${id} → ${patch.status}`);
        },
        deleteTask: (id) => {
          set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
          logChange("task", `Deleted task ${id}`);
        },
        setAssumptions: (a) => {
          set((s) => ({ assumptions: { ...s.assumptions, ...a } })); // not logged: slider drags would flood the log
        },
        pushChat: (m) => set((s) => ({ chat: [...s.chat, m].slice(-80) })),
        replaceChat: (chat) => set({ chat: chat.slice(-80) }),
        clearChat: () => set({ chat: [], proposals: {}, apiHistory: [] }),
        setApiHistory: (apiHistory) => set({ apiHistory }),
        addProposal: (p) => set((s) => ({ proposals: { ...s.proposals, [p.id]: p } })),
        resolveProposal: (id, status) => set((s) => ({ proposals: { ...s.proposals, [id]: { ...s.proposals[id], status } } })),
        resetAll: () => {
          set({ ...initial() });
          logChange("reset", "Reset all edits, tasks and chat to the original state");
        },
      };
    },
    {
      name: STORE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);
