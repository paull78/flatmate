import { DECK_PRESETS, shown } from "@fm/domain";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { Reply } from "./tool-types";

// What every tool registration module shares: the registering function's type, the reply's wrapping, and the
// description helpers more than one module uses.

/** registerTool with the tool's annotations added (server.ts). */
export type Tool = McpServer["registerTool"];

/** A tool's input schema refusing any argument it doesn't take, by name, so an old or misspelt one never passes as
 *  if it had worked (toolsreview.22). */
export const strict = <S extends z.ZodRawShape>(shape: S) => z.strictObject(shape);

export const { platform, loft } = DECK_PRESETS;
export const m = shown;

export function result(r: Reply): CallToolResult {
  return { content: [{ type: "text", text: r.text }], isError: r.isError };
}
