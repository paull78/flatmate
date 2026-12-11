import { describe, expect, it } from "vitest";
import { motifDefaults, roofPlanes, type Command, type Document } from "@fm/domain";
import { FRAME_M } from "../../src/view/opening-parts";
import { view3dItems } from "../../src/view3d/items";
import { faces3d } from "../../src/view3d/faces";
import { openingFaces } from "../../src/view3d/opening-faces";
import { sceneFaces } from "../../src/view3d/scene-faces";
import { newell } from "../../src/view3d/prism";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, Point3, WallItem } from "../../src/view3d/types";
import { roomDoc, wallBetween, withCommands } from "../builders";
import { withRoof } from "./kit";

// A To ceiling window in 3D (AC-01, AC-08; gablewin.10, .15): its sloped top on the wall's centre line, absolute; its
// frame the outline and the outline inset by the frame, its pane the inset at the wall's middle. The sample room under
// a 35° gable falling −y (eaves 2.30, 0.30 overhang, ridge along x at y 2): the east wall, x 6 from y 0 to 4 (faces
// 5.9 and 6.1), is a gable end; the window spans y 1.4 to 2.6 across the ridge, sill 0.90.

const TAN35 = Math.tan((35 * Math.PI) / 180);
const mm = (v: number): number => Math.round(v * 1000) / 1000;
/** The window's top at y: the ceiling there, to the mm, less 0.10. */
const topAt = (y: number): number => mm(mm(2.3 + TAN35 * Math.min(y + 0.1, 4.1 - y)) - 0.1);

const eastOf = (doc: Document): string => wallBetween(doc, { x: 6, y: 0 }, { x: 6, y: 4 });
function onEast(doc: Document, head: number | "ceiling" = "ceiling", offsetAt = 1.4, width = 1.2): Document {
  const wall = eastOf(doc);
  const ay = doc.joints[doc.walls[wall]?.a ?? ""]?.y ?? 0;
  return withCommands(doc, { type: "addOpening", opId: "w", wall, kind: "window", offset: ay === 0 ? offsetAt : ay - offsetAt - width, width, sill: 0.9, head });
}
const gable = (): Document => withRoof(roomDoc(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });
function eastItem(doc: Document): WallItem {
  const item = view3dItems(doc, "s0").find((i): i is WallItem => i.item === "wall" && i.wall === eastOf(doc));
  if (!item) throw new Error("no east wall");
  return item;
}
/** The head by y, south to north, to the mm. */
const headByY = (item: WallItem): number[][] => [...(item.openings[0]?.head ?? [])].map((p) => [mm(p.x), mm(p.y), mm(p.z)]).sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0));

/** On (y, z): the polygon inset by `by`, each vertex where the offset lines of its two edges meet (counter-clockwise). */
function inset(ring: readonly [number, number][], by: number): [number, number][] {
  const n = ring.length;
  const line = (i: number) => {
    const a: readonly [number, number] = ring[i % n] ?? [0, 0];
    const b: readonly [number, number] = ring[(i + 1) % n] ?? [0, 0];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]; // inward for a counter-clockwise ring
    return { p: [a[0] + nx * by, a[1] + ny * by], d: [b[0] - a[0], b[1] - a[1]] };
  };
  return ring.map((_, i) => {
    const [l1, l2] = [line(i + n - 1), line(i)];
    const den = (l1.d[0] ?? 0) * (l2.d[1] ?? 0) - (l1.d[1] ?? 0) * (l2.d[0] ?? 0);
    const t = (((l2.p[0] ?? 0) - (l1.p[0] ?? 0)) * (l2.d[1] ?? 0) - ((l2.p[1] ?? 0) - (l1.p[1] ?? 0)) * (l2.d[0] ?? 0)) / den;
    return [(l1.p[0] ?? 0) + (l1.d[0] ?? 0) * t, (l1.p[1] ?? 0) + (l1.d[1] ?? 0) * t];
  });
}
/** Whether (y, z) lies inside a convex counter-clockwise ring, by more than `eps`. */
const insideConvex = (ring: readonly [number, number][], q: [number, number], eps = 1e-9): boolean =>
  ring.every((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > eps * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
const yz = (ps: readonly Point3[]): [number, number][] => ps.map((p) => [p.y, p.z]);
const centroid = (ps: readonly Point3[]): Point3 => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length, z: ps.reduce((s, p) => s + p.z, 0) / ps.length });
const unit = (v: Point3): Point3 => {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};

