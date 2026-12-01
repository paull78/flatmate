import { describe, expect, it } from "vitest";
import { emptyDocument, execute, motifDefaults, rectangleRoom, unwrap, type Command, type Document, type Finish } from "@fm/domain";
import { capFaces } from "../../src/view3d/cap-faces";
import { faces3d } from "../../src/view3d/faces";
import { view3dItems } from "../../src/view3d/items";
import { jointCaps } from "../../src/view3d/joint-caps";
import { prism } from "../../src/view3d/prism";
import { sceneFaces } from "../../src/view3d/scene-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3, WallItem } from "../../src/view3d/types";
import { wallBetween } from "../builders";

// A joint cap in its wall's finish (spec capfinish, AC-02, AC-03, AC-05): the cap face lying in its owner wall's long
// side shows what that side shows at the same heights; its other faces and its top stay plain.
//
// The studio's T (studio.05, .10): a 7 × 2.5 shell under 3.05, a 2.03 partition across at x 1.5. The south T's cap is
// the triangle (1.4, 0.1)–(1.5, 0)–(1.6, 0.1) from 2.03 to 3.05; its face between the tips lies in y = 0.1, the plane
// of the halves' inside faces.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
function partitioned(): Document {
  const shell = run(emptyDocument(), ...rectangleRoom({ x: 0, y: 0 }, 7, 2.5, "s"), { type: "setCeiling", height: 3.05 });
  const doc = run(shell, { type: "addWall", opId: "part", from: { at: { x: 1.5, y: 0 } }, to: { at: { x: 1.5, y: 2.5 } } });
  return run(doc, { type: "setWallTop", wallId: wallBetween(doc, { x: 1.5, y: 0 }, { x: 1.5, y: 2.5 }), top: 2.03 });
}

const SAGE: Finish = { ...motifDefaults("plain"), colour: "#a8b59a" };
const NAVY: Finish = { ...motifDefaults("plain"), colour: "#2f3e57" };
const CLAY: Finish = { ...motifDefaults("plain"), colour: "#b5651d" };
const EPS = 1e-9;

const west = (doc: Document) => wallBetween(doc, { x: 0, y: 0 }, { x: 1.5, y: 0 });
const east = (doc: Document) => wallBetween(doc, { x: 1.5, y: 0 }, { x: 7, y: 0 });
/** Both sides of a wall in `finish`, with a lower band in `lower` to `height` when given. */
const sides = (wallId: string, finish: Finish, lower: Finish | null = null, height?: number): Command[] =>
  (["left", "right"] as const).map((side) => ({ type: "setWallSide", wallId, side, finish, lower, ...(height === undefined ? {} : { height }) }));
/** The studio with both south halves in `finish` (and `lower` to `height`), or the west and east halves apart. */
const finished = (westFinish: Finish, eastFinish = westFinish, lower: Finish | null = null, height?: number): Document => {
  const doc = partitioned();
  return run(doc, ...sides(west(doc), westFinish, lower, height), ...sides(east(doc), eastFinish, lower, height));
};

const items = (doc: Document, finishes = true) => view3dItems(doc, "s0", null, new Set(), finishes);
const wallItem = (doc: Document, wallId: string): WallItem => {
  const item = items(doc).find((i): i is WallItem => i.item === "wall" && i.wall === wallId);
  if (!item) throw new Error(`no wall ${wallId}`);
  return item;
};
/** The south T's cap owner: the wall whose cap has the joint (1.5, 0) in its ring. */
const southOwner = (doc: Document): string => {
  const owner = [...jointCaps(doc)].find(([, caps]) => caps.some((c) => c.ring.some((p) => Math.abs(p.x - 1.5) < EPS && Math.abs(p.y) < EPS)))?.[0];
  if (!owner) throw new Error("no south cap");
  return owner;
};
const allFaces = (doc: Document): Face3d[] => items(doc).flatMap((i) => faces3d(i));
const inPlane = (f: Face3d, y: number): boolean => f.points.every((p) => Math.abs(p.y - y) < EPS);
const within = (f: Face3d, x0: number, x1: number): boolean => f.points.every((p) => p.x > x0 - EPS && p.x < x1 + EPS);
/** The cap's faces in the halves' inside plane: x 1.4–1.6 at y 0.1. */
const capFront = (faces: readonly Face3d[]): Face3d[] => faces.filter((f) => inPlane(f, 0.1) && within(f, 1.4, 1.6));
/** A half's inside face (the one in y 0.1 reaching x `x`), its colour at mid-height. */
const insideColour = (faces: readonly Face3d[], x0: number, x1: number, z: number): string | undefined =>
  faces.find((f) => inPlane(f, 0.1) && within(f, x0, x1) && f.points.some((p) => p.z < z) && f.points.some((p) => p.z > z))?.color;
