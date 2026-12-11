import { describe, expect, it } from "vitest";
import { emptyDocument, rectangleRoom, type Command, type Document } from "@fm/domain";
import { headroomLabelBoxes } from "../src/view/headroom-layer";
import { CANVAS_STYLE } from "../src/view/plan-style";
import { tagLayout } from "../src/view/tags";
import { withCommands } from "./builders";

// A room's tag never sits on a headroom label (sweep AC-03): the floor's labels are things a tag keeps off, as a roof
// window or a deck's label. An 8 × 6 m attic under a gable falling −y from 0, 45°: its 2.00 lines run along x at y 2.1
// and 4.1 (the box starts at 0.1 less half a wall), each labelled "2.00" above its middle, x 4.

type Box = { min: { x: number; y: number }; max: { x: number; y: number } };
const overlaps = (a: Box, b: Box): boolean => a.min.x < b.max.x && b.min.x < a.max.x && a.min.y < b.max.y && b.min.y < a.max.y;
const ZOOM = 60; // drawing units per metre: a plan at about 1:50 on screen

const attic = (tagAt: { x: number; y: number }): Document =>
  withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 7.8, 5.8, "a"), { type: "setCeiling", shape: "gable", falls: "-y", height: 0, pitch: 45 } as Command,
    { type: "labelZone", id: "attic", at: tagAt, name: "Attic", finish: null });

describe("headroom labels off room tags (AC-03)", () => {
  it("the floor's labels are listed with their boxes", () => {
    const boxes = headroomLabelBoxes(attic({ x: 6.5, y: 3 }), CANVAS_STYLE, ZOOM);
    expect(boxes.length).toBeGreaterThan(0);
    for (const b of boxes) expect(b.max.x - b.min.x).toBeGreaterThan(0.1);
  });

  it("a tag whose point is on a label moves off it", () => {
    for (const label of headroomLabelBoxes(attic({ x: 6.5, y: 3 }), CANVAS_STYLE, ZOOM)) {
      const at = { x: (label.min.x + label.max.x) / 2, y: (label.min.y + label.max.y) / 2 };
      const doc = attic(at);
      const tag = tagLayout(doc, "attic", { zoom: ZOOM }, null, CANVAS_STYLE);
      if (!tag) throw new Error("no tag");
      for (const l of headroomLabelBoxes(doc, CANVAS_STYLE, ZOOM)) expect(overlaps(tag, l), `tag at ${JSON.stringify(at)}`).toBe(false);
    }
  });

  it("a tag clear of every label keeps its place", () => {
    const doc = attic({ x: 4, y: 3 });
    const tag = tagLayout(doc, "attic", { zoom: ZOOM }, null, CANVAS_STYLE);
    if (!tag) throw new Error("no tag");
    expect((tag.min.x + tag.max.x) / 2).toBeCloseTo(4, 6);
  });
});