const OUTLINE: [number, number][] = [[1.4, 0.9], [2.6, 0.9], [2.6, topAt(2.6)], [2, topAt(2)], [1.4, topAt(1.4)]];

describe("a To ceiling window's top in 3D (AC-01)", () => {
  it("on a gable end lists its sloped top through the apex, absolute, its top the highest point", () => {
    const o = eastItem(onEast(gable())).openings[0];
    expect(headByY(eastItem(onEast(gable())))).toEqual([[6, 1.4, topAt(1.4)], [6, 2, topAt(2)], [6, 2.6, topAt(2.6)]]);
    expect([o?.bottom, o?.top]).toEqual([0.9, topAt(2)]);
  });

  it("a level To ceiling window lists no head, its top 0.10 m under the flat ceiling", () => {
    const o = eastItem(onEast(roomDoc())).openings[0];
    expect(o?.head).toBeUndefined();
    expect(o?.top).toBe(2.4);
  });

  it("a numeric window lists no head and its stored range", () => {
    const o = eastItem(onEast(gable(), 2.1)).openings[0];
    expect([o?.head, o?.bottom, o?.top]).toEqual([undefined, 0.9, 2.1]);
  });
});

describe("a To ceiling window's frame and pane (AC-08)", () => {
  const item = (): WallItem => eastItem(onEast(gable()));
  const faces = (): Face3d[] => openingFaces("w", item(), STYLE_3D);
  const joinery = (): Face3d[] => faces().filter((f) => f.color !== STYLE_3D.glass);

  it("the frame's two long faces are the outline with the outline inset by the frame as their hole", () => {
    const long = joinery().filter((f) => f.holes.length === 1);
    expect(long).toHaveLength(2);
    for (const f of long) {
      expect(f.points.every((p) => Math.abs(Math.abs(p.x - 6) - 0.1) < 1e-9)).toBe(true);
      expect(new Set(yz(f.points).map(([y, z]) => `${mm(y)},${mm(z)}`))).toEqual(new Set(OUTLINE.map(([y, z]) => `${y},${z}`)));
      expect(new Set(yz(f.holes[0] ?? []).map(([y, z]) => `${mm(y)},${mm(z)}`))).toEqual(new Set(inset(OUTLINE, FRAME_M).map(([y, z]) => `${mm(y)},${mm(z)}`)));
    }
  });

  it("the pane is the inset at the wall's middle, two faces back to back in the glass colour", () => {
    const panes = faces().filter((f) => f.color === STYLE_3D.glass);
    expect(panes).toHaveLength(2);
    for (const f of panes) {
      expect(f.points.every((p) => Math.abs(p.x - 6) < 1e-9)).toBe(true);
      expect(new Set(yz(f.points).map(([y, z]) => `${mm(y)},${mm(z)}`))).toEqual(new Set(inset(OUTLINE, FRAME_M).map(([y, z]) => `${mm(y)},${mm(z)}`)));
    }
    const [a, b] = panes.map((f) => unit(newell(f.points)));
    expect((a?.x ?? 0) * (b?.x ?? 0)).toBeCloseTo(-1, 9);
  });

  it("every frame face faces away from the frame's material, and belongs to its wall", () => {
    const inner = inset(OUTLINE, FRAME_M);
    const material = (p: Point3): boolean => Math.abs(p.x - 6) < 0.1 - 1e-9 && insideConvex(OUTLINE, [p.y, p.z]) && !insideConvex(inner, [p.y, p.z], -1e-9);
    for (const f of joinery()) {
      const n = unit(newell(f.points));
      // a long face is probed in its frame's bottom corner, a narrower face at its middle
      const at = f.holes.length > 0 ? { x: f.points[0]?.x ?? 0, y: 1.4 + FRAME_M / 2, z: 0.9 + FRAME_M / 2 } : centroid(f.points);
      expect(f.owner).toBe("w");
      expect(material({ x: at.x - 1e-3 * n.x, y: at.y - 1e-3 * n.y, z: at.z - 1e-3 * n.z }), `behind ${JSON.stringify(f.points)}`).toBe(true);
      expect(material({ x: at.x + 1e-3 * n.x, y: at.y + 1e-3 * n.y, z: at.z + 1e-3 * n.z }), `in front ${JSON.stringify(f.points)}`).toBe(false);
    }
  });

  it("a rectangular window keeps its block frame: no face with a hole", () => {
    const rect = openingFaces("w", eastItem(onEast(gable(), 2.1)), STYLE_3D);
    expect(rect.some((f) => f.holes.length > 0)).toBe(false);
    expect(rect.length).toBeGreaterThan(0);
  });
});