const zs = (f: Face3d): [number, number] => [Math.min(...f.points.map((p) => p.z)), Math.max(...f.points.map((p) => p.z))];
const plainShades = new Set(Object.values(STYLE_3D.wall));

type Seg = { a: Point3; b: Point3 };
const drawnEdges = (f: Face3d): Seg[] =>
  f.outline !== false
    ? [f.points, ...f.holes].flatMap((ring) => ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] ?? a })))
    : (f.lines ?? []).filter((l) => l.color === STYLE_3D.edge).map(({ a, b }) => ({ a, b }));
/** The drawn upright edges on x = `x` in y 0.1 between the cap's heights. */
const uprightAt = (faces: readonly Face3d[], x: number): Seg[] => faces.flatMap(drawnEdges).filter((e) =>
  [e.a, e.b].every((p) => Math.abs(p.x - x) < EPS && Math.abs(p.y - 0.1) < EPS && p.z > 2.03 - EPS) && Math.abs(e.a.z - e.b.z) > EPS);
const scene = (doc: Document) => sceneFaces({ items: items(doc), hidden: new Set() });

describe("a joint cap in its wall's finish", () => {
  it("the cap face in the halves' inside plane takes their finish", () => {
    const faces = allFaces(finished(SAGE));
    const front = capFront(faces);
    expect(front.length).toBeGreaterThan(0);
    const half = insideColour(faces, 0.1, 1.4, 2.5);
    expect(half).toBeDefined();
    expect(plainShades.has(half ?? "")).toBe(false);
    expect(front.map((f) => f.color)).toEqual(front.map(() => half));
  });

  it("no outline between the cap and the halves", () => {
    const faces = scene(finished(SAGE));
    expect(uprightAt(faces, 1.4)).toEqual([]);
    expect(uprightAt(faces, 1.6)).toEqual([]);
  });

  it("a lower band below the cap leaves it the upper finish", () => {
    const faces = allFaces(finished(SAGE, SAGE, CLAY, 1.2));
    expect(capFront(faces).map((f) => f.color)).toEqual(capFront(faces).map(() => insideColour(faces, 0.1, 1.4, 2.5)));
  });

  it("a lower band reaching into the cap splits it at the band's height", () => {
    const faces = allFaces(finished(SAGE, SAGE, CLAY, 2.5));
    const front = capFront(faces).sort((a, b) => zs(a)[0] - zs(b)[0]);
    expect(front.map(zs)).toEqual([[2.03, 2.5], [2.5, 3.05]]);
    expect(front.map((f) => f.color)).toEqual([insideColour(faces, 0.1, 1.4, 2.0), insideColour(faces, 0.1, 1.4, 2.8)]);
    expect(front[0]?.color).not.toBe(front[1]?.color);
  });

  it("mixed finishes: the cap takes its owner's side, and keeps its line against the other half", () => {
    const doc = finished(SAGE, NAVY);
    const owner = southOwner(doc);
    const ownerIsWest = owner === west(doc);
    const faces = allFaces(doc);
    const ownerColour = ownerIsWest ? insideColour(faces, 0.1, 1.4, 2.5) : insideColour(faces, 1.6, 6.9, 2.5);
    expect(capFront(faces).map((f) => f.color)).toEqual(capFront(faces).map(() => ownerColour));
    const s = scene(doc);
    expect(uprightAt(s, ownerIsWest ? 1.6 : 1.4).length).toBeGreaterThan(0);
  });

  it("the cap's other faces and its top stay plain", () => {
    const doc = finished(SAGE);
    const owner = southOwner(doc);
    const others = capFaces(`wall/${owner}`, wallItem(doc, owner)).filter((f) => !(inPlane(f, 0.1) && within(f, 1.4, 1.6)));
    expect(others.length).toBeGreaterThan(0);
    expect(others.filter((f) => !plainShades.has(f.color))).toEqual([]);
  });

  it("an unfinished wall's caps are the plain prism, as before", () => {
    const doc = partitioned();
    for (const item of items(doc, false)) {
      if (item.item !== "wall") continue;
      const old = item.caps.flatMap((cap) => prism(`wall/${item.wall}`, cap.ring, cap.bottom, item.top, STYLE_3D.wall));
      expect(capFaces(`wall/${item.wall}`, item)).toEqual(old);
    }
  });

  it("with the Finishes switch off a finished wall's caps are plain too", () => {
    const doc = finished(SAGE);
    for (const item of items(doc, false)) {
      if (item.item !== "wall") continue;
      const old = item.caps.flatMap((cap) => prism(`wall/${item.wall}`, cap.ring, cap.bottom, item.top, STYLE_3D.wall));
      expect(capFaces(`wall/${item.wall}`, item)).toEqual(old);
    }
  });
});

