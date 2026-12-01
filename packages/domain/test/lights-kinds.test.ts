import { describe, expect, it } from "vitest";
import { OBJECT_KINDS, emptyDocument, execute, freeFloor, kindOf, kindsSwitchable, placementRange, rectangleRoom, type Command, type Document } from "../src";

// The light kinds (lights step 01, AC-02, AC-10; lights.14): a `light` column naming each light's family, switching
// kind only within it, and the Ceiling light, hung from the ceiling. A 6 × 4 m room of 0.20 m walls on centrelines.

const LIGHT_FAMILIES = ["ceiling", "fan", "wall", "floor"];

const run = (doc: Document, c: Command): Document => {
  const r = execute(doc, c);
  if (!r.ok) throw new Error(`${c.type}: ${r.error.message}`);
  return r.value.doc;
};
const room = (): Document => rectangleRoom({ x: 0, y: 0 }, 6, 4, "c").reduce(run, emptyDocument());
const layout = (doc: Document): string => Object.keys(doc.states)[0] ?? "";

function placed(kind: string, preset?: string): { doc: Document; placement: string } {
  const doc0 = room();
  const doc = run(doc0, { type: "placeObject", opId: "p", state: layout(doc0), object: { kind, ...(preset ? { preset } : {}) }, at: { x: 3, y: 2 }, rotation: 0, deck: null });
  return { doc, placement: Object.keys(doc.placements)[0] ?? "" };
}

describe("the light column", () => {
  it("every kind row has one: null, or a light family", () => {
    for (const k of OBJECT_KINDS) expect(k.light === null || LIGHT_FAMILIES.includes(k.light), k.id).toBe(true);
  });

  it("a light switches kind with no piece that isn't a light, either way", () => {
    const light = kindOf("ceilingLight");
    expect(light?.light).toBe("ceiling");
    if (!light) return;
    for (const k of OBJECT_KINDS.filter((x) => x.light === null && !x.retired)) {
      expect(kindsSwitchable(light, k), `ceilingLight → ${k.id}`).toBe(false);
      expect(kindsSwitchable(k, light), `${k.id} → ceilingLight`).toBe(false);
    }
  });
});

describe("the Ceiling light", () => {
  it("is round, with no front line and no use zone, hung from the ceiling", () => {
    const k = kindOf("ceilingLight");
    expect(k).toMatchObject({ label: "Ceiling light", outline: "round", front: false, sides: { front: false, back: false, left: false, right: false } });
    expect(k?.configs).toEqual([{ id: "standard", label: "Standard", w: 0.35, d: 0.35, zone: null, h: 0.12, z: "ceiling" }]);
  });

  it("its presets are Flush Ø 0.35 and Large Ø 0.60, both 0.12 high, hung; the default is the first", () => {
    const rows = (kindOf("ceilingLight")?.presets ?? []).map((p) => [p.id, p.w, p.d.standard, p.h?.standard, p.z?.standard]);
    expect(rows).toEqual([["Flush", 0.35, 0.35, 0.12, "ceiling"], ["Large", 0.6, 0.6, 0.12, "ceiling"]]);
  });

  it("each preset hangs at 2.38–2.50 under a 2.50 m flat ceiling", () => {
    for (const preset of ["Flush", "Large"]) {
      const { doc, placement } = placed("ceilingLight", preset);
      const range = placementRange(doc, placement);
      expect(range?.bottom, preset).toBeCloseTo(2.38, 9);
      expect(range?.top, preset).toBeCloseTo(2.5, 9);
    }
  });
});

describe("the other ceiling lights (step 08)", () => {
  it.each([
    ["globePendant", "Globe", 0.3, 1.7], ["globePendant", "Large globe", 0.45, 1.7],
    ["domePendant", "Dome", 0.4, 1.7], ["domePendant", "Small dome", 0.25, 1.8],
    ["linearPendant", "120", 1.2, 1.7], ["linearPendant", "90", 0.9, 1.7], ["linearPendant", "150", 1.5, 1.7],
    ["trackLight", "120", 1.2, 2.35], ["trackLight", "60", 0.6, 2.35], ["trackLight", "200", 2.0, 2.35],
  ])("%s %s is %s wide and hangs from %s to 2.50", (kind, preset, w, bottom) => {
    const { doc, placement } = placed(kind, preset);
    expect(Object.values(doc.objects)[0]?.w.standard).toBe(w);
    const range = placementRange(doc, placement);
    expect(range?.bottom).toBeCloseTo(bottom, 9);
    expect(range?.top).toBeCloseTo(2.5, 9);
    expect(kindOf(kind)?.light).toBe("ceiling");
  });

  it("a Globe pendant over a loft bed is refused with both ranges; a Flush light fits over it (AC-03)", () => {
    const doc0 = room();
    const bed = run(doc0, { type: "placeObject", opId: "b", state: layout(doc0), object: { kind: "loftBed" }, at: { x: 3, y: 3 }, rotation: 0, deck: null });
    const over = (kind: string, preset: string): Command => ({ type: "placeObject", opId: "l", state: layout(bed), object: { kind, preset }, at: { x: 3, y: 2.6 }, rotation: 0, deck: null });
    const r = execute(bed, over("globePendant", "Globe"));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toContain("1.70–2.50");
      expect(r.error.message).toContain("1.45–1.80");
    }
    expect(execute(bed, over("ceilingLight", "Flush")).ok).toBe(true);
  });

  it("a Globe pendant switches to a Dome pendant keeping place and width, never to a fan or a sofa (AC-10)", () => {
    const { doc, placement } = placed("globePendant", "Globe");
    const objectId = Object.keys(doc.objects)[0] ?? "";
    const switched = run(doc, { type: "setObjectKind", objectId, kind: "domePendant" });
    expect(switched.objects[objectId]?.kind).toBe("domePendant");
    expect(switched.objects[objectId]?.w.standard).toBe(0.3);
    expect(switched.placements[placement]?.at).toEqual(doc.placements[placement]?.at);
    for (const to of ["ceilingFan", "sofa"]) expect(execute(doc, { type: "setObjectKind", objectId, kind: to }).ok, to).toBe(false);
  });
});

