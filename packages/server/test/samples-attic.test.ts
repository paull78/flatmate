import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OPENING_KINDS, ceilingOver, droppedElevation, chimneyTop, dormerViews, faceAt, fitShapes, fromBelowOf, kindOf, openingRange, placementCentre, placementRange, pointInPolygon, roofMembers, roofOf, sitUpArea, sitUpHeadroom, stairRuleOf, zoneOfLabel, type Document, type Opening, type Placement } from "@fm/domain";
import { SAMPLES } from "../scripts/samples";
import { seeded } from "./seeded";

// The two attic samples show what the attic cycles added (houses AC-03, AC-04): read from each seeded document, so a
// seed that drops a feature fails here, not only in a picture.

let dir = "";
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "fm-attic-samples-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function house(name: string): Promise<Document> {
  const sample = SAMPLES.find((s) => s.name === name);
  if (!sample) throw new Error(`no sample named ${name}`);
  return seeded(sample, dir);
}

const kinds = (doc: Document): string[] => Object.values(doc.objects).map((o) => o.kind);

const placed = (doc: Document, kind: string): Placement[] => Object.values(doc.placements).filter((p) => doc.objects[p.object]?.kind === kind);

/** The room key a placement's centre lies in. */
const roomAt = (doc: Document, p: Placement): string | undefined => {
  const c = placementCentre(doc, p);
  return c ? faceAt(doc, c)?.key : undefined;
};

/** The room key of the room labelled `name`. */
const roomNamed = (doc: Document, name: string): string | undefined => {
  const id = Object.entries(doc.zoneLabels).find(([, l]) => l.name === name)?.[0];
  return id ? zoneOfLabel(doc, id)?.face.key : undefined;
};

/**
 * The pieces reaching into a roof member's box (treefix.05): its strip on the plan, `w` wide along its top edge, from
 * its top down its depth. Fit checks only the roof's surface, so the samples are checked here, on a 2 cm grid.
 */
function intoMembers(doc: Document): string[] {
  const members = roofMembers(doc);
  const shapes = fitShapes(doc);
  const out: string[] = [];
  for (const p of Object.values(doc.placements)) {
    const ring = shapes.get(p.id);
    const r = placementRange(doc, p.id);
    if (!ring || !r) continue;
    const xs = ring.map((q) => q.x);
    const ys = ring.map((q) => q.y);
    const hit = members.find((m) => {
      const dx = m.b.x - m.a.x;
      const dy = m.b.y - m.a.y;
      const len2 = dx * dx + dy * dy || 1;
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.02) {
        for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.02) {
          if (!pointInPolygon({ x, y }, ring)) continue;
          const t = Math.max(0, Math.min(1, ((x - m.a.x) * dx + (y - m.a.y) * dy) / len2));
          if (Math.hypot(x - m.a.x - t * dx, y - m.a.y - t * dy) > m.w / 2) continue;
          const top = m.a.z + t * (m.b.z - m.a.z);
          if (r.bottom < top && r.top > top - m.d + 0.001) return true;
        }
      }
      return false;
    });
    if (hit) out.push(`${doc.objects[p.object]?.kind ?? p.id} into a ${hit.kind}`);
  }
  return out;
}

const STORAGE = new Set(["bench", "storageChest", "shelf", "drawers", "wardrobe", "vanityUnit", "tallPantry", "glassCabinet"]);

