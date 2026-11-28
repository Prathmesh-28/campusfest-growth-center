/**
 * AI Growth Analyst — one model step per request.
 * The browser owns the agent loop because the tools execute against the team's live, locally
 * persisted data; this route only holds the API key and calls Claude.
 */
import Anthropic from "@anthropic-ai/sdk";
import { COPILOT_TOOLS, SYSTEM_PROMPT } from "@/lib/copilot/tools";

export const maxDuration = 60;

const MODEL = process.env.COPILOT_MODEL || "claude-opus-5-5";

export async function GET() {
  return Response.json({ enabled: Boolean(process.env.ANTHROPIC_API_KEY), model: MODEL });
}

type Body = { messages: Anthropic.Beta.BetaMessageParam[] };

function stripThinking(messages: Anthropic.Beta.BetaMessageParam[]): Anthropic.Beta.BetaMessageParam[] {
  return messages.map((m) => {
    if (m.role !== "assistant" || typeof m.content === "string") return m;
    return { ...m, content: m.content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking") };
  });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const raw = await req.text();
  if (raw.length > 900_000) return Response.json({ error: "conversation_too_large" }, { status: 413 });
  let body: Body;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!Array.isArray(body.messages) || !body.messages.length) return Response.json({ error: "messages_required" }, { status: 400 });

  const client = new Anthropic();
  const call = (messages: Anthropic.Beta.BetaMessageParam[]) =>
    client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      tools: COPILOT_TOOLS,
      messages,
    });

  try {
    let msg: Anthropic.Beta.BetaMessage;
    try {
      msg = await call(body.messages);
    } catch (e) {
      // One-time recovery if replayed thinking blocks are rejected: strip them and retry.
      if (e instanceof Anthropic.BadRequestError && /thinking|signature/i.test(e.message)) {
        msg = await call(stripThinking(body.messages));
      } else throw e;
    }
    return Response.json({ content: msg.content, stop_reason: msg.stop_reason, model: msg.model });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return Response.json({ error: "rate_limited" }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return Response.json({ error: "bad_api_key" }, { status: 401 });
    if (e instanceof Anthropic.APIError) return Response.json({ error: "upstream_error", status: e.status, message: e.message }, { status: 502 });
    return Response.json({ error: "unknown_error", message: (e as Error).message }, { status: 500 });
  }
}
