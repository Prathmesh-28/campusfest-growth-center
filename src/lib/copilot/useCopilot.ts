"use client";
/**
 * Client-side agent loop. Claude (via /api/copilot) decides which tools to call; tools run here,
 * against the same live data the dashboard shows. Falls back to the offline analyst when no key
 * is configured or the API fails. Conversation history is append-only (keeps thinking blocks valid).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { createExecutor } from "./executor";
import { runLocalAnalyst, EMPTY_LOCAL_CONTEXT, type LocalContext } from "./local-analyst";
import type { ChatMessage, ToolTrace } from "./types";

type Msg = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlock;

const MAX_STEPS = 10;
const MAX_HISTORY_CHARS = 500_000;
const id = () => `M-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

let statusPromise: Promise<{ enabled: boolean; model?: string }> | null = null;
function fetchStatus() {
  statusPromise ??= fetch("/api/copilot").then((r) => r.json()).catch(() => ({ enabled: false }));
  return statusPromise;
}

export function useCopilot() {
  const { ds } = useData();
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<string>("");
  const [engine, setEngine] = useState<{ enabled: boolean; model?: string } | null>(null);
  const localCtx = useRef<LocalContext>(EMPTY_LOCAL_CONTEXT);

  useEffect(() => {
    fetchStatus().then(setEngine);
  }, []);

  const buildExec = useCallback(() => {
    const s = useGrowthStore.getState();
    return createExecutor({ ds: ds!, asOf: s.asOf, plans: s.plans, assumptions: s.assumptions, tasks: s.tasks, log: s.log, addProposal: s.addProposal });
  }, [ds]);

  const runLocal = useCallback((text: string, note?: string) => {
    const exec = buildExec();
    const res = runLocalAnalyst(text, ds!, exec, localCtx.current);
    localCtx.current = res.ctx;
    const msg: ChatMessage = { id: id(), role: "assistant", text: (note ? `> ${note}\n\n` : "") + res.text, ts: Date.now(), engine: "local", tools: res.tools, proposalIds: res.proposalIds };
    useGrowthStore.getState().pushChat(msg);
  }, [buildExec, ds]);

  const send = useCallback(async (text: string) => {
    if (!ds || !text.trim() || busy) return;
    const store = useGrowthStore.getState();
    store.pushChat({ id: id(), role: "user", text: text.trim(), ts: Date.now() });
    setBusy(true);
    try {
      const status = await fetchStatus();
      if (!status.enabled) {
        setPhase("Analysing (offline engine)…");
        runLocal(text);
        return;
      }
      let history = (store.apiHistory as Msg[]) ?? [];
      if (JSON.stringify(history).length > MAX_HISTORY_CHARS) history = []; // simple compaction: start a fresh thread
      const ctxLine = `[App context — selected as-of date: ${store.asOf}; dataset: ${store.datasetSource === "uploaded" ? `uploaded workbook “${store.uploadedName}”` : "original source"}; today in the app = the as-of date]`;
      const messages: Msg[] = [...history, { role: "user", content: `${ctxLine}\n\n${text.trim()}` }];
      const traces: ToolTrace[] = [];
      const proposalIds: string[] = [];
      let finalText = "";
      for (let step = 0; step < MAX_STEPS; step++) {
        setPhase(step === 0 ? "Thinking…" : `Analysing data (step ${step + 1})…`);
        const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || `HTTP ${res.status}`);
        const content = data.content as Block[];
        messages.push({ role: "assistant", content: content as Anthropic.Beta.BetaContentBlockParam[] });
        const text = content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
        if (data.stop_reason === "refusal") { finalText = text || "I can't help with that request."; break; }
        const uses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
        if (data.stop_reason !== "tool_use" || !uses.length) {
          finalText = text || (data.stop_reason === "max_tokens" ? "(Answer was cut off — please ask a narrower question.)" : "");
          break;
        }
        const exec = buildExec(); // rebuild each step: confirmed proposals / edits are visible immediately
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = uses.map((u) => {
          const r = exec(u.name, u.input);
          traces.push({ name: u.name, input: (u.input ?? {}) as Record<string, unknown>, summary: r.summary });
          if (r.proposalId) proposalIds.push(r.proposalId);
          return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(r.data), is_error: !r.ok };
        });
        messages.push({ role: "user", content: results });
        if (step === MAX_STEPS - 1) finalText = text || "I ran out of analysis steps — try a more specific question.";
      }
      useGrowthStore.getState().setApiHistory(messages);
      useGrowthStore.getState().pushChat({ id: id(), role: "assistant", text: finalText || "(no answer)", ts: Date.now(), engine: "claude", tools: traces, proposalIds });
    } catch (e) {
      runLocal(text, `Claude API unavailable (${(e as Error).message}) — answered by the offline engine on the same data.`);
    } finally {
      setBusy(false);
      setPhase("");
    }
  }, [ds, busy, buildExec, runLocal]);

  return { send, busy, phase, engine };
}
