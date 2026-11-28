import type { PanelProps } from "./types";

/**
 * A drawing file opened over unsaved edits (spec: collaboration): the note asks before it replaces them. A plain element
 * over the canvas, not the browser's confirm.
 */
export function ReplaceNote({ view, send }: PanelProps) {
  const note = view.replaceNote;
  if (note === null) return null;
  return (
    <div className="replace-note" data-testid="replace-note" role="alertdialog" aria-labelledby="replace-note-text">
      <p id="replace-note-text">
        Replace this drawing? Its edits aren't saved.
        <span className="replace-note-file">Opening “{note.name}”</span>
      </p>
      <div className="replace-note-actions">
        <button type="button" data-testid="keep-drawing" onClick={() => send({ type: "keepDrawing" })}>Cancel</button>
        <button type="button" className="replace-note-primary" data-testid="replace-drawing" onClick={() => send({ type: "replaceDrawing" })}>Replace</button>
      </div>
    </div>
  );
}
