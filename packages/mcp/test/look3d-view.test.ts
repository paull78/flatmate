import { afterEach, describe, expect, it } from "vitest";
import type { EditorSession } from "../src/session";
import { createTools, type Reply } from "../src/tools";
import { TestServer, withListings } from "./harness";
import { pngSize } from "./pictures";

// look's centre, zoom and lofts through the tool (camera3d.11, .50, step 09, AC-08): passed to the editor's lookScene3d,
// its refusals and caption returned as they are; 3D only.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

async function room() {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  const ok = (r: Reply): void => expect(r.isError, r.text).toBe(false);
  ok(await tools.createProject({ name: "Studio" }));
  ok(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 6, depth: 4 }));
  return tools;
}

describe("look in 3D with centre, zoom and lofts (AC-08)", () => {
  it("draws turning round a point at a zoom, and says so", async () => {
    const tools = await room();
    const r = await tools.look({ view: "3d", centre: { x: 2, y: 1.5 }, zoom: 1.5 });
    expect("png" in r && pngSize(r.png).width).toBeGreaterThan(0);
    expect(r.text).toMatch(/turning round \(2\.00, 1\.50\), zoom 1\.5/);
  });

  it("returns the editor's refusals: a point outside the house, a zoom past the stop", async () => {
    const tools = await room();
    expect(await tools.look({ view: "3d", centre: { x: 30, y: 1 } })).toMatchObject({ isError: true, text: expect.stringMatching(/^The point is outside the house: x -0\.10 to 6\.10, y -0\.10 to 4\.10$/) });
    expect(await tools.look({ view: "3d", centre: { x: 0.5, y: 0.5 }, zoom: 40 })).toMatchObject({ isError: true, text: expect.stringMatching(/^The closest zoom at that point is \d+\.\d$/) });
  });

  it("hides the lofts with lofts: false, and says so", async () => {
    const tools = await room();
    const r = await tools.look({ view: "3d", lofts: false });
    expect(r.isError).toBe(false);
    expect(r.text).toMatch(/the lofts hidden/);
  });

  it("refuses centre, zoom and lofts outside the 3D view", async () => {
    const tools = await room();
    for (const extra of [{ centre: { x: 1, y: 1 } }, { zoom: 2 }, { lofts: false }]) {
      expect(await tools.look({ view: "plan", ...extra })).toEqual({ text: "centre, zoom and lofts apply to the 3D view only", isError: true });
    }
  });
});
