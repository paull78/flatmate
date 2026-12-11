import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server";
import { createTools } from "../src/tools";
import { TestServer } from "./harness";

// Descriptions match schemas (toolsreview AC-05, toolsreview.05): a tool's description names every argument its schema
// takes, so the two can't drift apart as copies did; "what's left out stays" is the one phrase for a field not given.

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

type Listed = { name: string; description?: string | undefined; inputSchema: { properties?: Record<string, { description?: string }> | undefined } };

async function listed(): Promise<Listed[]> {
  const session = new TestServer().join("Claude").session;
  const mcp = createMcpServer(createTools(session));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([mcp.connect(serverSide), client.connect(clientSide)]);
  cleanups.push(async () => {
    await client.close();
    await mcp.close();
    session.close();
  });
  return (await client.listTools()).tools;
}

describe("descriptions match schemas (toolsreview AC-05)", () => {
  it("every description names every argument of its schema", async () => {
    const unnamed = (await listed()).flatMap((t) =>
      Object.keys(t.inputSchema.properties ?? {})
        .filter((k) => !new RegExp(`\\b${k}\\b`).test(t.description ?? ""))
        .map((k) => `${t.name}.${k}`),
    );
    expect(unnamed).toEqual([]);
  });

  it("one phrase for what's left out: no description says it another way", async () => {
    const OTHER_WAYS = [/is left out stays/, /isn't given/, /not given/i, /left out is kept/, /omitted/, /left out kept/];
    const said = (await listed()).flatMap((t) => [t.description ?? "", ...Object.values(t.inputSchema.properties ?? {}).map((p) => p.description ?? "")].map((d) => [t.name, d] as const));
    const found = said.flatMap(([name, d]) => OTHER_WAYS.filter((w) => w.test(d)).map((w) => `${name}: ${w.source}`));
    expect(found).toEqual([]);
  });

  it("place_object and add_stair say a low stair's handrails start as none; delete names roof windows and dormers", async () => {
    const tools = await listed();
    const description = (name: string): string => tools.find((t) => t.name === name)?.description ?? "";
    for (const name of ["place_object", "add_stair"]) expect(description(name), name).toMatch(/none on a stair rising 0\.76 m or less/);
    expect(description("delete")).toMatch(/roof window/);
    expect(description("delete")).toMatch(/dormer/);
    for (const key of ["roof", "ceiling", "outside"]) expect(description("get_drawing"), key).toMatch(new RegExp(`\\b${key}\\b`));
  });
});