describe("the wall lights and floor lamps (step 12)", () => {
  it.each([
    ["wallLight", "Wall light", 0.12, 1.7, 1.92, "wall"],
    ["candleSconce", "Single", 0.15, 1.6, 1.95, "wall"], ["candleSconce", "Double", 0.35, 1.6, 1.95, "wall"],
    ["floorLamp", "Standard", 0.4, 0, 1.6, "floor"],
    ["tripodLamp", "Tripod", 0.55, 0, 1.55, "floor"],
  ])("%s %s is %s wide and spans %s–%s", (kind, preset, w, bottom, top, family) => {
    const { doc, placement } = placed(kind, preset);
    expect(Object.values(doc.objects)[0]?.w.standard).toBe(w);
    const range = placementRange(doc, placement);
    expect(range?.bottom).toBeCloseTo(bottom, 9);
    expect(range?.top).toBeCloseTo(top, 9);
    expect(kindOf(kind)?.light).toBe(family);
  });

  it("a floor lamp takes free floor; a wall light at 1.70 m takes none", () => {
    const firstRoom = (doc: Document): number => [...freeFloor(doc, layout(doc)).values()][0] ?? Number.NaN;
    const free = (kind: string): number => firstRoom(placed(kind).doc);
    const empty = firstRoom(room());
    expect(free("floorLamp")).toBeLessThan(empty - 0.1);
    expect(free("wallLight")).toBeCloseTo(empty, 6);
  });

  it("a floor lamp stands on a loft at 2.15–3.75 and on a platform at 0.45–2.05 (AC-08)", () => {
    const withDeck = (preset: "loft" | "platform", ceiling: number): Document =>
      [{ type: "setCeiling", height: ceiling } as Command, { type: "addDeck", opId: "d", preset, at: { x: 3, y: 2 }, w: 2, d: 2 } as Command].reduce(run, room());
    for (const [preset, ceiling, bottom] of [["loft", 4.7, 2.15], ["platform", 2.5, 0.45]] as const) {
      const doc = withDeck(preset, ceiling);
      const deck = Object.keys(doc.decks)[0] ?? "";
      const lamp = run(doc, { type: "placeObject", opId: "l", state: layout(doc), object: { kind: "floorLamp" }, at: { x: 3, y: 2.2 }, rotation: 0, deck });
      const range = placementRange(lamp, Object.keys(lamp.placements)[0] ?? "");
      expect(range?.bottom, preset).toBeCloseTo(bottom, 9);
      expect(range?.top, preset).toBeCloseTo(bottom + 1.6, 9);
    }
  });

  it("a Wall light switches to a Candle sconce and a Floor lamp to a Tripod lamp, never across families (AC-10)", () => {
    const can = (from: string, to: string): boolean => {
      const [a, b] = [kindOf(from), kindOf(to)];
      return a !== null && b !== null && kindsSwitchable(a, b);
    };
    expect([can("wallLight", "candleSconce"), can("floorLamp", "tripodLamp")]).toEqual([true, true]);
    expect([can("globePendant", "floorLamp"), can("floorLamp", "wallLight"), can("wallLight", "ceilingLight"), can("floorLamp", "stool")]).toEqual([false, false, false, false]);
  });
});

describe("the Linear pendant (lightlook step 01, AC-01, AC-02)", () => {
  it("is a ceiling light 1.20 × 0.10, 0.80 high, hung from the ceiling, with three presets by length", () => {
    const kind = kindOf("linearPendant");
    expect(kind?.label).toBe("Linear pendant");
    expect(kind?.light).toBe("ceiling");
    expect(kind?.outline).toBe("rect");
    expect(kind?.presets.map((p) => p.id)).toEqual(["120", "90", "150"]);
    const { doc, placement } = placed("linearPendant");
    const object = Object.values(doc.objects)[0];
    expect([object?.w.standard, object?.d.standard]).toEqual([1.2, 0.1]);
    expect(placementRange(doc, placement)?.bottom).toBeCloseTo(1.7, 9);
  });

  it("switches kind with the other ceiling lights only, and no Chandelier is left", () => {
    const can = (from: string, to: string): boolean => {
      const [a, b] = [kindOf(from), kindOf(to)];
      return a !== null && b !== null && kindsSwitchable(a, b);
    };
    expect([can("globePendant", "linearPendant"), can("linearPendant", "trackLight"), can("linearPendant", "floorLamp")]).toEqual([true, true, false]);
    expect(OBJECT_KINDS.some((k) => k.id === "chandelier" || k.label === "Chandelier")).toBe(false);
  });
});
