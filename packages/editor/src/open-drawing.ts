import type { StoredDocument } from "@fm/protocol";
import { isDirty } from "./document/open-document";
import { openFramed, startingDocument } from "./open-starting";
import type { Host } from "./ports/host";
import type { EditorState, Step } from "./state";
import { showToast } from "./toast";

// Opening a drawing file (spec: collaboration, local mode). Open… or Cmd+O asks the shell for a file; it comes back as
// `openDrawing`, checked as a starting drawing is. It opens named and framed, or, over unsaved edits, waits in
// `pendingOpen` while the replace note asks. A file that can't be read leaves the drawing as it was, with a toast.

/** The toast when a picked file can't be opened. */
export function openFailed(fileName: string): string {
  return `Couldn't open "${fileName}": it isn't a drawing Flatmate can read.`;
}

const isLocal = (state: EditorState): boolean => state.mode === "local" && state.document?.kind === "local";

/** Open… and Cmd+O: the shell's file picker, in local mode. */
export function chooseDrawingFile(state: EditorState): Step {
  return { state, effects: isLocal(state) ? [{ type: "chooseDrawingFile" }] : [] };
}

export function onOpenDrawing(state: EditorState, fileName: string, name: string | null, stored: StoredDocument | null, host: Host): Step {
  const d = state.document;
  if (!isLocal(state) || d === null) return { state, effects: [] };
  const doc = stored === null ? null : startingDocument(stored);
  if (doc === null) return showToast(state, openFailed(fileName), host);
  const title = name !== null && name.trim() !== "" ? name : fileName.replace(/\.flatmate\.json$|\.json$/i, "");
  if (isDirty(d)) return { state: { ...state, pendingOpen: { name: title, doc } }, effects: [] };
  return openFramed(state, title, doc, host);
}

/** The replace note's answer: Replace opens the held file; Cancel drops it and keeps the edits. */
export function answerReplace(state: EditorState, replace: boolean, host: Host): Step {
  const held = state.pendingOpen;
  if (held === null || !isLocal(state)) return { state: { ...state, pendingOpen: null }, effects: [] };
  return replace ? openFramed(state, held.name, held.doc, host) : { state: { ...state, pendingOpen: null }, effects: [] };
}
