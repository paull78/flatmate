import { describe, expect, it } from "vitest";
import { emptyDocument, toStored, type Command, type Document } from "@fm/domain";
import type { StoredDocument } from "@fm/protocol";
import { isDirty, visibleDoc } from "../src/document/open-document";
import { openFailed } from "../src/open-drawing";
import type { Event } from "../src/ports/events";
import type { EditorState } from "../src/state";
import { update } from "../src/update";
import { buildViewModel } from "../src/view/view-model";
import { localState, roomDoc, serverState } from "./builders";
import { FakeHost } from "./fake-shell";
import { shared } from "./shared-builders";

// Opening a drawing file (spec: collaboration, local mode): Open… or Cmd+O asks the shell for a file, which comes back as
// `openDrawing`. It opens named and framed; over unsaved edits the in-app note asks first; a file that can't be read
// leaves the drawing as it was, with a toast naming the file.

const host = new FakeHost();
const cmd = (key: string): Event => ({ type: "key", key, mods: { shift: false, ctrl: false, alt: false, meta: true } });
const ui = (type: "openDrawingFile" | "replaceDrawing" | "keepDrawing"): Event => ({ type: "ui", action: { type } });
const addWall = (y: number): Command => ({ type: "addWall", opId: `w${y}`, from: { at: { x: 20, y } }, to: { at: { x: 22, y } } });
const edit = (s: EditorState, y = 0): EditorState => update(s, { type: "command", command: addWall(y) }, host).state;

/** The 6 × 4 room moved far from the start camera, so framing has to move the camera to show it. */
function farRoom(): Document {
  const doc = roomDoc();
  return { ...doc, joints: Object.fromEntries(Object.entries(doc.joints).map(([id, j]) => [id, { ...j, x: j.x + 40, y: j.y + 25 }])) };
}

const openFile = (s: EditorState, stored: StoredDocument | null, name: string | null = "Far room", fileName = "Far room.flatmate.json") =>
  update(s, { type: "openDrawing", fileName, name, stored }, host);

const docOf = (s: EditorState) => (s.document === null ? null : visibleDoc(s.document));
const nameOf = (s: EditorState) => s.document?.project.name;

describe("openDrawing", () => {
  it("opens a file over an unedited drawing, named, framed and clean", () => {
    const start = localState(host);
    const r = openFile(start, toStored(farRoom()));
    expect(nameOf(r.state)).toBe("Far room");
    expect(docOf(r.state)).toEqual(farRoom());
    expect(r.state.document !== null && isDirty(r.state.document)).toBe(false);
    expect(r.state.camera.center).not.toEqual(start.camera.center); // framed on the far room
    expect(r.state.toast).toBeNull();
  });

  it("takes the file's name when it has one, else the file name without its extension", () => {
    expect(nameOf(openFile(localState(host), toStored(roomDoc()), null, "Cabin v2.flatmate.json").state)).toBe("Cabin v2");
    expect(nameOf(openFile(localState(host), toStored(roomDoc()), null, "cabin.json").state)).toBe("cabin");
    expect(nameOf(openFile(localState(host), toStored(roomDoc()), "  ", "cabin.json").state)).toBe("cabin");
  });

  it("opens with a fresh undo history", () => {
    const edited = update(edit(localState(host)), ui("keepDrawing"), host).state; // a drawing with an undo step
    const opened = update(openFile(edited, toStored(roomDoc())).state, ui("replaceDrawing"), host).state;
    expect(buildViewModel(opened, host).canUndo).toBe(false);
  });

  it("asks over unsaved edits; Replace opens the file", () => {
    const edited = edit(localState(host));
    const asked = openFile(edited, toStored(farRoom())).state;
    expect(asked.document).toBe(edited.document); // nothing replaced yet
    expect(buildViewModel(asked, host).replaceNote).toEqual({ name: "Far room" });
    const replaced = update(asked, ui("replaceDrawing"), host).state;
    expect(nameOf(replaced)).toBe("Far room");
    expect(docOf(replaced)).toEqual(farRoom());
    expect(buildViewModel(replaced, host).replaceNote).toBeNull();
  });

  it("Cancel keeps the edits and holds nothing", () => {
    const edited = edit(localState(host));
    const kept = update(openFile(edited, toStored(farRoom())).state, ui("keepDrawing"), host).state;
    expect(kept.document).toBe(edited.document);
    expect(buildViewModel(kept, host).replaceNote).toBeNull();
    expect(update(kept, ui("replaceDrawing"), host).state.document).toBe(edited.document); // nothing left to replace with
  });

  it("a saved drawing counts as unedited", () => {
    const saved = update(edit(localState(host)), { type: "ui", action: { type: "saveDrawing" } }, host).state;
    expect(nameOf(openFile(saved, toStored(farRoom())).state)).toBe("Far room");
  });

  it("each failure keeps the drawing with the toast naming the file", () => {
    const stored = toStored(roomDoc());
    const wall = Object.values(stored.walls)[0];
    if (wall === undefined) throw new Error("no wall");
    const unconvertible = { ...stored, walls: { ...stored.walls, zz: { id: "zz" } } };
    const invalid = { ...stored, walls: { ...stored.walls, zz: { ...wall, id: "zz", a: "nope" } } }; // a wall to a missing joint
    for (const start of [localState(host), edit(localState(host))]) {
      for (const bad of [null, unconvertible, invalid]) {
        const r = openFile(start, bad, "Broken", "broken.json");
        expect(r.state.document).toBe(start.document);
        expect(r.state.toast?.text).toBe(openFailed("broken.json"));
        expect(buildViewModel(r.state, host).replaceNote).toBeNull();
      }
    }
    expect(openFailed("broken.json")).toBe('Couldn\'t open "broken.json": it isn\'t a drawing Flatmate can read.');
  });

  it("ignored in server mode", () => {
    const s: EditorState = { ...serverState(host), document: shared() };
    for (const event of [{ type: "openDrawing", fileName: "a.json", name: "A", stored: toStored(roomDoc()) } satisfies Event, ui("replaceDrawing"), ui("keepDrawing")]) {
      expect(update(s, event, host).state.document).toBe(s.document);
    }
  });

  it("Open… and Cmd+O ask the shell for a file in local mode, not in server mode", () => {
    const choose = (s: EditorState, e: Event) => update(s, e, host).effects.filter((x) => x.type === "chooseDrawingFile");
    expect(choose(localState(host), ui("openDrawingFile"))).toEqual([{ type: "chooseDrawingFile" }]);
    expect(choose(localState(host), cmd("o"))).toEqual([{ type: "chooseDrawingFile" }]);
    const server: EditorState = { ...serverState(host), document: shared() };
    expect(choose(server, ui("openDrawingFile"))).toEqual([]);
    expect(choose(server, cmd("o"))).toEqual([]);
  });

  it("an empty file opens as an empty drawing", () => {
    expect(docOf(openFile(localState(host, roomDoc()), toStored(emptyDocument())).state)).toEqual(emptyDocument());
  });
});