// The wall's hole (gablewin.15): a slot open to the wall's top, the wall above the window's top as convex lintel pieces
// cut under the ceiling, and a sloped soffit across the thickness. Each case is checked on both long sides: a point
// inside the outline sees no wall face; a point between the window's top and the ceiling sees one.

const JOINERY = new Set([STYLE_3D.joinery.lit, STYLE_3D.joinery.shaded, STYLE_3D.joinery.top, STYLE_3D.glass]);
const wallItems = (doc: Document, finishes = false): WallItem[] => view3dItems(doc, "s0", { finishes }).flatMap((i) => (i.item === "wall" ? [i] : []));
const ceilingAt = (doc: Document, x: number, y: number): number => Math.min(...roofPlanes(doc).map((q) => q.c + q.gx * x + q.gy * y));
/** Even-odd containment of (u, v) in a ring given by two coordinates. */
function within(ring: readonly Point3[], u: (p: Point3) => number, v: (p: Point3) => number, pu: number, pv: number): boolean {
  let hit = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (v(a) > pv !== v(b) > pv && pu < u(a) + ((pv - v(a)) * (u(b) - u(a))) / (v(b) - v(a))) hit = !hit;
  });
  return hit;
}
/** Whether a wall face (no joinery, no glass) of `item` covers the point at `along`, height `z`, on the side plane where `across` is `d`. */
function covered(item: WallItem, across: (p: Point3) => number, along: (p: Point3) => number, d: number, s: number, z: number): boolean {
  const zOf = (p: Point3): number => p.z;
  return faces3d(item).some((f) => !JOINERY.has(f.color) && f.points.every((p) => Math.abs(across(p) - d) < 1e-6)
    && within(f.points, along, zOf, s, z) && !f.holes.some((h) => within(h, along, zOf, s, z)));
}
/** Windows on a wall running along y at `x`: (y0, y1, sill) each; checks both conditions on both faces. */
function checkHoles(doc: Document, wall: string, x: number, windows: readonly [number, number, number][], finishes = false): string[] {
  const item = wallItems(doc, finishes).find((w) => w.wall === wall);
  if (!item) throw new Error(`no wall ${wall}`);
  const across = (p: Point3): number => p.x;
  const along = (p: Point3): number => p.y;
  const wrong: string[] = [];
  for (const [y0, y1, sill] of windows) {
    const o = item.openings.find((q) => Math.abs(Math.min(q.start.y, q.end.y) - y0) < 1e-6);
    const line = [...(o?.head ?? [])].sort((a, b) => a.y - b.y);
    const headAt = (y: number): number => {
      const i = line.findIndex((p) => p.y >= y);
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.max(0, i)]];
      return !a || !b || b.y - a.y < 1e-9 ? (b?.z ?? 0) : a.z + ((b.z - a.z) * (y - a.y)) / (b.y - a.y);
    };
    for (const face of [x - 0.1, x + 0.1]) {
      for (let k = 1; k < 12; k++) {
        const y = y0 + ((y1 - y0) * k) / 12;
        const top = headAt(y);
        for (const z of [sill + 0.01, (sill + top) / 2, top - 0.01]) if (z > sill && covered(item, across, along, face, y, z)) wrong.push(`wall over glass at ${face}, ${y.toFixed(3)}, ${z.toFixed(3)}`);
        const ceiling = ceilingAt(doc, face, y);
        if (ceiling - top > 0.03 && !covered(item, across, along, face, y, (top + ceiling) / 2)) wrong.push(`no wall above the top at ${face}, ${y.toFixed(3)}`);
      }
    }
  }
  return wrong;
}
function addOn(doc: Document, wall: string, opId: string, y0: number, y1: number, extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): Document {
  const ay = doc.joints[doc.walls[wall]?.a ?? ""]?.y ?? 0;
  const by = doc.joints[doc.walls[wall]?.b ?? ""]?.y ?? 0;
  return withCommands(doc, { type: "addOpening", opId, wall, kind: "window", offset: ay < by ? y0 - ay : ay - y1, width: y1 - y0, sill: 0.9, head: "ceiling", ...extra });
}
/** The room under a 45° gable with 1.20 m knee walls: the east wall's top 1.20 + min(y + 0.1, 4.1 − y). */
const kneeGable = (): Document => withRoof(roomDoc(), { height: 1.2, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });

