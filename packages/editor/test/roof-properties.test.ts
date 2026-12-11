import { describe, expect, it } from "vitest";
import { CEILING_ID, ceilingAtPoint, emptyDocument, execute, highSide, rectangleRoom, roofOf, unwrap, type Document, type Falls } from "@fm/domain";
import type { Field } from "../src/view/view-model-types";
import { clearRoomDoc, roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { setField } from "./scene-readers";

// The Ceiling section with a roof (roofs.03, .04, .14, .15; AC-02, AC-11). roomDoc is a 6 × 4 room of 0.20 m walls on
// centrelines 0–6 and 0–4: an outer box of 6.20 × 4.20.

const fields = (shell: FakeShell): Field[] => shell.view().ceiling ?? [];
const byId = (shell: FakeShell, id: string): Field | undefined => fields(shell).find((f) => f.id === id);
const rows = (shell: FakeShell): [string, string, string][] => fields(shell).filter((f) => f.section !== "Roof").map((f) => [f.id, f.label, f.value]); // the Ceiling section (the Roof section is tested apart)
const shell = (): FakeShell => FakeShell.withDocument(roomDoc());
const doc = (s: FakeShell): Document => s.doc();

describe("the Ceiling section, flat", () => {
  it("shows the preset, the shape and the height, with Shed and Gable enabled", () => {
    const s = shell();
    expect(rows(s)).toEqual([["ceiling.preset", "Preset", "custom"], ["ceiling.shape", "Shape", "flat"], ["ceiling.height", "Height", "2.50"]]);
    expect(byId(s, "ceiling.shape")?.options).toEqual([{ value: "flat", label: "Flat" }, { value: "shed", label: "Shed" }, { value: "gable", label: "Gable" }]);
    expect(byId(s, "ceiling.preset")?.options?.map((o) => o.label)).toEqual(["Tiny house shed", "Tiny house gable", "Small home shed", "Small home gable", "A-frame", "Custom"]);
  });
});

describe("the A-frame preset (attic.19)", () => {
  it("the A-frame preset sets an eave-0 gable at 60°, its Ridge 3.46 (AC-13)", () => {
    let d = emptyDocument();
    for (const cmd of rectangleRoom({ x: 0.1, y: 0.1 }, 5.8, 3.8)) d = unwrap(execute(d, cmd)).doc; // an outer box of 6 × 4 (roomDoc's 6.20 × 4.20 reads 3.64)
    const s = FakeShell.withDocument(d);
    setField(s, "ceiling.preset", "aFrame");
    expect(roofOf(doc(s))).toMatchObject({ shape: "gable", height: 0, pitch: 60 });
    expect(byId(s, "ceiling.preset")?.value).toBe("aFrame");
    expect(byId(s, "ceiling.height")?.value).toBe("0.00");
    expect(byId(s, "ceiling.highSide")?.value).toBe("3.46");
    setField(s, "ceiling.pitch", "55");
    expect(byId(s, "ceiling.preset")?.value).toBe("custom");
  });
});

describe("the pressed Flat button on a ceiling never shaped (knownbugs AC-05)", () => {
  it("changes nothing and adds no undo step, so a first Shed still falls across the short span", () => {
    const s = shell();
    const before = doc(s);
    setField(s, "ceiling.shape", "flat");
    expect(doc(s).ceilings).toEqual(before.ceilings);
    expect(s.view().canUndo).toBe(false);
    setField(s, "ceiling.shape", "shed");
    expect(roofOf(doc(s)).falls).toBe("-y"); // the 6.20 × 4.20 box is shorter along y
  });
});

describe("Flat from a slope whose eave is under 1.00 m (attic.06, .31)", () => {
  it("toasts the domain's sentence and keeps the gable", () => {
    const s = FakeShell.withDocument({ ...roomDoc(), ceilings: { [CEILING_ID]: { id: CEILING_ID, height: 0.5, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 } } }); // built directly: no Eaves edit
    setField(s, "ceiling.shape", "flat");
    expect(s.view().toast).toBe("A flat ceiling is at least 1.00 m: raise the eaves first");
    expect(roofOf(doc(s)).shape).toBe("gable");
  });
});

describe("a shed", () => {
  it("shows Low side, Low wall, Pitch with its other units, High wall and Overhang", () => {
    const s = shell();
    setField(s, "ceiling.shape", "shed");
    expect(rows(s)).toEqual([
      ["ceiling.preset", "Preset", "smallShed"], // 2.50 at 10° is the Small home shed
      ["ceiling.shape", "Shape", "shed"],
      ["ceiling.falls", "Low side", "-y"],
      ["ceiling.height", "Low wall", "2.50"],
      ["ceiling.pitch", "Pitch", "10.0"],
      ["ceiling.pitchAs", "", "17.6% · 2.1/12"],
      ["ceiling.highSide", "High wall", "3.24"],
      ["ceiling.overhang", "Overhang", "0.30"],
    ]);
    expect(byId(s, "ceiling.falls")?.options).toEqual([{ value: "-y", label: "Bottom" }, { value: "+y", label: "Top" }, { value: "-x", label: "Left" }, { value: "+x", label: "Right" }]);
    expect(byId(s, "ceiling.pitchAs")?.readOnly).toBe(true);
  });

  it("typing each field follows the edit rule (AC-02)", () => {
    const s = shell();
    setField(s, "ceiling.shape", "shed");
    setField(s, "ceiling.pitch", "12");
    expect(roofOf(doc(s))).toMatchObject({ height: 2.5, pitch: 12 });
    setField(s, "ceiling.highSide", "3.4");
    expect(roofOf(doc(s)).height).toBe(2.5);
    expect(highSide(doc(s))).toBe(3.4);
    setField(s, "ceiling.height", "2.6");
    expect(highSide(doc(s))).toBe(3.4); // the eave keeps the high wall (attic.07)
    expect(roofOf(doc(s)).pitch).toBeCloseTo(10.8, 1); // atan(0.8 / 4.2)
    setField(s, "ceiling.falls", "+x");
    expect(roofOf(doc(s)).falls).toBe("+x");
    setField(s, "ceiling.overhang", "0");
    expect(roofOf(doc(s)).overhang).toBe(0);
  });

  it("a preset sets the shape, the low side and the pitch, and shows as picked", () => {
    const s = shell();
    setField(s, "ceiling.preset", "tinyShed");
    expect(roofOf(doc(s))).toMatchObject({ shape: "shed", height: 2.75, pitch: 10 });
    expect(byId(s, "ceiling.preset")?.value).toBe("tinyShed");
    setField(s, "ceiling.pitch", "11");
    expect(byId(s, "ceiling.preset")?.value).toBe("custom");
  });

  it("refuses a pitch over 60° with the domain's text", () => {
    const s = shell();
    setField(s, "ceiling.shape", "shed");
    setField(s, "ceiling.pitch", "61");
    expect(s.view().toast).toBe("The pitch must be between 1° and 60°");
  });
});

describe("the Eaves alone (attic.07, .23)", () => {
  it("Eaves alone keeps the Ridge and the Pitch follows (AC-03)", () => {
    const s = FakeShell.withDocument(withCommands(clearRoomDoc(5.6, 3.6, "a"), { type: "setCeiling", shape: "gable", height: 2.3, highSide: 3.7 })); // a 6.00 × 4.00 box
    setField(s, "ceiling.height", "0.3");
    expect([byId(s, "ceiling.height")?.value, byId(s, "ceiling.pitch")?.value, byId(s, "ceiling.highSide")?.value, byId(s, "ceiling.preset")?.value]).toEqual(["0.30", "59.5", "3.70", "custom"]);
    setField(s, "ceiling.height", "0.2");
    expect(s.view().toast).toBe("The pitch would be 60.3°; it must be between 1° and 60°");
    expect([byId(s, "ceiling.height")?.value, byId(s, "ceiling.pitch")?.value, byId(s, "ceiling.highSide")?.value]).toEqual(["0.30", "59.5", "3.70"]);
    setField(s, "ceiling.height", "3.7");
    expect(s.view().toast).toBe("The eaves would reach the ridge at 3.70 m");
    expect(byId(s, "ceiling.height")?.value).toBe("0.30");
  });
});

describe("a gable", () => {
  it("shows Ridge along, Eaves and Ridge, with the length and width of the box", () => {
    const s = shell();
    setField(s, "ceiling.preset", "smallGable");
    expect(rows(s).map(([id, label]) => [id, label])).toEqual([
      ["ceiling.preset", "Preset"], ["ceiling.shape", "Shape"], ["ceiling.ridge", "Ridge along"], ["ceiling.ends", "Ends"], ["ceiling.height", "Eaves"],
      ["ceiling.pitch", "Pitch"], ["ceiling.pitchAs", ""], ["ceiling.highSide", "Ridge"], ["ceiling.overhang", "Overhang"],
    ]);
    expect(byId(s, "ceiling.ridge")?.options).toEqual([{ value: "x", label: "Length" }, { value: "y", label: "Width" }]);
    expect(byId(s, "ceiling.ridge")?.value).toBe("x");
    setField(s, "ceiling.ridge", "y");
    expect(roofOf(doc(s)).falls).toBe("-x");
    setField(s, "ceiling.ridge", "y"); // already across x: kept
    expect(roofOf(doc(s)).falls).toBe("-x");
  });
});

describe("a gable's ends (attic.17, .24)", () => {
  /** An eave-0 gable at 45° over an outer box 0..6 × 0..4. */
  const atticDoc = (falls: Falls): Document =>
    withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 5.8, 3.8), { type: "setCeiling", shape: "gable", falls, height: 0, pitch: 45 });
  const labels = (s: FakeShell): string[] | undefined => byId(s, "ceiling.ends")?.options?.map((o) => o.label);

  it("a gable shows Ends after Ridge along, named by the plan's sides; a shed and Flat show none (AC-13)", () => {
    const s = shell();
    setField(s, "ceiling.preset", "smallGable");
    expect(fields(s).filter((f) => f.section !== "Roof").map((f) => f.id)).toEqual([
      "ceiling.preset", "ceiling.shape", "ceiling.ridge", "ceiling.ends", "ceiling.height", "ceiling.pitch", "ceiling.pitchAs", "ceiling.highSide", "ceiling.overhang",
    ]);
    expect([byId(s, "ceiling.ends")?.label, byId(s, "ceiling.ends")?.value]).toEqual(["Ends", "gables"]);
    expect(byId(s, "ceiling.ends")?.options).toEqual([
      { value: "gables", label: "Gables" }, { value: "hipStart", label: "Hip on the left" }, { value: "hipEnd", label: "Hip on the right" }, { value: "hips", label: "Hips" },
    ]);
    setField(s, "ceiling.shape", "shed");
    expect(byId(s, "ceiling.ends")).toBeUndefined();
    setField(s, "ceiling.shape", "flat");
    expect(byId(s, "ceiling.ends")).toBeUndefined();
  });

  it("Ends set a hip on the left, and Hips read the Ridge 2.00 (AC-04)", () => {
    const s = FakeShell.withDocument(atticDoc("-y"));
    setField(s, "ceiling.ends", "hipStart");
    expect(ceilingAtPoint(doc(s), { x: 0.5, y: 2 })).toBe(0.5);
    expect(byId(s, "ceiling.ends")?.value).toBe("hipStart");
    setField(s, "ceiling.ends", "hips");
    expect(byId(s, "ceiling.highSide")?.value).toBe("2.00");
  });

  it("Hips on a house short along its ridge read the Ridge 2.00, nothing refused (AC-12)", () => {
    const s = FakeShell.withDocument(atticDoc("-x")); // the ridge along y, 4 m long
    expect(byId(s, "ceiling.highSide")?.value).toBe("3.00");
    setField(s, "ceiling.ends", "hips");
    expect(byId(s, "ceiling.highSide")?.value).toBe("2.00");
    expect(s.view().toast).toBeNull();
    expect(roofOf(doc(s)).ends).toBe("hips");
  });

  it("flipping Ridge along turns Hip on the left into Hip on the bottom, and back (AC-13)", () => {
    const s = FakeShell.withDocument(atticDoc("-y"));
    setField(s, "ceiling.ends", "hipStart");
    setField(s, "ceiling.ridge", "y");
    expect(byId(s, "ceiling.ends")?.value).toBe("hipStart");
    expect(labels(s)).toEqual(["Gables", "Hip on the bottom", "Hip on the top", "Hips"]);
    setField(s, "ceiling.ridge", "x");
    expect(labels(s)?.[1]).toBe("Hip on the left");
    expect(byId(s, "ceiling.ends")?.value).toBe("hipStart");
  });

  it("Shed and back keeps the hip (AC-13)", () => {
    const s = FakeShell.withDocument(atticDoc("-y"));
    setField(s, "ceiling.ends", "hipStart");
    setField(s, "ceiling.shape", "shed");
    setField(s, "ceiling.shape", "gable");
    expect(byId(s, "ceiling.ends")?.value).toBe("hipStart");
  });

  it("a preset sets Gables, a hipped roof reads Custom (AC-13)", () => {
    const s = shell();
    setField(s, "ceiling.preset", "smallGable");
    setField(s, "ceiling.ends", "hipStart");
    expect(byId(s, "ceiling.preset")?.value).toBe("custom");
    setField(s, "ceiling.preset", "smallGable");
    expect(roofOf(doc(s)).ends).toBe("gables");
    expect(byId(s, "ceiling.preset")?.value).toBe("smallGable");
  });
});