// The cap's pattern (AC-04): laid from its owner side's left end, so its joints continue the owner's. Square tiles at
// 0.15: neither half's inside face (1.30 and 5.30 long) is a whole number of tiles, so a cap laid from its own end
// would put its vertical joints off the owner's.
describe("a joint cap's pattern", () => {
  const TILE: Finish = { ...motifDefaults("squareTiles"), size: 0.15 };
  const doc = finished(TILE);
  const faces = allFaces(doc);
  const ownerIsWest = southOwner(doc) === west(doc);
  const [x0, x1] = ownerIsWest ? [0.1, 1.4] : [1.6, 6.9];
  const ownerLines = faces.filter((f) => inPlane(f, 0.1) && within(f, x0, x1)).flatMap((f) => f.lines ?? []);
  const capLines = capFront(faces).flatMap((f) => f.lines ?? []);
  const level = (l: { a: Point3; b: Point3 }) => Math.abs(l.a.z - l.b.z) < EPS;
  const upright = (l: { a: Point3; b: Point3 }) => Math.abs(l.a.x - l.b.x) < EPS && !level(l);
  const ownerXs = [...new Set(ownerLines.filter(upright).map((l) => +l.a.x.toFixed(6)))].sort((a, b) => a - b);

  it("the cap face carries pattern lines", () => {
    expect(capLines.length).toBeGreaterThan(0);
  });

  it("horizontal joints on the cap are at the owner side's heights", () => {
    const ownerZs = new Set(ownerLines.filter(level).map((l) => +l.a.z.toFixed(6)));
    const capZs = capLines.filter(level).map((l) => +l.a.z.toFixed(6));
    expect(capZs.length).toBeGreaterThan(0);
    expect(capZs.filter((z) => !ownerZs.has(z))).toEqual([]);
  });

  it("vertical joints continue the owner side's spacing", () => {
    const [first, second] = ownerXs;
    if (first === undefined || second === undefined) throw new Error("the owner side has no vertical joints");
    const spacing = second - first;
    expect(spacing).toBeCloseTo(0.15, 6);
    const capXs = capLines.filter(upright).map((l) => l.a.x);
    expect(capXs.length).toBeGreaterThan(0);
    const off = capXs.filter((x) => { const k = (x - first) / spacing; return Math.abs(k - Math.round(k)) > 1e-6; });
    expect(off).toEqual([]);
  });
});

// The owner with a window (step 02's note): a side with an opening is laid through `wallAxes`, not the plain prism;
// the cap still continues it.
describe("a joint cap's pattern beside a window", () => {
  const TILE: Finish = { ...motifDefaults("squareTiles"), size: 0.15 };
  const base = partitioned();
  const withWindows = run(base,
    { type: "addOpening", opId: "ww", wall: west(base), kind: "window", offset: 0.4, width: 0.6 },
    { type: "addOpening", opId: "we", wall: east(base), kind: "window", offset: 2, width: 0.8 });
  const doc = run(withWindows, ...sides(west(withWindows), TILE), ...sides(east(withWindows), TILE));
  const faces = allFaces(doc);
  const ownerIsWest = southOwner(doc) === west(doc);
  const [x0, x1] = ownerIsWest ? [0.1, 1.4] : [1.6, 6.9];
  const upright = (l: { a: Point3; b: Point3 }) => Math.abs(l.a.x - l.b.x) < EPS && Math.abs(l.a.z - l.b.z) > EPS;
  const ownerXs = [...new Set(faces.filter((f) => inPlane(f, 0.1) && within(f, x0, x1)).flatMap((f) => f.lines ?? []).filter(upright).map((l) => l.a.x))].sort((a, b) => a - b);
  const capXs = capFront(faces).flatMap((f) => f.lines ?? []).filter(upright).map((l) => l.a.x);

  it("vertical joints still continue the owner side's spacing", () => {
    const [first, second] = ownerXs;
    if (first === undefined || second === undefined) throw new Error("the owner side has no vertical joints");
    expect(capXs.length).toBeGreaterThan(0);
    expect(capXs.filter((x) => { const k = (x - first) / (second - first); return Math.abs(k - Math.round(k)) > 1e-6; })).toEqual([]);
  });
});