describe("a To ceiling window's hole in its wall (AC-01, AC-07, AC-08)", () => {
  it("across the apex: no wall over the glass, and wall from its top to the ceiling, on both faces", () => {
    const doc = onEast(gable());
    expect(checkHoles(doc, eastOf(doc), 6, [[1.4, 2.6, 0.9]])).toEqual([]);
  });

  it("no wall face rises above the ceiling", () => {
    const doc = onEast(gable());
    const item = wallItems(doc).find((w) => w.wall === eastOf(doc));
    const over = faces3d(item ?? wallItems(doc)[0] ?? ({} as WallItem)).flatMap((f) => [...f.points, ...f.holes.flat()]).filter((p) => p.z > ceilingAt(doc, p.x, p.y) + 1e-6);
    expect(over).toEqual([]);
  });

  it("a sloped soffit faces down into the hole under each sloped stretch of the top", () => {
    const doc = onEast(gable());
    const item = wallItems(doc).find((w) => w.wall === eastOf(doc));
    const down = faces3d(item ?? ({} as WallItem)).filter((f) => !JOINERY.has(f.color) && unit(newell(f.points)).z < -0.1 && f.points.every((p) => p.y > 1.4 - 1e-6 && p.y < 2.6 + 1e-6 && p.z > 3));
    expect(down).toHaveLength(2);
  });

  it("three touching To ceiling windows over a door fill a gable end with knee walls, 0.10 m of wall over the door", () => {
    let doc = kneeGable();
    const wall = eastOf(doc);
    doc = addOn(doc, wall, "a", 0.1, 1.4);
    doc = addOn(doc, wall, "b", 1.4, 2.6, { sill: 2.1 });
    doc = addOn(doc, wall, "c", 2.6, 3.9);
    doc = addOn(doc, wall, "d", 1.55, 2.45, { kind: "swing", sill: 0, head: 2 });
    expect(checkHoles(doc, wall, 6, [[0.1, 1.4, 0.9], [1.4, 2.6, 2.1], [2.6, 3.9, 0.9]])).toEqual([]);
    const item = wallItems(doc).find((w) => w.wall === wall);
    if (!item) throw new Error("no wall");
    for (const face of [5.9, 6.1]) {
      expect(covered(item, (p) => p.x, (p) => p.y, face, 2, 2.05)).toBe(true); // between the door and the window
      expect(covered(item, (p) => p.x, (p) => p.y, face, 2, 1)).toBe(false); // the door
    }
  });

  it("under a hip the top has more than three points and the hole follows them", () => {
    const hip = withRoof(roomDoc(), { height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends: "hips" });
    let doc = withCommands(hip, { type: "addWall", opId: "i", from: { at: { x: 1, y: 0.3 } }, to: { at: { x: 1, y: 3.7 } } });
    doc = addOn(doc, "i/w0", "w", 0.6, 3.4);
    expect(wallItems(doc).find((w) => w.wall === "i/w0")?.openings[0]?.head?.length).toBeGreaterThan(3);
    expect(checkHoles(doc, "i/w0", 1, [[0.6, 3.4, 0.9]])).toEqual([]);
  });

  it("at a free wall end the wall above the top closes the end", () => {
    let doc = withCommands(gable(), { type: "addWall", opId: "f", from: { at: { x: 3, y: 0.8 } }, to: { at: { x: 3, y: 3.2 } } });
    doc = addOn(doc, "f/w0", "w", 0.8, 2);
    expect(checkHoles(doc, "f/w0", 3, [[0.8, 2, 0.9]])).toEqual([]);
    const item = wallItems(doc).find((w) => w.wall === "f/w0");
    const end = faces3d(item ?? ({} as WallItem)).filter((f) => !JOINERY.has(f.color) && f.points.every((p) => Math.abs(p.y - 0.8) < 1e-6) && f.points.some((p) => p.z > 2.85));
    expect(end.length).toBeGreaterThan(0);
  });

  it("a lower band cutting between the sill and the top leaves the glass clear", () => {
    const base = onEast(gable());
    const wall = eastOf(base);
    const doc = withCommands(base, ...(["left", "right"] as const).map((side): Command => ({ type: "setWallFinish", wallId: wall, side, part: "finish", finish: motifDefaults("plain") })),
      { type: "setWallFinish", wallId: wall, side: "left", part: "lower", finish: motifDefaults("subwayTiles"), height: 1.5 },
      { type: "setWallFinish", wallId: wall, side: "right", part: "lower", finish: motifDefaults("subwayTiles"), height: 2.8 });
    expect(checkHoles(doc, wall, 6, [[1.4, 2.6, 0.9]], true)).toEqual([]);
  });
});

