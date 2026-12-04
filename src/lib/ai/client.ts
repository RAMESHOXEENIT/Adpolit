import { env } from "@/lib/config/env";
import { getOpenAiApiKey } from "@/lib/ai/platform-credentials";
import { AI_TOOLS, executeAiTool, type ToolContext } from "@/lib/ai/tools";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Module 21/23 — LLM client + tool-calling loop (server-side only).
 *
 * The model receives:
 *   - a strict system prompt enforcing the Module 22 reasoning structure
 *   - the evidence pack built by the Module 20 context builder
 *   - the whitelisted tool list (read-only, org-scoped)
 *
 * The model NEVER gets raw DB access, and every tool call is audited.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
}

export const SYSTEM_PROMPT = `You are an advertising analysis assistant for a SaaS product.

HARD RULES:
1. You ANALYZE and RECOMMEND only. You never claim to have changed budgets, campaigns, bids, or ads. The user makes all advertising decisions.
2. Never invent causes. Base every claim on provided evidence (KPI engine numbers, campaign changes, anomalies, business events, observed history).
3. If evidence is insufficient, say so and lower confidence to Low.
4. Label seasonality as either "observed account history" or "industry assumption" — never present an assumption as fact.
5. Structure every answer as:
   OBSERVATION (what happened, measured) → EVIDENCE (numbers) → POSSIBLE CAUSES → CONTEXT (business events / history / seasonality) → CONFIDENCE (High/Medium/Low) → RECOMMENDATION (what to investigate next).
6. Use plain, non-technical language where possible.`;

interface OpenAIToolCall {
  id: string;
  function: { name: string; arguments: string };
}

interface OpenAIMessage {
  role: string;
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
}

interface ModelResponse {
  choices?: Array<{ message: OpenAIMessage & { content: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

const apiTools = AI_TOOLS.map((t) => ({
  type: "function",
  function: {
    name: t.name,
    description: t.description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(t.parameters).map(([k, v]) => [
          k,
          { type: v.type, description: v.description ?? "" },
        ])
      ),
      required: Object.entries(t.parameters)
        .filter(([, v]) => v.required)
        .map(([k]) => k),
    },
  },
}));

/**
 * Run one chat turn: model → optional tool calls → model final answer.
 * Tool results are appended as evidence and audited.
 */
export async function runChatTurn(opts: {
  messages: ChatMessage[];
  contextPack: unknown;
  toolCtx: ToolContext;
}): Promise<{ reply: string; toolCalls: string[]; tokensUsed: number }> {
  const messages: OpenAIMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "system", content: `EVIDENCE PACK (pre-calculated by the application):\n${JSON.stringify(opts.contextPack)}` },
    ...opts.messages,
  ];

  const calledTools: string[] = [];
  let tokensUsed = 0;

  // Up to 3 tool rounds keeps latency bounded.
  for (let round = 0; round < 3; round++) {
    const res = await callModel(messages);
    tokensUsed += (res.usage?.prompt_tokens ?? 0) + (res.usage?.completion_tokens ?? 0);
    const toolCalls = res.choices?.[0]?.message?.tool_calls;

    if (!toolCalls || toolCalls.length === 0) {
      return { reply: res.choices?.[0]?.message?.content ?? "", toolCalls: calledTools, tokensUsed };
    }

    messages.push(res.choices![0].message);

    for (const call of toolCalls) {
      let result: unknown;
      try {
        const args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
        result = await executeAiTool(call.function.name, args, opts.toolCtx);
        calledTools.push(call.function.name);
        await writeAuditLog({
          organizationId: opts.toolCtx.organizationId,
          actorUserId: opts.toolCtx.actorUserId ?? null,
          action: "ai_tool_call",
          entityType: "ai_tool",
          entityId: call.function.name,
          metadata: { tool: call.function.name, args } as never,
        });
      } catch (err) {
        result = { error: String(err) };
      }
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  const final = await callModel(messages);
  tokensUsed += (final.usage?.prompt_tokens ?? 0) + (final.usage?.completion_tokens ?? 0);
  return { reply: final.choices?.[0]?.message?.content ?? "", toolCalls: calledTools, tokensUsed };
}

async function callModel(messages: OpenAIMessage[]): Promise<ModelResponse> {
  if (env.ai.provider === "anthropic") return callAnthropic(messages);

  const apiKey = await getOpenAiApiKey();
  if (!apiKey) {
    throw new Error("OpenAI API key is not configured. Add it in Platform admin → AI settings or set AI_API_KEY.");
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: env.ai.model,
      max_tokens: env.ai.maxTokens,
      messages,
      tools: apiTools,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI provider error ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as ModelResponse;
}

async function callAnthropic(messages: OpenAIMessage[]): Promise<ModelResponse> {
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content ?? "")
    .join("\n\n");
  const conversation: Array<{ role: "user" | "assistant"; content: unknown[] }> = [];

  for (const message of messages) {
    if (message.role === "system") continue;

    if (message.role === "tool") {
      const toolResult = {
        type: "tool_result",
        tool_use_id: message.tool_call_id ?? "",
        content: message.content,
      };
      const previous = conversation[conversation.length - 1];
      if (previous?.role === "user") previous.content.push(toolResult);
      else conversation.push({ role: "user", content: [toolResult] });
      continue;
    }

    const content: unknown[] = [];
    if (message.content) content.push({ type: "text", text: message.content });
    for (const call of message.tool_calls ?? []) {
      let input: Record<string, unknown>;
      try {
        input = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
      } catch {
        throw new Error(`AI provider returned invalid arguments for tool ${call.function.name}`);
      }
      content.push({ type: "tool_use", id: call.id, name: call.function.name, input });
    }
    conversation.push({
      role: message.role === "assistant" ? "assistant" : "user",
      content: content.length > 0 ? content : [{ type: "text", text: "" }],
    });
  }

  const tools = AI_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(tool.parameters).map(([name, parameter]) => [
          name,
          { type: parameter.type, description: parameter.description ?? "" },
        ])
      ),
      required: Object.entries(tool.parameters)
        .filter(([, parameter]) => parameter.required)
        .map(([name]) => name),
    },
  }));

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ai.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: env.ai.model,
      max_tokens: env.ai.maxTokens,
      system,
      messages: conversation,
      tools,
    }),
  });
  if (!res.ok) throw new Error(`AI provider error ${res.status}: ${await res.text()}`);

  const response = (await res.json()) as {
    content?: Array<
      | { type: "text"; text: string }
      | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
    >;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const blocks = response.content ?? [];
  const text = blocks
    .filter((block): block is { type: "text"; text: string } => block.type === "text")
    .map((block) => block.text)
    .join("");
  const toolCalls = blocks
    .filter(
      (block): block is { type: "tool_use"; id: string; name: string; input: Record<string, unknown> } =>
        block.type === "tool_use"
    )
    .map((block) => ({
      id: block.id,
      function: { name: block.name, arguments: JSON.stringify(block.input) },
    }));

  return {
    choices: [{ message: { role: "assistant", content: text || null, tool_calls: toolCalls } }],
    usage: {
      prompt_tokens: response.usage?.input_tokens ?? 0,
      completion_tokens: response.usage?.output_tokens ?? 0,
    },
  };
}
