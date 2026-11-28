import { assertNever } from "@fm/protocol";
import { answerReplace, chooseDrawingFile, onOpenDrawing } from "./open-drawing";
import { onOpenStarting } from "./open-starting";
import type { Event, UiAction } from "./ports/events";
import type { Host } from "./ports/host";
import { onSaveDrawing } from "./save-drawing";
import type { EditorState, Step } from "./state";

// Opening and saving the local drawing (spec: collaboration): a sample at start, a file picked with Open…, and Save.

type OpenEvent = Extract<Event, { type: "openStarting" | "openDrawing" }>;
const FILE_ACTIONS = ["saveDrawing", "openDrawingFile", "replaceDrawing", "keepDrawing"] as const;
type FileAction = Extract<UiAction, { type: (typeof FILE_ACTIONS)[number] }>;

export function isFileAction(action: UiAction): action is FileAction {
  return FILE_ACTIONS.some((type) => type === action.type);
}

export function onOpenEvent(state: EditorState, event: OpenEvent, host: Host): Step {
  return event.type === "openStarting"
    ? onOpenStarting(state, event.name, event.stored, host)
    : onOpenDrawing(state, event.fileName, event.name, event.stored, host);
}

export function onFileAction(state: EditorState, action: FileAction, host: Host): Step {
  switch (action.type) {
    case "saveDrawing":
      return onSaveDrawing(state);
    case "openDrawingFile":
      return chooseDrawingFile(state);
    case "replaceDrawing":
    case "keepDrawing":
      return answerReplace(state, action.type === "replaceDrawing", host);
    default:
      return assertNever(action);
  }
}
