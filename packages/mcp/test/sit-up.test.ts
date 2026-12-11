import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// A bed's sit-up room in get_drawing (headuse.03, AC-03): blocked by the roof, it is listed as "<piece> sit-up room"
// with `by: "roof"`, through Claude's own tools. A 6 × 4 m room under a shed falling −y at 30° from 1.20 m.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Placed = DrawingSummary & { result: { object?: string } };
const summary = (r: Reply): Placed => replyJson(r);

async function attic(): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Attic" }));
  summary(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth: 3.8 }));
  summary(await tools.setCeiling({ shape: "shed", pitch: 30, height: 1.2 }));
  return tools;
}

describe("get_drawing and sit-up room", () => {
  it("names a bed's sit-up room blocked by the roof; turned to face the eave, it is gone (AC-03)", async () => {
    const tools = await attic();
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "bed", centre: { x: 3, y: 1.4 }, rotation: 180 }));
    const id = placed.result.object ?? "";
    expect(placed.layouts[0]?.blocked).toContainEqual({ zone: `Bed (${id}) sit-up room`, by: "roof" });
    const turned = summary(await tools.moveObject({ layout: "s0", object: id, centre: { x: 3, y: 2.6 }, rotation: 0 }));
    expect(turned.layouts[0]?.blocked.filter((b) => b.zone.includes("sit-up"))).toEqual([]);
  });
});
