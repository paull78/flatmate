import { describe, expect, it } from "vitest";
import { levels, type Command, type Document } from "@fm/domain";
import { cardFrame3d, view3dFrame } from "../../src/view3d-state";
import { lookScene3d } from "../../src/view3d/look3d";
import { withoutLofts } from "../../src/view3d/lofts";
import { view3dItems } from "../../src/view3d/items";
import { buildViewModel } from "../../src/view/view-model";
import type { Item3d } from "../../src/view3d/types";
import { roomDoc, withCommands } from "../builders";
import { FakeShell } from "../fake-shell";

// The Lofts switch (camera3d.50, step 12, AC-10): off, the 3D view hides every level above the floor: each loft's slab
// and holes, its guards, the walls standing on it and the pieces standing on it; the floor's pieces, stairs and
// platforms stay. Per viewer; cards always show lofts.

const place = (opId: string, kind: string, x: number, y: number, deck: string | null = null): Command => ({ type: "placeObject", deck, opId, state: "s0", object: { kind }, at: { x, y } });

/** A 6 × 4 room under 3.05: a loft over its west half with a mattress and a wall on it, a platform with a chair, a desk and a ladder on the floor. */
function lofted(): { doc: Document; loft: string; platform: string } {
  const base = withCommands(roomDoc(), { type: "setCeiling", height: 3.05 },
    { type: "addDeck", opId: "l", preset: "loft", at: { x: 1.5, y: 2 }, w: 2.8, d: 3.6 },
    { type: "addDeck", opId: "p", preset: "platform", at: { x: 4.8, y: 3.2 }, w: 2, d: 1.2 });
  const loft = Object.values(base.decks).find((d) => d.top > 2)?.id ?? "";
  const platform = Object.values(base.decks).find((d) => d.top < 1)?.id ?? "";
  const doc = withCommands(base,
    place("b", "mattress", 1.2, 2.6, loft),
    { type: "addWall", opId: "lw", from: { at: { x: 2.6, y: 0.4 } }, to: { at: { x: 2.6, y: 1.2 } }, base: loft },
    place("c", "chair", 4.8, 3.2, platform),
    place("k", "desk", 4.5, 1),
    place("s", "rungLadder", 3.3, 2.5));
  return { doc, loft, platform };
}

const keys = (items: readonly Item3d[]): string[] =>
  items.map((i) => (i.item === "deck" ? `deck/${i.deck}` : i.item === "guard" ? `guard/${i.key}` : i.item === "wall" ? `wall/${i.wall}` : i.item === "piece" ? `piece/${i.objectKind}` : `floor/${i.room}`));

describe("withoutLofts (AC-10)", () => {
  it("hides each loft's slab, guards, walls on it and pieces on it; keeps the floor's pieces, the ladder and the platform", () => {
    const { doc, loft, platform } = lofted();
    expect(levels(doc).length).toBe(2);
    const all = view3dItems(doc, "s0", null, new Set(), false);
    const kept = withoutLofts(doc, all);
    const [before, after] = [keys(all), keys(kept)];
    expect(before.some((k) => k === `deck/${loft}`) && before.some((k) => k.startsWith(`guard/${loft}/`)) && before.includes("piece/mattress")).toBe(true);
    const loftWall = Object.values(doc.walls).find((w) => w.base === loft)?.id ?? "";
    expect(before).toContain(`wall/${loftWall}`);
    expect(after).not.toContain(`deck/${loft}`);
    expect(after.filter((k) => k.startsWith(`guard/${loft}/`))).toEqual([]);
    expect(after).not.toContain(`wall/${loftWall}`);
    expect(after).not.toContain("piece/mattress");
    for (const k of [`deck/${platform}`, "piece/chair", "piece/desk", "piece/rungLadder"]) expect(after).toContain(k);
    expect(after.filter((k) => k.startsWith("wall/")).length).toBe(before.filter((k) => k.startsWith("wall/")).length - 1);
  });

  it("without a loft it changes nothing", () => {
    const doc = withCommands(roomDoc(), place("k", "desk", 2, 2));
    const all = view3dItems(doc, "s0", null, new Set(), false);
    expect(withoutLofts(doc, all)).toEqual(all);
  });
});

describe("the Lofts switch (AC-10)", () => {
  it("shows only with a loft, on by default", () => {
    const none = FakeShell.withDocument(roomDoc());
    expect(buildViewModel(none.state, none.host).view3d?.lofts).toBeNull();
    const s = FakeShell.withDocument(lofted().doc);
    expect(buildViewModel(s.state, s.host).view3d?.lofts).toBe(true);
  });

  it("toggleLofts3d hides the lofts in the panel and shows them again; a card always shows them", () => {
    const { doc, loft } = lofted();
    const s = FakeShell.withDocument(doc);
    s.key("3");
    const has = (): boolean => (view3dFrame(s.state)?.scene.items ?? []).some((i) => i.item === "deck" && i.deck === loft);
    expect(has()).toBe(true);
    s.ui({ type: "toggleLofts3d" });
    expect(s.state.view3d.lofts).toBe(false);
    expect(has()).toBe(false);
    expect(buildViewModel(s.state, s.host).view3d?.lofts).toBe(false);
    expect((cardFrame3d(doc, "s0", null, 225, 35)?.scene.items ?? []).some((i) => i.item === "deck" && i.deck === loft)).toBe(true);
    s.ui({ type: "toggleLofts3d" });
    expect(has()).toBe(true);
  });

  it("look draws without the lofts when asked, the faces the panel draws with the switch off", () => {
    const { doc, loft } = lofted();
    const shown = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 });
    const hidden = lookScene3d(doc, "s0", { yaw: 225, tilt: 35 }, undefined, false, "perspective", { lofts: false });
    if ("refused" in shown || "refused" in hidden) throw new Error("refused");
    expect(shown.faces.some((f) => f.owner === `deck/${loft}`)).toBe(true);
    expect(hidden.faces.some((f) => f.owner === `deck/${loft}`)).toBe(false);
    expect(hidden.faces.length).toBeLessThan(shown.faces.length);
  });
});
