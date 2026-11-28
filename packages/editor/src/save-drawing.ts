import { toStored } from "@fm/domain";
import { markSavedToFile } from "./document/local-document";
import { visibleDoc } from "./document/open-document";
import { exportFileName } from "./export/panel";
import type { EditorState, Step } from "./state";

// Saving to a file (spec: collaboration): in local mode, Save or Cmd+S downloads `<name>.flatmate.json` holding the
// name and the stored document, the shape a sample's file has, and the drawing counts as saved until its next edit.
// Server mode saves through the server, so there is nothing to do.

export function onSaveDrawing(state: EditorState): Step {
  const d = state.document;
  if (state.mode !== "local" || d === null || d.kind !== "local") return { state, effects: [] };
  const name = d.project.name;
  return {
    state: { ...state, document: markSavedToFile(d) },
    effects: [{ type: "saveFile", name: exportFileName(name, "flatmate.json"), content: { kind: "drawing", name, stored: toStored(visibleDoc(d)) } }],
  };
}
