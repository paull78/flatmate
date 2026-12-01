import { describe, expect, it } from "vitest";
import { tripodFaces } from "../../src/view3d/tripod-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, PieceItem } from "../../src/view3d/types";

// A tripod lamp in 3D (lights.12; lights step 14, AC-06): its drum from its parts, and three wood legs of its own faces,
// splayed from near its rim at the floor to under the drum, inside its round footprint and its height.

function tripod(w = 0.55, h = 1.55, bottom = 0): PieceItem {
  const ring = [{ x: -w / 2, y: -w / 2 }, { x: w / 2, y: -w / 2 }, { x: w / 2, y: w / 2 }, { x: -w / 2, y: w / 2 }];
  return { item: "piece", placement: "p", object: "o", objectKind: "tripodLamp", config: "standard", ring, centre: { x: 0, y: 0 }, rotation: 0, w, d: w, bottom, top: bottom + h, selected: false };
}
const facesOf = (item = tripod()): Face3d[] => tripodFaces("piece/p", item, STYLE_3D) ?? [];
const wood = (f: Face3d): boolean => Object.values(STYLE_3D.slots.wood).includes(f.color);

describe("a tripod lamp's own faces", () => {
  it("are null for any other kind", () => {
    expect(tripodFaces("piece/p", { ...tripod(), objectKind: "floorLamp" }, STYLE_3D)).toBeNull();
  });

  it("draw three legs of four sides each, in wood, and no wood foot ring", () => {
    expect(facesOf().filter(wood)).toHaveLength(12);
  });

  it("splay each leg: wider apart at the floor than under the drum, inside the footprint and the height", () => {
    const legs = facesOf().filter(wood).flatMap((f) => f.points);
    for (const p of legs) {
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(0.275 + 1e-9);
      expect(p.z).toBeGreaterThanOrEqual(-1e-9);
      expect(p.z).toBeLessThanOrEqual(1.55 + 1e-9);
    }
    const spread = (z: number): number => Math.max(...legs.filter((p) => Math.abs(p.z - z) < 1e-6).map((p) => Math.hypot(p.x, p.y)));
    const top = Math.max(...legs.map((p) => p.z));
    expect(spread(0)).toBeGreaterThan(spread(top) + 0.1);
  });

  it("keep the drum", () => {
    expect(facesOf().some((f) => Object.values(STYLE_3D.slots.linen).includes(f.color))).toBe(true);
  });
});
