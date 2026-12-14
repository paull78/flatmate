import { describe, expect, it } from "vitest";
import { ceilingHeight, floorRings, roofOf, zones } from "@fm/domain";
import { roofCasterFaces, shadowCasterFaces } from "../../src/view3d/shadow-casters";
import { STYLE_3D } from "../../src/view3d/style";
import { structureFaces } from "../../src/view3d/structure-faces";
import { roomDoc } from "../builders";
import { gable } from "../kit";

describe("3D shadow caster faces", () => {
  it("uses flat room footprints, with holes, at ceiling height and leaves visibility alone", () => {
    const doc = roomDoc();
    const faces = roofCasterFaces(doc, STYLE_3D);
    expect(roofOf(doc).shape).toBe("flat");
    expect(faces.length).toBe(zones(doc).length);
    for (const [i, f] of faces.entries()) {
      const { outer, holes } = floorRings(zones(doc)[i]!);
      expect(f.points.map((p) => [p.x, p.y])).toEqual(expect.arrayContaining(outer.map((p) => [p.x, p.y])));
      expect(f.holes.map((ring) => ring.length)).toEqual(holes.map((ring) => ring.length));
      expect(f.points.every((p) => p.z === ceilingHeight(doc))).toBe(true);
    }
  });

  it("uses unpatterned pitched roof and structure geometry; it does not change the visible scene", () => {
    const doc = gable();
    const faces = roofCasterFaces(doc, STYLE_3D);
    expect(faces.some((f) => f.owner === "roof")).toBe(true);
    expect(faces).toEqual([...structureFaces(doc, STYLE_3D), ...faces.filter((f) => f.owner === "roof")]);
  });

  it("an explicit empty roof list overrides visible roof and structure in caster geometry", () => {
    const doc = gable();
    const scene = { items: [], bounds: { min: { x: 0, y: 0 }, max: { x: 1, y: 1 }, top: 3 }, hidden: new Set<string>(), roof: roofCasterFaces(doc), structure: [] };
    const visibleBefore = scene.roof;
    expect(shadowCasterFaces(scene, []).some((f) => f.owner === "roof")).toBe(false);
    expect(scene.roof).toBe(visibleBefore);
  });
});
