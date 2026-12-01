import { describe, expect, it } from "vitest";
import { fanFaces } from "../../src/view3d/fan-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d, PieceItem } from "../../src/view3d/types";

// A ceiling fan in 3D (lights.12; lights step 06, AC-06): its parts but the blades' disc (bowl, hub, downrod and the
// stem), and five wood blades of its own faces, pitched, each drawn both ways, inside its round footprint and its height.

function fan(w = 1.32, h = 0.4, bottom = 2.1, stemTop?: number): PieceItem {
  const ring = [{ x: -w / 2, y: -w / 2 }, { x: w / 2, y: -w / 2 }, { x: w / 2, y: w / 2 }, { x: -w / 2, y: w / 2 }];
  return { item: "piece", placement: "p", object: "o", objectKind: "ceilingFan", config: "standard", ring, centre: { x: 0, y: 0 }, rotation: 0, w, d: w, bottom, top: bottom + h, selected: false, ...(stemTop === undefined ? {} : { stemTop }) };
}
const facesOf = (item = fan()): Face3d[] => fanFaces("piece/p", item, STYLE_3D) ?? [];
const wood = (f: Face3d): boolean => Object.values(STYLE_3D.slots.wood).includes(f.color);

describe("a ceiling fan's own faces", () => {
  it("are null for any other kind", () => {
    expect(fanFaces("piece/p", { ...fan(), objectKind: "ceilingLight" }, STYLE_3D)).toBeNull();
  });

  it("draw five blades, each a quad drawn both ways, in wood", () => {
    const blades = facesOf().filter(wood);
    expect(blades).toHaveLength(10);
    for (const b of blades) expect(b.points).toHaveLength(4);
  });

  it("keep every blade within the footprint's circle and the piece's height", () => {
    for (const p of facesOf().filter(wood).flatMap((f) => f.points)) {
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(0.66 + 1e-9);
      expect(p.z).toBeGreaterThanOrEqual(2.1 - 1e-9);
      expect(p.z).toBeLessThanOrEqual(2.5 + 1e-9);
    }
  });

  it("keep the hub, the bowl and the downrod, and reach the stem's top", () => {
    const fs = facesOf(fan(1.32, 0.4, 2.1, 2.7));
    expect(fs.filter((f) => !wood(f)).length).toBeGreaterThan(10);
    expect(Math.max(...fs.flatMap((f) => f.points.map((p) => p.z)))).toBeCloseTo(2.7, 9);
  });
});
