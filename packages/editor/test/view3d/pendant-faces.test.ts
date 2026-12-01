import { describe, expect, it } from "vitest";
import { ownFaces } from "../../src/view3d/own-faces";
import { pendantFaces } from "../../src/view3d/pendant-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, PieceItem } from "../../src/view3d/types";

// The Globe and Dome pendants in 3D (lightlook.06; lightlook step 03, AC-05): a sphere and a half-sphere bowl of their own
// faces over the parts' cord and canopy, as the fan's blades (lights.13). A pendant hung 1.70–2.50 m, centred at the origin.

const FACE_CAP = 150;
const BOTTOM = 1.7;

function pendant(objectKind: string, w: number, h = 0.8, selected = false): PieceItem {
  const ring = [{ x: -w / 2, y: -w / 2 }, { x: w / 2, y: -w / 2 }, { x: w / 2, y: w / 2 }, { x: -w / 2, y: w / 2 }];
  return { item: "piece", placement: "p", object: "o", objectKind, config: "standard", ring, centre: { x: 0, y: 0 }, rotation: 0, w, d: w, bottom: BOTTOM, top: BOTTOM + h, selected };
}
const facesOf = (item: PieceItem): Face3d[] => pendantFaces("piece/p", item, STYLE_3D) ?? [];
const inSlot = (slot: keyof typeof STYLE_3D.slots) => (f: Face3d): boolean => Object.values(STYLE_3D.slots[slot]).includes(f.color);
const points = (fs: readonly Face3d[]) => fs.flatMap((f) => f.points);

describe("a globe pendant's own faces", () => {
  it("form a white sphere as wide as its outline, its bottom at the piece's bottom", () => {
    for (const w of [0.3, 0.45]) {
      const body = facesOf(pendant("globePendant", w)).filter(inSlot("plain"));
      expect(body.length).toBeGreaterThan(40);
      const r = w / 2;
      for (const p of points(body)) expect(Math.hypot(p.x, p.y, p.z - (BOTTOM + r))).toBeCloseTo(r, 6);
      expect(Math.min(...points(body).map((p) => p.z))).toBeCloseTo(BOTTOM, 6);
    }
  });

  it("keep its cord and canopy up to its top", () => {
    const fs = facesOf(pendant("globePendant", 0.3));
    expect(fs.filter(inSlot("metal")).length).toBeGreaterThan(10);
    expect(Math.max(...points(fs).map((p) => p.z))).toBeCloseTo(BOTTOM + 0.8, 9);
  });
});

describe("a dome pendant's own faces", () => {
  it("form a half-sphere bowl as wide as its outline, its rim at the piece's bottom, dark outside and white inside", () => {
    const w = 0.4;
    const fs = facesOf(pendant("domePendant", w));
    const [outside, inside] = [fs.filter(inSlot("dark")), fs.filter(inSlot("plain"))];
    expect(outside.length).toBeGreaterThan(30);
    expect(inside).toHaveLength(outside.length);
    for (const p of points([...outside, ...inside])) {
      expect(Math.hypot(p.x, p.y, p.z - BOTTOM)).toBeCloseTo(w / 2, 6);
      expect(p.z).toBeGreaterThanOrEqual(BOTTOM - 1e-9);
    }
  });

  it("leave its rim open: no face lies flat at the rim", () => {
    const rim = facesOf(pendant("domePendant", 0.4)).filter((f) => f.points.every((p) => Math.abs(p.z - BOTTOM) < 1e-9));
    expect(rim).toEqual([]);
  });
});

describe("both pendants", () => {
  it.each([["globePendant", 0.45], ["domePendant", 0.4]] as const)("a selected %s takes the selected shades", (kind, w) => {
    const fs = facesOf(pendant(kind, w, 0.8, true));
    expect(fs.some((f) => Object.values(STYLE_3D.selected).includes(f.color))).toBe(true);
    expect(fs.some(inSlot("dark"))).toBe(false);
  });

  it.each([["globePendant", 0.45], ["domePendant", 0.4], ["domePendant", 0.25]] as const)("a %s %s m stays under the face cap and is drawn by ownFaces", (kind, w) => {
    const item = pendant(kind, w);
    expect(facesOf(item).length).toBeLessThanOrEqual(FACE_CAP);
    expect(ownFaces("piece/p", item, STYLE_3D)).toEqual(facesOf(item));
  });

  it("are null for any other kind", () => {
    expect(pendantFaces("piece/p", pendant("ceilingLight", 0.35, 0.12), STYLE_3D)).toBeNull();
  });
});
