import type { PanelProps } from "./types";

/**
 * The top of the palette column (ux-polish item 7): the drawing's name and its save status; in local mode, Open…, which
 * picks a drawing file, and Save, which downloads the drawing as one (spec: collaboration).
 */
export function ProjectHead({ view, send }: PanelProps) {
  const project = view.project;
  return (
    <div className={`side-head project-head${project?.canSaveFile === true ? " has-file" : ""}`} data-testid="project-head">
      <span className="app-logo" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 17V3h14v14z M10 3v8" />
        </svg>
      </span>
      <span className="project-title">
        <span className="project-name" data-testid="project-name">{project?.name ?? "No drawing open"}</span>
        {project !== null ? (
          <span className="project-status" data-testid="project-status" data-status={project.status}>{project.status}</span>
        ) : null}
      </span>
      {project?.canSaveFile === true ? (
        <span className="project-file">
          <button type="button" className="project-file-button" data-testid="open-drawing" title="Open a drawing file (⌘O)" onClick={() => send({ type: "openDrawingFile" })}>
            Open…
          </button>
          <button type="button" className="project-file-button" data-testid="save-drawing" title="Save this drawing to a file (⌘S)" onClick={() => send({ type: "saveDrawing" })}>
            Save
          </button>
        </span>
      ) : null}
    </div>
  );
}
