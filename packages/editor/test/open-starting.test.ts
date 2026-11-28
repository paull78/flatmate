import { describe, expect, it } from "vitest";
import { emptyDocument, fromStored, toStored, type Document } from "@fm/domain";
import type { StoredDocument } from "@fm/protocol";
import { DEFAULT_ZOOM, worldToScreen } from "../src/camera";
import { isDirty, visibleDoc } from "../src/document/open-document";
import { startingFailed } from "../src/open-starting";
import type { EditorState } from "../src/state";
import { TOAST_MS, TOAST_TIMER } from "../src/toast";
import { update } from "../src/update";
import { localState, roomDoc, serverState } from "./builders";
import { FakeHost } from "./fake-shell";

// A drawing handed to the editor at start (spec demo: a sample in the demo): opened, named and framed, or "Untitled"
// kept with a toast. Only in local mode, and only while the drawing has no edit.

const open = (state: EditorState, name: string, stored: StoredDocument | null, host = new FakeHost()) =>
  update(state, { type: "openStarting", name, stored }, host);

/** The 6 × 4 room moved far from the start camera, so framing has to move the camera to show it. */
function farRoom(): Document {
  const doc = roomDoc();
  const joints = Object.fromEntries(Object.entries(doc.joints).map(([id, j]) => [id, { ...j, x: j.x + 40, y: j.y + 25 }]));
  return { ...doc, joints };
}

function jointsOnScreen(state: EditorState): boolean {
  const doc = state.document === null ? null : visibleDoc(state.document);
  if (doc === null) return false;
  const { width, height } = state.camera.viewport;
  return Object.values(doc.joints).every((j) => {
    const p = worldToScreen(state.camera, j);
    return p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
  });
}

function withoutWallField(stored: StoredDocument, field: string): StoredDocument {
  const walls = Object.fromEntries(
    Object.entries(stored.walls).map(([id, w]) => [id, { ...Object.fromEntries(Object.entries(w).filter(([k]) => k !== field)), id: w.id }]),
  );
  return { ...stored, walls };
}

function expectFailed(step: ReturnType<typeof open>, name: string): void {
  expect(step.state.document?.project.name).toBe("Untitled");
  expect(step.state.document === null ? null : visibleDoc(step.state.document)).toEqual(emptyDocument());
  expect(step.state.toast?.text).toBe(startingFailed(name));
  expect(step.effects).toContainEqual({ type: "startTimer", timerId: TOAST_TIMER, ms: TOAST_MS });
}

describe("openStarting", () => {
  it("opens a stored document, named", () => {
    const doc = farRoom();
    const r = open(localState(new FakeHost()), "20 ft studio", toStored(doc));
    expect(r.state.document?.kind).toBe("local");
    expect(r.state.document?.project.name).toBe("20 ft studio");
    expect(r.state.document === null ? null : visibleDoc(r.state.document)).toEqual(doc);
    expect(r.state.document?.kind === "local" && r.state.document.revision).toBe(0);
    expect(r.state.document !== null && isDirty(r.state.document)).toBe(false);
    expect(r.state.toast).toBeNull();
  });

  it("frames the walls", () => {
    const start = localState(new FakeHost());
    const r = open(start, "Far", toStored(farRoom()));
    expect(jointsOnScreen(r.state)).toBe(true);
    expect(r.state.camera.center).not.toEqual({ x: 3, y: 2 });
    expect(r.state.camera.viewport).toEqual(start.camera.viewport);
  });

  it("a drawing with no joints keeps the camera", () => {
    const start = localState(new FakeHost());
    const r = open(start, "Empty", toStored(emptyDocument()));
    expect(r.state.document?.project.name).toBe("Empty");
    expect(r.state.camera).toEqual(start.camera);
    expect(r.state.camera.zoom).toBe(DEFAULT_ZOOM);
  });

  it("upgrades an old shape", () => {
    const old = withoutWallField(toStored(roomDoc()), "base"); // walls saved before bases existed
    expect(fromStored(old).ok).toBe(false); // so the upgrade is what opens it
    const r = open(localState(new FakeHost()), "Old", old);
    expect(r.state.document?.project.name).toBe("Old");
    expect(r.state.document === null ? null : visibleDoc(r.state.document)).toEqual(roomDoc());
  });

  it("a document that fails to convert keeps Untitled with the toast", () => {
    const stored = toStored(roomDoc());
    expectFailed(open(localState(new FakeHost()), "Broken", { ...stored, walls: { ...stored.walls, zz: { id: "zz" } } }), "Broken");
  });

  it("a document that breaks an invariant keeps Untitled with the toast", () => {
    const stored = toStored(roomDoc());
    const wall = Object.values(stored.walls)[0];
    const crossing = { ...stored, walls: { ...stored.walls, zz: { ...wall, id: "zz", a: "nope" } } }; // I1: a missing joint
    expect(fromStored(crossing).ok).toBe(true); // it converts; only validation refuses it
    expectFailed(open(localState(new FakeHost()), "Invalid", crossing), "Invalid");
  });

  it("stored null keeps Untitled with the toast naming it", () => {
    expectFailed(open(localState(new FakeHost()), "nope", null), "nope");
  });

  it("is ignored in server mode", () => {
    const start = serverState(new FakeHost());
    const r = open(start, "20 ft studio", toStored(roomDoc()));
    expect(r.state).toBe(start);
    expect(r.effects.filter((e) => e.type !== "render")).toEqual([]); // update always adds its render
  });

  it("is ignored after an edit", () => {
    const host = new FakeHost();
    const edited = update(localState(host), { type: "command", command: { type: "addWall", opId: "w", from: { at: { x: 0, y: 0 } }, to: { at: { x: 2, y: 0 } } } }, host).state;
    expect(edited.document?.kind === "local" && edited.document.revision).toBe(1);
    const r = open(edited, "20 ft studio", toStored(roomDoc()), host);
    expect(r.state.document).toBe(edited.document);
    expect(r.state.toast).toBeNull();
  });

  it("a failure's toast clears after its time", () => {
    const host = new FakeHost();
    const failed = open(localState(host), "nope", null, host).state;
    host.advance(TOAST_MS);
    const r = update(failed, { type: "timerFired", timerId: TOAST_TIMER }, host);
    expect(r.state.toast).toBeNull();
  });
});
