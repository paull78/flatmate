import { describe, expect, it } from "vitest";
import { emptyDocument, execute, unwrap, wallFrame, type Command, type Document } from "@fm/domain";
import { view3dFrame } from "../../src/view3d-state";
import { camera3d, shellBounds, type Bounds3, type Camera3dView } from "../../src/view3d/camera3d";
import { hiddenWalls } from "../../src/view3d/hidden";
import { roomDoc, studioDoc, withCommands } from "../builders";
import { FakeShell } from "../fake-shell";

// The cutaway by the eye (camera3d.10, .22, step 05): a wall with a room on one side only is hidden while the eye lies on
// the outer side of its outer face; the orthographic camera reads the yaw's plan direction, today's rule exactly.

const ok = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const wall = (opId: string, a: [number, number], b: [number, number]): Command => ({ type: "addWall", opId, from: { at: { x: a[0], y: a[1] } }, to: { at: { x: b[0], y: b[1] } } });
const ring = (points: [number, number][]): Document => points.reduce((d, p, i) => ok(d, wall(`w${i}`, p, points[(i + 1) % points.length] ?? p)), emptyDocument());
const L = (): Document => ring([[0, 0], [6, 0], [6, 2], [3, 2], [3, 4], [0, 4]]);
const boundsOf = (doc: Document): Bounds3 => {
  const b = shellBounds(doc);
  if (!b) throw new Error("no walls");
  return b;
};
const view = (yaw: number, tilt: number, projection: Camera3dView["projection"], pivot: { x: number; y: number } | null = null, zoom = 1): Camera3dView => ({ yaw, tilt, pivot, zoom, projection });
/** The wall whose frame runs from `a`, by its start point: ids are per drawing. */
const wallFrom = (doc: Document, a: [number, number]): string => {
  const id = Object.keys(doc.walls).find((w) => {
    const f = wallFrame(doc, w);
    return f !== null && Math.hypot(f.a.x - a[0], f.a.y - a[1]) < 1e-9;
  });
  if (!id) throw new Error(`no wall from ${a.join(", ")}`);
  return id;
};

describe("hiddenWalls with a camera", () => {
  it("orthographic hides today's walls at every yaw and tilt, 90 included (AC-07)", () => {
    for (const doc of [roomDoc(), L(), studioDoc()]) {
      const b = boundsOf(doc);
      for (let yaw = 0; yaw < 360; yaw += 5) {
        for (const tilt of [10, 35, 90]) {
          expect([...hiddenWalls(doc, camera3d(b, view(yaw, tilt, "orthographic")))].sort(), `yaw ${yaw} tilt ${tilt}`).toEqual([...hiddenWalls(doc, yaw)].sort());
        }
      }
    }
  });

  it("perspective hides a wall whose outer face the eye sees: from the east, the east wall", () => {
    const doc = roomDoc();
    const cam = camera3d(boundsOf(doc), view(0, 35, "perspective"));
    expect([...hiddenWalls(doc, cam)]).toEqual([wallFrom(doc, [6, 0])]);
  });

  it("straight down over the house, the eye lies inside every wall's plane: none is hidden", () => {
    for (const doc of [roomDoc(), studioDoc()]) {
      for (const yaw of [0, 45, 225, 300]) expect(hiddenWalls(doc, camera3d(boundsOf(doc), view(yaw, 90, "perspective"))).size).toBe(0);
    }
  });

  it("a panned eye hides the notch's wall it sees from outside, which the yaw rule keeps (AC-07)", () => {
    // The L's notch wall from (6, 2) to (3, 2) faces north into the notch. Turning round a pivot in the west wing's north,
    // seen from a little south of west, the eye stays north of that wall's plane: it sees the wall's outer face.
    const doc = L();
    const notch = wallFrom(doc, [6, 2]);
    const cam = camera3d(boundsOf(doc), view(185, 35, "perspective", { x: 1, y: 3.5 }, 1));
    expect(hiddenWalls(doc, 185).has(notch)).toBe(false);
    expect(hiddenWalls(doc, cam).has(notch)).toBe(true);
  });

  it("a wall seen exactly edge on stays", () => {
    // The pivot on the north wall's outer face, straight down: the eye lies in that face's plane.
    const doc = roomDoc();
    const north = wallFrom(doc, [6, 4]);
    const cam = camera3d(boundsOf(doc), view(270, 90, "perspective", { x: 3, y: 4.1 }, 1));
    expect(hiddenWalls(doc, cam).has(north)).toBe(false);
  });

  it("the hiding eye is the drawn camera's: with surroundings, the panel hides by the frame's own camera", () => {
    const s = FakeShell.withDocument(withCommands(studioDoc(), { type: "setProjectField", key: "surroundings", value: "wheels" }));
    s.key("3");
    // Straight down, where the eye's rule (none hidden) and the yaw's (two hidden) differ.
    s.state = { ...s.state, view3d: { ...s.state.view3d, yaw: 300, tilt: 90, pivot: { x: 5.5, y: 1.2 }, zoom: 1.6 } };
    const f = view3dFrame(s.state);
    if (f === null) throw new Error("the 3D view should be open");
    expect(f.scene.bounds.pull).toBe(0.88); // the framed box, not the shell's
    expect(hiddenWalls(s.doc(), 300).size).toBeGreaterThan(0);
    expect([...f.scene.hidden].sort()).toEqual([...hiddenWalls(s.doc(), camera3d(f.scene.bounds, f.view))].sort());
  });
});
