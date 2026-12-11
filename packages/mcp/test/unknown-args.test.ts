import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server";
import { createTools } from "../src/tools";
import { TestServer } from "./harness";

// An argument a tool doesn't take is refused by name, never dropped (toolsreview.22, AC-02): an old optional name
// (toCeiling, a roof window's type) would otherwise answer as if it had worked, and change nothing or the wrong thing.

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

async function connect(): Promise<Client> {
  const session = new TestServer().join("Claude").session;
  const mcp = createMcpServer(createTools(session));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([mcp.connect(serverSide), client.connect(clientSide)]);
  cleanups.push(async () => {
    await client.close();
    session.close();
  });
  return client;
}

const text = (r: Awaited<ReturnType<Client["callTool"]>>): string => {
  const first: unknown = Array.isArray(r.content) ? r.content[0] : undefined;
  return typeof first === "object" && first !== null && "text" in first && typeof first.text === "string" ? first.text : "";
};

describe("unknown arguments (toolsreview.22, AC-02)", () => {
  it("an old optional name is refused, naming it, and changes nothing", async () => {
    const client = await connect();
    await client.callTool({ name: "create_project", arguments: { name: "Strict" } });
    for (const [name, args, key] of [
      ["set_opening", { opening: "x/d0", toCeiling: true }, "toCeiling"],
      ["add_window", { wall: "x/w0", offset: 1, toCeiling: true }, "toCeiling"],
      ["add_roof_window", { centre: { x: 1, y: 1 }, type: "balcony" }, "type"],
      ["set_roof_window", { roofWindow: "x/r0", window: "x/r0" }, "window"],
      ["get_drawing", { regoin: {} }, "regoin"],
    ] as const) {
      const r = await client.callTool({ name, arguments: args });
      expect(r.isError, name).toBe(true);
      expect(text(r), name).toContain(key);
    }
  });

  it("tools/list says no other property is taken", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    for (const t of tools) expect(t.inputSchema.additionalProperties, t.name).toBe(false);
  });
});
