#!/usr/bin/env node
/**
 * Module 39 — MCP Server entry point (Phase 15).
 *
 * Run AFTER the core product works:
 *   npm i -D @modelcontextprotocol/sdk tsx
 *   npx tsx scripts/mcp-server.ts
 *
 * The server exposes the read-only tool registry from src/lib/mcp/registry.ts.
 * Authorization comes from the caller's validated session/org context —
 * never from tool arguments. The core application works without this file.
 *
 * Sketch (uncomment after installing the SDK):
 *
 * import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
 * import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
 * import { MCP_TOOLS, handleMcpToolCall } from "../src/lib/mcp/registry";
 *
 * const server = new McpServer({ name: "ad-optimization-assistant", version: "0.1.0" });
 * for (const tool of MCP_TOOLS) {
 *   server.tool(tool.name, tool.description, tool.inputSchema, async (args) => {
 *     const result = await handleMcpToolCall(tool.name, args, { organizationId: ORG_ID });
 *     return { content: [{ type: "text", text: JSON.stringify(result) }] };
 *   });
 * }
 * await server.connect(new StdioServerTransport());
 */

import { MCP_TOOLS } from "../src/lib/mcp/registry";

console.log("MCP tool registry loaded:");
for (const tool of MCP_TOOLS) {
  console.log(` - ${tool.name}: ${tool.description}`);
}
console.log("\nInstall @modelcontextprotocol/sdk to expose these over stdio (see file header).");
