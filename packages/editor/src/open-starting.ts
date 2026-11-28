import { boxOf, fromStored, upgradeStored, validateDocument, type Document } from "@fm/domain";
import type { StoredDocument } from "@fm/protocol";
import { frameBox } from "./camera";
import { createLocalDocument } from "./document/local-document";
import type { Host } from "./ports/host";
import { followCamera } from "./pointer";
import { closeDocument } from "./session";
import type { EditorState, Step } from "./state";
import { showToast } from "./toast";
import { FRAME_MARGIN_PX } from "./underlay";

/** The toast when a starting drawing can't be opened: the shell sends its name, or its slug when its file didn't load. */
export function startingFailed(name: string): string {
  return `Couldn't open "${name}": showing an empty drawing.`;
}

/**
 * A drawing handed over at start (spec: collaboration, local mode): in local mode, while the drawing has no edit, it
 * replaces "Untitled", named and framed on its walls. It is upgraded, converted and validated as a server snapshot is,
 * so a drawing that isn't valid never opens: "Untitled" stays, with a toast. Ignored otherwise.
 */
export function onOpenStarting(state: EditorState, name: string, stored: StoredDocument | null, host: Host): Step {
  const d = state.document;
  if (state.mode !== "local" || d === null || d.kind !== "local" || d.revision > 0) return { state, effects: [] };
  const doc = stored === null ? null : startingDocument(stored);
  if (doc === null) return showToast(state, startingFailed(name), host);
  return openFramed(state, name, doc, host);
}

/** `doc` as the local drawing, named, with no edits and a fresh history, framed on its walls (spec: collaboration). */
export function openFramed(state: EditorState, name: string, doc: Document, host: Host): Step {
  const opened: EditorState = { ...closeDocument(state), pendingOpen: null, document: createLocalDocument({ id: "local", name }, host.newId(), doc) };
  const points = Object.values(doc.joints);
  if (points.length === 0) return { state: opened, effects: [] };
  return followCamera({ ...opened, camera: frameBox(opened.camera, boxOf(points), FRAME_MARGIN_PX) }, host);
}

/** A stored drawing as an open would take it: upgraded, converted and valid, or null (as a server snapshot is checked). */
export function startingDocument(stored: StoredDocument): Document | null {
  const parsed = fromStored(upgradeStored(stored));
  if (!parsed.ok) return null;
  return validateDocument(parsed.value).ok ? parsed.value : null;
}
