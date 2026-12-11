import { afterEach, describe, expect, it } from "vitest";
import type { Listing as DrawingSummary } from "./harness";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { createInMemoryRepository, SAMPLES, seedProject } from "@fm/server";
import { TestServer, withListings, replyJson } from "./harness";

// A piece that fits lower in Claude's tools (fitlower.02, AC-05): place_object lands a hung piece whose default
// elevation doesn't fit at the highest elevation that does, keeping its height, as the Object tool's ghost does, and
// says so in its reply. A 4 × 5 room at (0, 0): inner faces at x 0.1 and 3.9, y 0.1 and 4.9.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { object?: string; elevation?: number } };
const summary = (r: Reply): Edited => replyJson(r);
const ON_WALL = { x: 2, y: 4.84 }; // a wall light's back on the north wall

async function room(ceiling: number): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Low" }));
  summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 5 }));
  summary(await tools.setCeiling({ height: ceiling }));
  return tools;
}

describe("place_object drops a hung piece to fit", () => {
  it("under a 1.75 ceiling a wall light hangs at 1.53, keeping 0.22, and the reply says 1.53", async () => {
    const tools = await room(1.75);
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "wallLight", centre: ON_WALL }));
    expect(placed.result.elevation).toBe(1.53);
    const light = placed.objects.find((o) => o.id === placed.result.object);
    expect(light?.sizes).toEqual({ standard: { width: 0.12, depth: 0.12, height: 0.22, elevation: 1.53 } });
  });

  it("where its default fits, no elevation in the reply", async () => {
    const tools = await room(2.5);
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "wallLight", centre: ON_WALL }));
    expect(placed.result.elevation).toBeUndefined();
    expect(placed.objects[0]?.sizes).toEqual({ standard: { width: 0.12, depth: 0.12, height: 0.22, elevation: 1.7 } });
  });

  it("with a height given, nothing drops: refused as today", async () => {
    const tools = await room(1.75);
    const refused = await tools.placeObject({ layout: "s0", kind: "wallLight", centre: ON_WALL, height: 0.2 });
    expect(refused.isError).toBe(true);
  });
});

// dropclear AC-03: on the Tree house's loft, over the bed's head, Claude's wall light drops under the end rafter too,
// to 1.353 as the Object tool's ghost does (the domain's test holds that 1.354 meets the rafter).
describe("place_object drops a hung piece under the roof's members", () => {
  it("on the Tree house loft over the bed's head: 1.353, not the roof's 1.53", async () => {
    const sample = SAMPLES.find((s) => s.name === "Tree house");
    if (!sample) throw new Error("no Tree house");
    const repository = createInMemoryRepository();
    const meta = await seedProject(repository, sample.name, sample.steps(), sample.prefix);
    const claude = new TestServer(repository).join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    const opened = summary(await tools.openProject({ id: meta.id }));
    const light = opened.objects.find((o) => o.kind === "wallLight");
    const place = light?.placements["s0"];
    if (!light || !place) throw new Error("no wall light");
    summary(await tools.delete({ ids: [light.id], layout: "s0" }));
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "wallLight", centre: { x: place.centre[0] ?? 0, y: place.centre[1] ?? 0 }, rotation: place.rotation, on: place.on ?? undefined }));
    expect(placed.result.elevation).toBe(1.353);
    expect(placed.objects.find((o) => o.id === placed.result.object)?.sizes).toEqual({ standard: { width: 0.12, depth: 0.12, height: 0.22, elevation: 1.353 } });
  });
});
