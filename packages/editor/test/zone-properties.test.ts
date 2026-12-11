import { describe, expect, it } from "vitest";
import { emptyDocument, execute, rectangleRoom, unwrap, type Command, type Document } from "@fm/domain";
import type { EditorState } from "../src/state";
import { buildViewModel, type ViewModel } from "../src/view/view-model";
import { labelledDoc, localState, narrowRoomDoc, wallBetween, withCommands, withOrphan } from "./builders";
import { FakeHost, FakeShell } from "./fake-shell";
import { zone } from "./kit";

const host = new FakeHost();
const selecting = (doc: Document, id: string): EditorState => ({ ...localState(host, doc), selection: [zone(id)] });
const values = (vm: ViewModel): string[] => ("fields" in vm.properties ? vm.properties.fields.filter((f) => !f.id.startsWith("walls") && !f.finish).map((f) => f.value) : []); // the Room section (the Walls rows are tested apart)

describe("zone properties (spec: tools)", () => {
  it("shows an editable name and a read-only clear area", () => {
    const shown = buildViewModel(selecting(labelledDoc(), "L1"), host).properties;
    expect(shown.kind === "zone" ? { ...shown, fields: shown.fields.filter((f) => !f.id.startsWith("walls") && !f.finish) } : shown).toEqual({ // detail rows; the summary row is compact-finish.test.ts's
      kind: "zone",
      fields: [
        { id: "name", label: "Name", section: "Room", value: "Room 1", unit: null, readOnly: false },
        { id: "area", label: "Area", section: "Room", value: "10.64 m²", unit: null, readOnly: true },
        expect.objectContaining({ id: "floor", label: "Pattern", section: "Room", value: "none", readOnly: false, inFinish: "row:floor" }),
      ],
    });
  });

  it("gives the domain's reason when the area is unavailable", () => {
    expect(values(buildViewModel(selecting(narrowRoomDoc(), "L1"), host))).toEqual(["Closet", "Area unavailable: unsupported geometry", "none"]);
  });

  it("says when no walls enclose an orphan label", () => {
    expect(values(buildViewModel(selecting(withOrphan(labelledDoc()), "L9"), host))).toEqual(["Lost", "no enclosing walls", "none"]);
  });

  it("follows the selected label through geometry changes", () => {
    const before = labelledDoc();
    const right = wallBetween(before, { x: 6, y: 0 }, { x: 6, y: 4 });
    const after = unwrap(execute(before, { type: "setWallLength", wallId: right, length: 3.5, keep: "a" })).doc;
    expect(values(buildViewModel(selecting(before, "L2"), host))[1]).toBe("10.64 m²");
    expect(values(buildViewModel(selecting(after, "L2"), host))[1]).toBe("9.94 m²");
  });
});

/** AC-05's 8 × 6 m box (inner 0.20–7.80, 0.20–5.80: 42.56 m²), "Attic" (L1), under the ceiling given (the default flat 2.50 without). */
const attic = (...ceiling: Command[]): Document =>
  withCommands(emptyDocument(), ...rectangleRoom({ x: 0.1, y: 0.1 }, 7.8, 5.8, "a"), ...ceiling, { type: "labelZone", id: "L1", at: { x: 4, y: 3 }, name: "Attic", finish: null });
/** A gable at eave 0 and 45°, ridge 3.00 along x: the floor between y 1.50 and 4.50 is under at least 1.50 m. */
const GABLE_0: Command = { type: "setCeiling", shape: "gable", falls: "-y", height: 0, pitch: 45 };
const fieldsOf = (doc: Document) => {
  const shown = buildViewModel(selecting(doc, "L1"), host).properties;
  return "fields" in shown ? shown.fields : [];
};