describe("seams around a To ceiling window's lintel (gablewin.15, snags.19)", () => {
  it("the slot and its lintel pieces lose the edges they share and keep the top line", () => {
    const doc = onEast(gable());
    const faces = sceneFaces({ items: view3dItems(doc, "s0"), hidden: new Set() })
      .filter((f) => !JOINERY.has(f.color) && f.points.every((p) => Math.abs(p.x - 6.1) < 1e-6));
    const edges = faces.flatMap((f) => (f.outline === false ? (f.lines ?? []).map((l) => [l.a, l.b]) : [f.points, ...f.holes].flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length] ?? a]))));
    const key = ([a, b]: Point3[]): string => [a, b].map((p) => `${mm(p?.y ?? 0)},${mm(p?.z ?? 0)}`).sort().join(" ");
    const keys = new Set(edges.map(key));
    // nothing upright at the window's ends or apex above its top line
    const upright = edges.filter(([a, b]) => a && b && Math.abs(a.y - b.y) < 1e-6 && [1.4, 2, 2.6].some((y) => Math.abs(a.y - y) < 1e-6) && Math.min(a.z, b.z) > topAt(a.y) - 1e-6);
    expect(upright.map(key)).toEqual([]);
    // the top line stays, from each end to the apex
    expect(keys.has(key([{ x: 6.1, y: 1.4, z: topAt(1.4) }, { x: 6.1, y: 2, z: topAt(2) }]))).toBe(true);
    expect(keys.has(key([{ x: 6.1, y: 2, z: topAt(2) }, { x: 6.1, y: 2.6, z: topAt(2.6) }]))).toBe(true);
  });
});