describe("Tree house (houses AC-04)", () => {
  it("is the A-frame preset's gable: eave 0 at 60°", async () => {
    const roof = roofOf(await house("Tree house"));
    expect({ shape: roof.shape, height: roof.height, pitch: roof.pitch }).toEqual({ shape: "gable", height: 0, pitch: 60 });
  });

  it("has a hollow loft that a stair or ladder reaches, in every layout", async () => {
    const doc = await house("Tree house");
    const lofts = Object.values(doc.decks).filter((d) => d.solid === false);
    expect(lofts.length).toBeGreaterThan(0);
    for (const state of Object.keys(doc.states)) {
      for (const loft of lofts) {
        const reached = Object.values(doc.placements).some((p) => {
          const o = doc.objects[p.object];
          return p.state === state && o?.reaches === loft.id && stairRuleOf(o.kind) !== null;
        });
        expect(reached, `${loft.name ?? loft.id} in ${state}`).toBe(true);
      }
    }
  });

  it("has the roof's structure on, a roof window and one section across the ridge", async () => {
    const doc = await house("Tree house");
    expect(Object.values(doc.ceilings)[0]?.structure).toBeTruthy();
    expect(Object.keys(doc.roofWindows).length).toBeGreaterThan(0);
    const sections = Object.values(doc.sections);
    expect(sections).toHaveLength(1);
    const [s] = sections;
    if (!s) throw new Error("no section");
    expect(Math.abs(s.b.y - s.a.y)).toBeGreaterThan(Math.abs(s.b.x - s.a.x)); // across the ridge, which runs along x
  });

  it("is entered from below through a stair from below", async () => {
    const doc = await house("Tree house");
    expect(kinds(doc).filter((k) => fromBelowOf(k) !== null)).toHaveLength(1);
  });

  it("has a wood stove on the main room's floor, its pipe ending above the roof (cabin AC-01)", async () => {
    const doc = await house("Tree house");
    const stoves = placed(doc, "woodStove");
    expect(stoves).toHaveLength(1);
    const [stove] = stoves;
    if (!stove) throw new Error("no stove");
    expect(stove.deck).toBeNull();
    expect(roomAt(doc, stove)).toBe(roomNamed(doc, "Main room"));
    expect(kindOf("woodStove")?.flue).toBe("pipe");
    const c = placementCentre(doc, stove);
    if (!c) throw new Error("no centre");
    expect(chimneyTop(doc, c)).toBeGreaterThan(ceilingOver(doc, [c]));
  });

  it("stores along its low sides: three storage pieces in the main room and three in the bathroom (cabin AC-02)", async () => {
    const doc = await house("Tree house");
    const storage = Object.values(doc.placements).filter((p) => STORAGE.has(doc.objects[p.object]?.kind ?? ""));
    const inRoom = (name: string): string[] => storage.filter((p) => roomAt(doc, p) === roomNamed(doc, name)).map((p) => doc.objects[p.object]?.kind ?? "");
    expect(new Set(inRoom("Main room"))).toEqual(new Set(["bench", "storageChest", "shelf"]));
    expect(new Set(inRoom("Bathroom"))).toEqual(new Set(["vanityUnit", "storageChest", "shelf"]));
  });

  it("has a rug under the dining table and a pendant over it (cabin AC-03)", async () => {
    const doc = await house("Tree house");
    const [table] = placed(doc, "roundTable");
    const t = table ? placementCentre(doc, table) : null;
    if (!table || !t) throw new Error("no table");
    const tableW = doc.objects[table.object]?.w[table.config] ?? 0;
    const near = (p: Placement): boolean => {
      const c = placementCentre(doc, p);
      return c !== null && Math.hypot(c.x - t.x, c.y - t.y) < 0.05;
    };
    const rugs = Object.values(doc.placements).filter((p) => kindOf(doc.objects[p.object]?.kind ?? "")?.rug === true && near(p));
    expect(rugs.some((r) => (doc.objects[r.object]?.w[r.config] ?? 0) > tableW)).toBe(true);
    const pendants = Object.values(doc.placements).filter((p) => /Pendant$/.test(doc.objects[p.object]?.kind ?? "") && doc.objects[p.object]?.z[p.config] === "ceiling" && near(p));
    expect(pendants).toHaveLength(1);
  });

  it("keeps Paolo's edits: the stair from below 1.60 deep to its east end at 6.20, the window's shelf 0.60 wide at y 1.70 (treefix AC-01)", async () => {
    const doc = await house("Tree house");
    const [hatch] = placed(doc, "stairFromBelow");
    const c = hatch ? placementCentre(doc, hatch) : null;
    if (!hatch || !c) throw new Error("no stair from below");
    expect(doc.objects[hatch.object]?.d[hatch.config]).toBeCloseTo(1.6, 6);
    expect(c.x + 0.8).toBeCloseTo(6.2, 6);
    const shelf = placed(doc, "shelf").find((p) => placementRange(doc, p.id)?.bottom === 1.75);
    const s = shelf ? placementCentre(doc, shelf) : null;
    if (!shelf || !s) throw new Error("no shelf by the window");
    expect(doc.objects[shelf.object]?.w[shelf.config]).toBeCloseTo(0.6, 6);
    expect(s.y).toBeCloseTo(1.7, 6);
  });

  it("is entered only from below: no door but the bathroom's, a floor-length window where the door was (treefix AC-02)", async () => {
    const doc = await house("Tree house");
    const doors = Object.values(doc.openings).filter((o) => OPENING_KINDS[o.kind].group === "doors");
    expect(doors.map((o) => o.kind)).toEqual(["pocket"]);
    expect(placed(doc, "stairFromBelow")).toHaveLength(1);
    const east = Object.values(doc.openings).filter((o) => o.kind === "window" && centreOf(doc, o).x > 8.2 && Math.abs(centreOf(doc, o).y - 2.4) < 0.01);
    const low = east.filter((o) => openingRange(doc, o.id)?.bottom === 0);
    expect(low).toHaveLength(1);
    expect(low[0]?.width).toBeCloseTo(0.8, 6);
  });

  it("has a wall light on the loft over the bed's head, above the west window (treefix AC-05)", async () => {
    const doc = await house("Tree house");
    const [bed] = placed(doc, "mattress");
    const [light] = placed(doc, "wallLight");
    const b = bed ? placementCentre(doc, bed) : null;
    const l = light ? placementCentre(doc, light) : null;
    if (!bed || !light || !b || !l) throw new Error("no bed or wall light");
    expect(light.deck).toBe(bed.deck);
    const west = Object.values(doc.openings).find((o) => o.kind === "window" && centreOf(doc, o).x < 0.1);
    const head = west ? openingRange(doc, west.id)?.top : undefined;
    if (head === undefined) throw new Error("no west window");
    expect(placementRange(doc, light.id)?.bottom).toBeGreaterThan(head);
    expect(l.x).toBeLessThan(b.x); // the head end: the mattress's back, toward the west gable
    expect(Math.abs(l.y - b.y)).toBeLessThan(0.05);
  });

  it("has no piece reaching into the roof's members (treefix AC-04)", async () => {
    expect(intoMembers(await house("Tree house"))).toEqual([]);
  });

  it("drops a new wall light over the loft bed's head under the end rafter, at 1.353 where 1.354 meets it (dropclear AC-02)", async () => {
    const doc = await house("Tree house");
    const [light] = placed(doc, "wallLight");
    if (!light) throw new Error("no wall light");
    const rest = Object.fromEntries(Object.entries(doc.placements).filter(([id]) => id !== light.id));
    const drop = droppedElevation({ ...doc, placements: rest }, { kind: "wallLight", state: light.state, at: light.at, rotation: light.rotation, config: light.config, surface: light.deck, w: 0.12, d: 0.12, h: 0.22, z: 1.7 });
    expect(drop).toEqual({ z: 1.353, under: null, member: "rafter" });
    const at = (z: number): Document => ({ ...doc, objects: { ...doc.objects, [light.object]: { ...doc.objects[light.object]!, z: { [light.config]: z } } } });
    expect(intoMembers(at(drop?.z ?? 0))).toEqual([]);
    expect(intoMembers(at(1.354))).toEqual(["wallLight into a rafter"]);
  });
});

