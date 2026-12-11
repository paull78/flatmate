import { describe, expect, it } from "vitest";
import { type Command, type Document, type Section } from "@fm/domain";
import { CANVAS_STYLE } from "../../src/view/plan-style";
import { sectionPicture } from "../../src/view3d/section-picture";
import { roofFaces } from "../../src/view3d/roof-faces";
import { view3dItems } from "../../src/view3d/items";
import { sceneFaces } from "../../src/view3d/scene-faces";
import { STYLE_3D } from "../../src/view3d/style";
import type { Face3d } from "../../src/view3d/types";
import { withCommands } from "../builders";
import { roofed } from "../kit";

// A balcony window in sections and over a loft (balconywin.07, AC-10, AC-11): sections draw it as a plain window of
// the same size, through it and beyond it (they draw roof windows by hand, not from the 3D faces); over a loft its open
// sashes draw and the loft's own faces are as under a plain window. roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const roof = (): Document => roofed({ height: 2.5, shape: "shed", pitch: 20, falls: "-y", overhang: 0.3 });
const window = (balcony: boolean): Command => ({ type: "addRoofWindow", opId: "sky", at: { x: 3, y: 2 }, w: 0.94, l: 2.52, ...(balcony ? { windowType: "balcony" as const } : {}) });
const along = (x: number, side: 1 | -1): Section => ({ id: "A", a: { x, y: -1 }, b: { x, y: 5 }, side, depth: null });
const key = (f: Face3d): string => JSON.stringify([f.points, f.holes, f.color]);

describe("a balcony window in a section", () => {
  it.each<[string, Section]>([
    ["through it", along(3, 1)],
    ["beyond it, looking toward it", along(1, 1)],
    ["beyond it, the other way", along(1, -1)],
  ])("%s: drawn as a plain window", (_, section) => {
    const picture = (balcony: boolean) => sectionPicture(withCommands(roof(), window(balcony)), section, "s0", CANVAS_STYLE, 70).primitives;
    expect(picture(true)).toEqual(picture(false));
  });
});

describe("a balcony window over a loft", () => {
  const loft: Command = { type: "addDeck", opId: "loft", preset: "loft", at: { x: 3, y: 2.5 }, w: 2.4, d: 2 };
  const doc = (balcony: boolean): Document => withCommands(roof(), loft, window(balcony));

  it("draws its sashes, as without the loft", () => {
    const withLoft = new Set(roofFaces(doc(true), STYLE_3D, true).map(key));
    const without = roofFaces(withCommands(roof(), window(true)), STYLE_3D, true).filter((f) => f.color === STYLE_3D.roofWindowFrame);
    expect(without.length).toBeGreaterThan(10); // the frame's 10 and the sashes' and railings'
    for (const f of without) expect(withLoft.has(key(f))).toBe(true);
  });

  it("the loft's faces are as under a plain window", () => {
    const loftFaces = (d: Document) => sceneFaces({ items: view3dItems(d, "s0", { finishes: true }), hidden: new Set() }).filter((f) => f.owner.includes("loft")).map(key);
    const faces = loftFaces(doc(true));
    expect(faces.length).toBeGreaterThan(0);
    expect(faces).toEqual(loftFaces(doc(false)));
  });
});
