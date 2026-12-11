import { afterEach, describe, expect, it } from "vitest";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools } from "../src/tools";
import { TestServer, withListings, summaryOf } from "./harness";

// The roof for Claude (roofs.14; AC-01, AC-11): set_ceiling with a preset, with the stored values or with a high side,
// never a pitch and a high side together; get_drawing lists the roof. A 6.00 × 2.55 m outer box.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

async function house(depth = 2.35): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summaryOf(await tools.createProject({ name: "Roof" }));
  summaryOf(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth }));
  return tools;
}

describe("set_ceiling with a roof", () => {
  it("a preset sets a tiny house shed, and get_drawing lists it (AC-01)", async () => {
    const tools = await house();
    const s = summaryOf(await tools.setCeiling({ preset: "tinyShed" }));
    expect(s.ceiling).toBe(2.75);
    expect(s.roof).toEqual({ shape: "shed", falls: "lower", lowSide: 2.75, pitch: 10, highSide: 3.2, overhang: 0.3 });
  });

  it("the aFrame preset gives an eave-0 gable at 60°, ridge 3.46 over a 6 × 4 box (AC-13)", async () => {
    const tools = await house(3.8); // an outer box of 0..6 × 0..4
    const s = summaryOf(await tools.setCeiling({ preset: "aFrame" }));
    expect(s.roof).toMatchObject({ shape: "gable", falls: "lower", lowSide: 0, pitch: 60 });
    expect(s.roof?.highSide).toBeCloseTo(3.464, 3); // the summary rounds to 3 decimals
  });

  it("takes the shape, direction, low side and a high side, and solves the pitch", async () => {
    const tools = await house();
    const s = summaryOf(await tools.setCeiling({ shape: "gable", falls: "left", height: 2.3, highSide: 3.4 }));
    expect(s.roof).toMatchObject({ shape: "gable", falls: "left", lowSide: 2.3, highSide: 3.4 });
    expect(s.roof?.pitch).toBeCloseTo(20.1, 1); // falling left and right: the ridge along y, over half the 6.00 m
  });

  it("refuses a pitch and a high side together, plainly", async () => {
    const tools = await house();
    const r = await tools.setCeiling({ shape: "shed", pitch: 12, highSide: 3.4 });
    expect(r).toMatchObject({ isError: true, text: "Give the pitch or the high side, not both" });
  });

  it("a flat drawing lists no roof", async () => {
    const tools = await house();
    const s = summaryOf(await tools.setCeiling({ height: 2.4 }));
    expect([s.ceiling, s.roof]).toEqual([2.4, undefined]);
  });

  it("an eave of 0 is accepted; a lower ridge under 1.00 m and Flat without a height get the domain's sentences (attic.22)", async () => {
    const tools = await house();
    const s = summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45 }));
    expect(s.roof).toMatchObject({ lowSide: 0, pitch: 45 });
    expect(await tools.setCeiling({ highSide: 0.8 })).toMatchObject({ isError: true, text: "The roof's ridge would be 0.80 m; it must be at least 1.00 m" });
    expect(await tools.setCeiling({ shape: "flat" })).toMatchObject({ isError: true, text: "A flat ceiling is at least 1.00 m: raise the eaves first" });
    expect(summaryOf(await tools.setCeiling({ shape: "flat", height: 2.4 })).ceiling).toBe(2.4);
  });
});

describe("the area above 1.50 m (attic.12; AC-06)", () => {
  it("get_drawing lists a low-eave room's area above 1.50 m (AC-06)", async () => {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summaryOf(await tools.createProject({ name: "Attic" }));
    summaryOf(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 7.8, depth: 5.8 })); // an outer box of 0..8 × 0..6
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45 }));
    const s = summaryOf(await tools.getDrawing({}));
    expect(s.rooms[0]?.area).toBe(42.56);
    expect(s.rooms[0]?.areaAbove150).toBe(22.8);
  });
});

describe("set_ceiling with a height alone (attic.07, .23)", () => {
  async function project(): Promise<DrawingTools> {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summaryOf(await tools.createProject({ name: "Attic" }));
    return tools;
  }

  it("a height alone keeps the high side and solves the pitch (AC-03)", async () => {
    const tools = await project();
    summaryOf(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth: 3.8 })); // a 6.00 × 4.00 m outer box
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 2.3, highSide: 3.7 }));
    expect(summaryOf(await tools.setCeiling({ height: 0.3 })).roof).toMatchObject({ lowSide: 0.3, pitch: 59.5, highSide: 3.7 });
    expect(await tools.setCeiling({ height: 0.2 })).toMatchObject({ isError: true, text: "The pitch would be 60.3°; it must be between 1° and 60°" });
  });

  it("with no walls a height keeps the pitch and a high side is refused (AC-03)", async () => {
    const tools = await project();
    summaryOf(await tools.setCeiling({ shape: "gable", height: 2.3, pitch: 35 }));
    expect(summaryOf(await tools.setCeiling({ height: 0.3 })).roof?.pitch).toBe(35);
    expect(await tools.setCeiling({ highSide: 3.7 })).toMatchObject({ isError: true, text: "Draw the walls first: the ridge is measured over them" });
  });
});

