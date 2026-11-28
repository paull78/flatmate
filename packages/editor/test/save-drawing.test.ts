import { describe, expect, it } from "vitest";
import { toStored } from "@fm/domain";
import type { Command } from "@fm/domain";
import { isDirty, status, visibleDoc } from "../src/document/open-document";
import type { Event } from "../src/ports/events";
import type { EditorState } from "../src/state";
import { update } from "../src/update";
import { buildViewModel } from "../src/view/view-model";
import { localState, roomDoc, serverState } from "./builders";
import { FakeHost } from "./fake-shell";
import { shared } from "./shared-builders";

// Saving the drawing to a file (spec demo, local mode): Save or Cmd+S downloads `<name>.flatmate.json` holding the name
// and the stored document, and the drawing counts as saved until its next edit. Server mode saves through the server.

const host = new FakeHost();
const SAVE: Event = { type: "ui", action: { type: "saveDrawing" } };
const cmd = (key: string): Event => ({ type: "key", key, mods: { shift: false, ctrl: false, alt: false, meta: true } });
/** A free-standing wall far from the room, `y` metres up, so each edit adds a new one. */
const addWall = (y: number): Command => ({ type: "addWall", opId: `w${y}`, from: { at: { x: 20, y } }, to: { at: { x: 22, y } } });

function named(name: string): EditorState {
  const s = localState(host, roomDoc());
  if (s.document === null) throw new Error("no drawing");
  return { ...s, document: { ...s.document, project: { ...s.document.project, name } } };
}

const edit = (s: EditorState, y = 0): EditorState => update(s, { type: "command", command: addWall(y) }, host).state;
const saveEffects = (effects: readonly { type: string }[]) => effects.filter((e) => e.type === "saveFile");

describe("saveDrawing", () => {
  it("save emits the drawing's file", () => {
    const r = update(named("Studio"), SAVE, host);
    expect(saveEffects(r.effects)).toEqual([
      { type: "saveFile", name: "Studio.flatmate.json", content: { kind: "drawing", name: "Studio", stored: toStored(roomDoc()) } },
    ]);
  });

  it("the file name drops what a file system refuses; the name in the file keeps it", () => {
    const r = update(named("Flat 2/B: east"), SAVE, host);
    expect(saveEffects(r.effects)).toMatchObject([{ name: "Flat 2-B- east.flatmate.json", content: { name: "Flat 2/B: east" } }]);
  });

  it("saves the drawing as it is now, edits included", () => {
    const edited = edit(named("Studio"));
    const r = update(edited, SAVE, host);
    const doc = edited.document === null ? null : visibleDoc(edited.document);
    if (doc === null) throw new Error("no drawing");
    expect(saveEffects(r.effects)).toMatchObject([{ content: { stored: toStored(doc) } }]);
  });

  it("saved after a save, dirty after an edit", () => {
    const edited = edit(named("Studio"));
    expect(edited.document !== null && isDirty(edited.document)).toBe(true);
    const saved = update(edited, SAVE, host).state;
    expect(saved.document !== null && isDirty(saved.document)).toBe(false);
    expect(saved.document !== null && status(saved.document)).toBe("saved to file");
    expect(buildViewModel(saved, host).project).toMatchObject({ status: "saved to file", dirty: false, canSaveFile: true });
    const again = edit(saved, 2);
    expect(again.document !== null && isDirty(again.document)).toBe(true);
    expect(again.document !== null && status(again.document)).toBe("not saved");
  });

  it("an unsaved drawing reads as before", () => {
    const s = named("Studio");
    expect(s.document !== null && status(s.document)).toBe("not saved");
    expect(buildViewModel(s, host).project).toMatchObject({ canSaveFile: true });
  });

  it("Cmd+S saves in local mode", () => {
    const r = update(named("Studio"), cmd("s"), host);
    expect(saveEffects(r.effects)).toMatchObject([{ name: "Studio.flatmate.json" }]);
  });

  it("nothing in server mode: no file, and the head offers none", () => {
    const s: EditorState = { ...serverState(host), document: shared() };
    for (const event of [SAVE, cmd("s")]) {
      const r = update(s, event, host);
      expect(saveEffects(r.effects)).toEqual([]);
      expect(r.state.document).toBe(s.document);
    }
    expect(buildViewModel(s, host).project).toMatchObject({ canSaveFile: false });
  });

  it("nothing with no drawing open", () => {
    const s = serverState(host);
    expect(saveEffects(update(s, SAVE, host).effects)).toEqual([]);
  });
});