/** An opening's centre on the plan, along its wall from joint a. */
function centreOf(doc: Document, o: Opening): { x: number; y: number } {
  const w = doc.walls[o.wall];
  const a = w ? doc.joints[w.a] : undefined;
  const b = w ? doc.joints[w.b] : undefined;
  if (!a || !b) throw new Error(`no wall for ${o.id}`);
  const t = (o.offset + o.width / 2) / Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** The openings in a dormer's front: on a wall under it, centred within its width (the front is on the walls' outer face). */
function frontOpenings(doc: Document): Opening[][] {
  return dormerViews(doc).map((v) => {
    const [a, b] = v.front;
    const along = (p: { x: number; y: number }): number => (a.x === b.x ? p.y : p.x);
    const [lo, hi] = [Math.min(along(a), along(b)), Math.max(along(a), along(b))];
    const off = (p: { x: number; y: number }): number => (a.x === b.x ? Math.abs(p.x - a.x) : Math.abs(p.y - a.y));
    return Object.values(doc.openings).filter((o) => {
      const c = centreOf(doc, o);
      return along(c) > lo && along(c) < hi && off(c) < 0.5;
    });
  });
}

describe("Attic home (houses AC-03)", () => {
  it("has no piece reaching into the roof's members (treefix AC-04)", async () => {
    expect(intoMembers(await house("Attic home"))).toEqual([]);
  });

  it("has its eaves at or under 1.20 m on a gable", async () => {
    const roof = roofOf(await house("Attic home"));
    expect(roof.shape).toBe("gable");
    expect(roof.height).toBeLessThanOrEqual(1.2);
  });

  it("has two or more dormers, each with a window in its front, one of them floor-length or a door", async () => {
    const fronts = frontOpenings(await house("Attic home"));
    expect(fronts.length).toBeGreaterThanOrEqual(2);
    for (const front of fronts) expect(front.some((o) => o.kind === "window" || o.kind === "casement" || o.kind === "twoLeaf")).toBe(true);
    expect(fronts.some((front) => front.some((o) => o.sill <= 0.3))).toBe(true);
  });

  it("has three plain roof windows, as Paolo drew them (atticfix AC-01)", async () => {
    const types = Object.values((await house("Attic home")).roofWindows).map((w) => w.type ?? "plain"); // a plain window stores no type
    expect(types).toEqual(["plain", "plain", "plain"]);
  });

  it("is entered only from below: no door in an outside wall, one stair from below, in the hall (atticfix AC-02)", async () => {
    const doc = await house("Attic home");
    const doors = Object.values(doc.openings).filter((o) => OPENING_KINDS[o.kind].group === "doors");
    expect(doors.map((o) => o.kind)).toEqual(["pocket", "pocket"]);
    const stairs = placed(doc, "stairFromBelow");
    expect(stairs).toHaveLength(1);
    const [stair] = stairs;
    if (!stair) throw new Error("no stair from below");
    expect(roomAt(doc, stair)).toBe(roomNamed(doc, "Hall"));
  });

  it("keeps the living room's plant 1.60 tall, between two rafters (atticfix AC-03)", async () => {
    const doc = await house("Attic home");
    const plants = placed(doc, "plant").filter((p) => roomAt(doc, p) === roomNamed(doc, "Living room"));
    expect(plants).toHaveLength(1);
    const [plant] = plants;
    if (!plant) throw new Error("no plant");
    expect(placementRange(doc, plant.id)?.top).toBeCloseTo(1.6, 6);
    expect(intoMembers(doc)).toEqual([]);
  });

  it("has a window to the ceiling", async () => {
    const doc = await house("Attic home");
    expect(Object.values(doc.openings).some((o) => o.head === "ceiling")).toBe(true);
  });

  it("has the roof's structure on", async () => {
    expect(Object.values((await house("Attic home")).ceilings)[0]?.structure).toBeTruthy();
  });

  it("has a bed whose sit-up room the roof clears, in every layout", async () => {
    const doc = await house("Attic home");
    for (const state of Object.keys(doc.states)) {
      const beds = Object.values(doc.placements).filter((p) => p.state === state && sitUpArea(doc, p.id) !== null);
      expect(beds.length, state).toBeGreaterThan(0);
      for (const bed of beds) {
        const area = sitUpArea(doc, bed.id);
        const need = sitUpHeadroom(doc, bed.id);
        if (!area || need === null) throw new Error("no sit-up area");
        expect(ceilingOver(doc, area)).toBeGreaterThanOrEqual(need);
      }
    }
  });

  it("has one section, through a dormer", async () => {
    const doc = await house("Attic home");
    const sections = Object.values(doc.sections);
    expect(sections).toHaveLength(1);
    const [s] = sections;
    if (!s) throw new Error("no section");
    const crosses = dormerViews(doc).some((v) => {
      const xs = v.rect.map((p) => p.x);
      const ys = v.rect.map((p) => p.y);
      const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      return s.a.x === s.b.x ? s.a.x > Math.min(...xs) && s.a.x < Math.max(...xs) : mid.y > Math.min(...ys) && s.a.y === s.b.y && s.a.y < Math.max(...ys);
    });
    expect(crosses).toBe(true);
  });
});
