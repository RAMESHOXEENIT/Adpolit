/**
 * Module 39 — MCP Server (Phase 15)
 *
 * Architecture:
 *   External AI → MCP Server → Application API → Authorization
 *                → Analytics/Intelligence → Advertising Data
 *
 * The core application must continue working WITHOUT MCP — this module is
 * an optional adapter over the same application API, never a second
 * entry point to raw data.
 *
 * To enable: npm i @modelcontextprotocol/sdk, then register the tool list
 * below with a McpServer instance (stdio or HTTP transport) and run with
 * `tsx scripts/mcp-server.ts`.
 */

import { AI_TOOLS, executeAiTool, type ToolContext } from "@/lib/ai/tools";

export interface McpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** MCP-facing tool registry — mirrors the internal AI tool layer. */
export const MCP_TOOLS: McpToolSpec[] = [
  ...AI_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: {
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
  })),
  {
    name: "compare_campaigns",
    description: "Compare KPIs across campaigns for a date range.",
    inputSchema: { type: "object", properties: { start: { type: "string" }, end: { type: "string" } } },
  },
  {
    name: "get_recommendations",
    description: "List open recommendations for the organization.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_weekly_report",
    description: "Generate or fetch the latest weekly report.",
    inputSchema: { type: "object", properties: {} },
  },
];

/**
 * Dispatch an MCP tool call into the application.
 * The organization ID MUST come from the MCP caller's validated session —
 * never from tool arguments.
 */
export async function handleMcpToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext
): Promise<unknown> {
  switch (name) {
    case "compare_campaigns": {
      const result = await executeAiTool("get_campaign_performance", args, ctx);
      return result;
    }
    case "get_recommendations": {
      const { listRecommendations } = await import("@/lib/ai/recommendations");
      return listRecommendations(ctx.organizationId, "open");
    }
    case "get_weekly_report": {
      const { generateReport } = await import("@/lib/reports/weekly");
      return generateReport({
        organizationId: ctx.organizationId,
        userId: ctx.actorUserId ?? "mcp",
        type: "weekly",
      });
    }
    default:
      return executeAiTool(name, args, ctx);
  }
}
