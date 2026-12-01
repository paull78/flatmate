import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../src/server";
import type { EditorSession } from "../src/session";
import { createTools, type Reply } from "../src/tools";
import { TestServer, withListings } from "./harness";

// Lights and fans over MCP (lights step 04, 07; AC-09): place_object takes a light's kind and preset, and get_drawing
// lists it with its sizes and its "ceiling" elevation.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});
type Placed = DrawingSummary & { result: { object?: string } };
const parsed = (r: Reply): Placed => {
  expect(r.isError, r.text).toBe(false);
  return JSON.parse(r.text);
};

describe("a ceiling light through place_object", () => {
  it("a Flush light is placed and listed at 0.35 × 0.35, 0.12 high, hung from the ceiling", async () => {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    parsed(await tools.createProject({ name: "Lights" }));
    parsed(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 3, depth: 3 }));
    const placed = parsed(await tools.placeObject({ layout: "s0", kind: "ceilingLight", preset: "Flush", centre: { x: 1.5, y: 1.5 } }));
    const id = placed.result.object ?? "";
    const light = placed.objects.find((o) => o.id === id);
    expect(light?.kind).toBe("ceilingLight");
    expect(light?.sizes.standard).toEqual({ width: 0.35, depth: 0.35, height: 0.12, elevation: "ceiling" });
  });
});

describe("a linear pendant through place_object (lightlook step 01, AC-02)", () => {
  it("takes 150 × 10 for the 1.50 m one", async () => {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    parsed(await tools.createProject({ name: "Linear" }));
    parsed(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 3, depth: 3 }));
    const placed = parsed(await tools.placeObject({ layout: "s0", kind: "linearPendant", preset: "150 × 10", centre: { x: 1.5, y: 1.5 } }));
    const light = placed.objects.find((o) => o.id === (placed.result.object ?? ""));
    expect(light?.sizes.standard).toEqual({ width: 1.5, depth: 0.1, height: 0.8, elevation: "ceiling" });
  });
});

describe("a ceiling fan through place_object (AC-09)", () => {
  async function lowRoom() {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    parsed(await tools.createProject({ name: "Fans" }));
    parsed(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 4 }));
    parsed(await tools.setCeiling({ height: 2.4 }));
    return tools;
  }

  it("a Standard fan under a 2.40 m ceiling is refused with the fan rule's sentence, and nothing changes", async () => {
    const tools = await lowRoom();
    const r = await tools.placeObject({ layout: "s0", kind: "ceilingFan", preset: "Standard", centre: { x: 2, y: 2 } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("blades need 2.10 m above the floor");
    expect(r.text).toContain("Low profile fits");
    const drawing = parsed(await tools.getDrawing({}));
    expect(drawing.objects.filter((o) => o.kind === "ceilingFan")).toHaveLength(0);
  });

  it("a Low profile fan is placed and listed 0.25 high, hung from the ceiling", async () => {
    const tools = await lowRoom();
    const placed = parsed(await tools.placeObject({ layout: "s0", kind: "ceilingFan", preset: "Low profile", centre: { x: 2, y: 2 } }));
    const fan = placed.objects.find((o) => o.id === placed.result.object);
    expect(fan?.sizes.standard).toEqual({ width: 1.32, depth: 1.32, height: 0.25, elevation: "ceiling" });
  });

  it("place_object's description names the fan rule", async () => {
    const session = new TestServer().join("Claude").session;
    sessions.push(session);
    const mcp = createMcpServer(withListings(createTools(session)));
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0.0.0" });
    await Promise.all([mcp.connect(serverSide), client.connect(clientSide)]);
    const { tools } = await client.listTools();
    await client.close();
    await mcp.close();
    const text = tools.find((t) => t.name === "place_object")?.description ?? "";
    expect(text).toContain("ceilingFan's blades must be 2.10 m above what it stands on");
  });
});