describe("set_ceiling ends (attic.24, .32)", () => {
  /** A room drawn from (0.1, 0.1): width 5.8 by depth 3.8 is an outer box of 0..6 × 0..4. */
  async function room(width = 5.8, depth = 3.8): Promise<DrawingTools> {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summaryOf(await tools.createProject({ name: "Hips" }));
    summaryOf(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width, depth }));
    return tools;
  }

  it("ends left sets a hip on the left, and get_drawing reports it (AC-04, AC-13)", async () => {
    const tools = await room();
    expect(summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45, ends: "left" })).roof).toMatchObject({ ends: "left", highSide: 2 });
    expect(summaryOf(await tools.getDrawing({})).roof).toMatchObject({ ends: "left" });
    expect(summaryOf(await tools.setCeiling({ ends: "both" })).roof).toMatchObject({ ends: "both" });
    expect(summaryOf(await tools.setCeiling({ ends: "none" })).roof).toMatchObject({ ends: "none" });
  });

  it("ends on a ridge along x refuses upper, plainly (AC-13)", async () => {
    const tools = await room();
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45 }));
    expect(await tools.setCeiling({ ends: "upper" })).toMatchObject({ isError: true, text: "This ridge's ends are left and right" });
  });

  it("a first gable on a tall box takes its ends by lower and upper", async () => {
    const tools = await room(3.8, 5.8); // a 4 × 6 box: the ridge along y
    expect(await tools.setCeiling({ shape: "gable", ends: "left" })).toMatchObject({ isError: true, text: "This ridge's ends are lower and upper" });
    expect(summaryOf(await tools.setCeiling({ shape: "gable", ends: "lower" })).roof).toMatchObject({ ends: "lower" });
  });

  it("ends on a shed or flat roof is refused; the hip comes back with the gable (AC-13)", async () => {
    const tools = await room();
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45, ends: "left" }));
    const shed = summaryOf(await tools.setCeiling({ shape: "shed" })).roof;
    expect(shed?.shape).toBe("shed");
    expect(shed).not.toHaveProperty("ends");
    expect(await tools.setCeiling({ ends: "none" })).toMatchObject({ isError: true, text: "Only a gable has hipped ends" });
    expect(await tools.setCeiling({ shape: "flat", height: 2.4, ends: "none" })).toMatchObject({ isError: true, text: "Only a gable has hipped ends" });
    expect(summaryOf(await tools.setCeiling({ shape: "gable" })).roof).toMatchObject({ ends: "left" });
    expect(await tools.setCeiling({ shape: "shed", ends: "left" })).toMatchObject({ isError: true, text: "Only a gable has hipped ends" });
  });

  it("ends with a ridge is solved for the hipped roof", async () => {
    const tools = await room();
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "left", height: 0, pitch: 45 }));
    const roof = summaryOf(await tools.setCeiling({ ends: "both", highSide: 3 })).roof;
    expect(roof).toMatchObject({ ends: "both", highSide: 3 });
    expect(roof?.pitch).toBeCloseTo(56.3, 1);
  });

  it("an eave given with ends keeps the pitch, as the domain does (attic.23)", async () => {
    const tools = await room();
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 2.3, highSide: 3.7 }));
    const pitch = summaryOf(await tools.getDrawing({})).roof?.pitch;
    expect(summaryOf(await tools.setCeiling({ height: 0.2, ends: "left" })).roof).toMatchObject({ lowSide: 0.2, pitch, ends: "left" }); // alone, 0.2 would be refused at 60.3°
  });

  it("a preset sets gables (AC-13)", async () => {
    const tools = await room();
    summaryOf(await tools.setCeiling({ shape: "gable", falls: "lower", height: 0, pitch: 45, ends: "both" }));
    expect(summaryOf(await tools.setCeiling({ preset: "tinyGable" })).roof).toMatchObject({ ends: "none" });
  });

  it("aFrame gives eave 0, 60° and gables", async () => {
    const tools = await room();
    expect(summaryOf(await tools.setCeiling({ preset: "aFrame" })).roof).toMatchObject({ shape: "gable", lowSide: 0, pitch: 60, ends: "none" });
  });
});