describe("the area above 1.50 m (attic.12; AC-06)", () => {
  it("an attic room shows \"Above 1.50 m\" after its area (AC-06)", () => {
    const fields = fieldsOf(attic(GABLE_0));
    const at = fields.findIndex((f) => f.id === "area");
    expect(fields[at]).toMatchObject({ id: "area", value: "42.56 m²" });
    expect(fields[at + 1]).toEqual({ id: "above", label: "Above 1.50 m", section: "Room", value: "22.80 m²", unit: null, readOnly: true });
  });

  it("a furnished attic room shows \"Above 1.50 m\" between its area and its free floor (AC-06)", () => {
    const chair: Command = { type: "placeObject", linked: false, deck: null, opId: "c", state: "s0", object: { kind: "chair" }, at: { x: 4, y: 3 } }; // under the ridge
    const room = fieldsOf(withCommands(attic(GABLE_0), chair)).filter((f) => f.section === "Room").map((f) => f.id);
    expect(room.slice(0, 4)).toEqual(["name", "area", "above", "free"]);
  });

  it("a room with the ceiling at least 1.50 m everywhere has no \"Above 1.50 m\" (AC-06)", () => {
    expect(fieldsOf(attic()).map((f) => f.id)).not.toContain("above");
    expect(fieldsOf(attic({ type: "setCeiling", shape: "gable", falls: "-y", height: 2, pitch: 45 })).map((f) => f.id)).not.toContain("above");
    expect(values(buildViewModel(selecting(labelledDoc(), "L1"), host))).toEqual(["Room 1", "10.64 m²", "none"]);
  });

  it("a room whose strip under 1.50 m rounds away shows no \"Above 1.50 m\", as if it had none (attic.62)", () => {
    // A shed at 1.427 m and 20° over the box: a sliver at the low wall is under 1.50 m, and the area above rounds to 42.56 m²,
    // the room's own area, which would read as a mistake beside it.
    const sliver: Command = { type: "setCeiling", shape: "shed", falls: "-y", height: 1.427, pitch: 20 };
    expect(fieldsOf(attic(sliver)).map((f) => f.id)).not.toContain("above");
  });

  it("a room wholly under 1.50 m shows 0.00 m²", () => {
    expect(fieldsOf(attic({ type: "setCeiling", height: 1.2 })).find((f) => f.id === "above")?.value).toBe("0.00 m²");
  });
});

describe("renaming through setField (spec: tools)", () => {
  it("renames the selected zone as one undoable edit", () => {
    const shell = FakeShell.withDocument(labelledDoc());
    shell.click({ x: 1, y: 3 });
    shell.ui({ type: "setField", fieldId: "name", value: "Kitchen" });
    expect(shell.doc().zoneLabels.L1?.name).toBe("Kitchen");
    expect(values(shell.view())).toEqual(["Kitchen", "10.64 m²", "none"]);
    expect(shell.state.undo.past).toHaveLength(1);
    shell.key("z", { meta: true });
    expect(shell.doc().zoneLabels.L1?.name).toBe("Room 1");
  });

  it("renames an orphan label selected through its tag", () => {
    const shell = FakeShell.withDocument(withOrphan(labelledDoc()));
    shell.click({ x: 8.5, y: 6.1 });
    shell.ui({ type: "setField", fieldId: "name", value: "Storage" });
    expect(shell.doc().zoneLabels.L9?.name).toBe("Storage");
  });

  it("ignores read-only fields and non-zone selections", () => {
    const shell = FakeShell.withDocument(labelledDoc());
    shell.click({ x: 6, y: 1 }); // the right wall
    shell.ui({ type: "setField", fieldId: "name", value: "X" });
    shell.click({ x: 1, y: 3 }); // the left zone
    shell.ui({ type: "setField", fieldId: "area", value: "99" });
    expect(shell.doc()).toEqual(labelledDoc());
    expect(shell.state.undo.past).toHaveLength(0);
  });

  it("refuses a name longer than 200 characters with a toast", () => {
    const shell = FakeShell.withDocument(labelledDoc());
    shell.click({ x: 1, y: 3 });
    shell.ui({ type: "setField", fieldId: "name", value: "x".repeat(201) });
    expect(shell.doc().zoneLabels.L1?.name).toBe("Room 1");
    expect(shell.view().toast).toBe("Name too long");
  });
});
