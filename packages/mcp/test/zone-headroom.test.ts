import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// The roof in get_drawing (headuse.02, AC-01): a use zone under too little headroom is listed blocked `by: "roof"`, through
// Claude's own tools across the wire. A 6 × 4 m room under a shed falling −y at 30° from 1.20 m: the 2.00 m line at y 1.39.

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

describe("get_drawing and the roof", () => {
  it("lists a sofa's front zone blocked by the roof; moved inside the 2.00 m line, it is gone (AC-01)", async () => {
    const tools = await attic();
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "sofa", centre: { x: 3, y: 1.9 } }));
    const id = placed.result.object ?? "";
    expect(placed.layouts[0]?.blocked).toEqual([{ zone: `Sofa (${id}) front zone`, by: "roof" }]);
    const moved = summary(await tools.moveObject({ layout: "s0", object: id, centre: { x: 3, y: 3.3 } }));
    expect(moved.layouts[0]?.blocked).toEqual([]);
  });
});
