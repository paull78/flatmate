import { afterEach, describe, expect, it } from "vitest";
import { STRUCTURE_DEFAULTS } from "@fm/domain";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools } from "../src/tools";
import { TestServer, summaryOf, withListings } from "./harness";

// set_ceiling's structure (rafters.06; AC-08): set over the roof's values or the defaults, false to remove, listed by
// get_drawing's roof only when on, refused with the domain's reason, and sent with other roof values as one edit.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});
async function cabin(): Promise<DrawingTools> {
  const claude = new TestServer().join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  await tools.createProject({ name: "Cabin" });
  await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 3 });
  return tools;
}

describe("set_ceiling's structure", () => {
  it("sets it with the defaults filling the rest, lists it, changes one value, and false removes it", async () => {
    const tools = await cabin();
    const plain = summaryOf(await tools.setCeiling({ preset: "smallGable" })).roof;
    expect(plain).not.toHaveProperty("structure");
    const on = summaryOf(await tools.setCeiling({ structure: { purlins: 2, rafterDepth: 0.2 } })).roof;
    expect(on?.structure).toEqual({ ...STRUCTURE_DEFAULTS, purlins: 2, rafterDepth: 0.2 });
    expect(Object.keys(on ?? {}).filter((k) => k !== "structure")).toEqual(Object.keys(plain ?? {}));
    const dark = summaryOf(await tools.setCeiling({ structure: { colour: "dark" } })).roof;
    expect(dark?.structure).toEqual({ ...STRUCTURE_DEFAULTS, purlins: 2, colour: "dark", rafterDepth: 0.2 });
    expect(summaryOf(await tools.setCeiling({ structure: false })).roof).toEqual(plain);
  });

  it("a value out of range is refused with the domain's reason", async () => {
    const tools = await cabin();
    await tools.setCeiling({ preset: "smallGable" });
    const r = await tools.setCeiling({ structure: { spacing: 2 } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("Rafter spacing must be between 0.30 and 1.20 m");
    const flat = await (await cabin()).setCeiling({ structure: {} });
    expect(flat.text).toContain("A flat ceiling has no roof");
  });

  it("with a shape and a pitch in the same call, sets both as one edit", async () => {
    const tools = await cabin();
    const s = summaryOf(await tools.setCeiling({ shape: "gable", height: 2.3, pitch: 30, structure: { purlins: 0 } })).roof;
    expect(s).toMatchObject({ shape: "gable", pitch: 30, structure: { ...STRUCTURE_DEFAULTS, purlins: 0 } });
  });
});
