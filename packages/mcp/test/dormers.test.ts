import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// Dormers in Claude's tools (dormers.13, AC-14): add_dormer takes a centre over a slope, which picks the slope and
// centres the dormer there along its eave; set_dormer changes one; delete removes it; get_drawing lists them under the
// roof with the slope named as `falls` is; refusals are the words a person sees.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { dormer?: string } };
const summary = (r: Reply): Edited => replyJson(r);

/** An 8 × 6 m outer box (0 to 8, 0 to 6) under a gable at eave 0.80 and 45°, falling toward −y and +y. */
async function attic(): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Attic" }));
  summary(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 7.8, depth: 5.8 }));
  summary(await tools.setCeiling({ shape: "gable", height: 0.8, pitch: 45 }));
  return tools;
}

describe("add_dormer", () => {
  it("at a point over the lower slope adds one centred there along the eave; get_drawing lists it with its depth", async () => {
    const tools = await attic();
    const s = summary(await tools.addDormer({ centre: { x: 4, y: 1 }, width: 2, height: 2.2 }));
    expect(s.result.dormer).toMatch(/\/m0$/);
    expect(s.roof?.dormers).toEqual([{ id: s.result.dormer, slope: "lower", from: 3, to: 5, height: 2.2, pitch: 5, depth: 1.534 }]);
  });

  it("with no width or height takes 1.60 m and the default front", async () => {
    const tools = await attic();
    const s = summary(await tools.addDormer({ centre: { x: 2, y: 5 } }));
    expect(s.roof?.dormers?.[0]).toMatchObject({ slope: "upper", from: 1.2, to: 2.8, height: 2.2, pitch: 5 });
  });

  it("refusals read as in the editor", async () => {
    const tools = await attic();
    const low = await tools.addDormer({ centre: { x: 4, y: 1 }, height: 1 });
    expect(low.isError).toBe(true);
    expect(low.text).toContain("A dormer's front is at least 0.30 m above the eaves");
    summary(await tools.setCeiling({ shape: "flat", height: 2.5 }));
    const flat = await tools.addDormer({ centre: { x: 4, y: 1 } });
    expect(flat.isError).toBe(true);
    expect(flat.text).toContain("A dormer sits in a sloped roof");
  });
});

describe("set_dormer and delete", () => {
  it("set_dormer changes the height and moves it along its eave; delete removes it", async () => {
    const tools = await attic();
    const id = summary(await tools.addDormer({ centre: { x: 4, y: 1 }, width: 2, height: 2.2 })).result.dormer ?? "";
    const raised = summary(await tools.setDormer({ dormer: id, height: 2.4, centre: { x: 5, y: 0.3 } }));
    expect(raised.roof?.dormers?.[0]).toMatchObject({ from: 4, to: 6, height: 2.4 });
    const gone = summary(await tools.delete({ ids: [id] }));
    expect(gone.roof?.dormers).toBeUndefined();
  });

  it("delete takes the window in its front and says so (dormers.08)", async () => {
    const tools = await attic();
    const s = summary(await tools.addDormer({ centre: { x: 4, y: 1 }, width: 2, height: 2.2 }));
    const wall = s.walls.find((w) => w.from[1] === 0.1 && w.to[1] === 0.1);
    if (!wall) throw new Error("no eave wall");
    const offset = Math.abs(3.4 - wall.from[0]) - (wall.from[0] > wall.to[0] ? 1.2 : 0); // x 3.4 to 4.6
    expect((await tools.addWindow({ wall: wall.id, offset, width: 1.2, sill: 0.9, height: 1.2 })).isError).toBe(false);
    const gone = replyJson<DrawingSummary & { result: { note?: string } }>(await tools.delete({ ids: [s.result.dormer ?? ""] }));
    expect(gone.result.note).toBe("Deleted the dormer and 1 window.");
    expect(gone.walls.find((w) => w.id === wall.id)?.openings).toBeUndefined();
  });

  it("set_dormer on an unknown id is refused", async () => {
    const tools = await attic();
    const r = await tools.setDormer({ dormer: "nope", height: 2.4 });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("No dormer has the id nope");
  });
});
