export interface ToolTrace {
  name: string;
  input: Record<string, unknown>;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  ts: number;
  engine?: "claude" | "local";
  tools?: ToolTrace[];
  proposalIds?: string[];
  error?: boolean;
}

export type Proposal =
  | {
      id: string;
      kind: "task";
      status: "pending" | "confirmed" | "dismissed";
      rationale: string;
      task: { title: string; description?: string; campaignId?: string | null; owner: string; dueDate: string; priority: "P0" | "P1" | "P2" };
    }
  | {
      id: string;
      kind: "campaign";
      status: "pending" | "confirmed" | "dismissed";
      rationale: string;
      campaignId: string;
      campaignName: string;
      change: { status?: string; plannedBudget?: number };
      before: { status?: string; plannedBudget?: number };
    };
