import { DEFAULT_ROOF_WINDOW, ROOF_WINDOW_PRESETS, roofWindowView, type Command } from "@fm/domain";
import { NO_DRAWING } from "./session";
import { allCreatedIn, fail, type ToolKit } from "./tool-kit";
import type { DrawingTools } from "./tool-types";

// Roof windows (roofwin.10, .34): add_roof_window is one addRoofWindow, its centre on the plan, a preset or a width and
// a length (Large by default), its id read from the patch; set_roof_window is one setRoofWindow, what is left out kept.
// Both run the domain's commands, as the Opening tool does, so every refusal is the domain's line; windows are found
// through roofWindowView, never the table.

type RoofWindowTools = Pick<DrawingTools, "addRoofWindow" | "setRoofWindow">;
type PresetId = (typeof ROOF_WINDOW_PRESETS)[number]["id"];

/** The sizes asked for: a preset's, then a width or length given beside it; null when neither is given. */
function sizes(preset: PresetId | undefined, width: number | undefined, length: number | undefined): { w?: number; l?: number } {
  const p = ROOF_WINDOW_PRESETS.find((q) => q.id === preset);
  return { ...(p ? { w: p.w, l: p.l } : {}), ...(width === undefined ? {} : { w: width }), ...(length === undefined ? {} : { l: length }) };
}

export function roofWindowTools({ session, edit }: ToolKit): RoofWindowTools {
  return {
    async addRoofWindow({ centre, preset, width, length }) {
      const s = sizes(preset, width, length);
      const command: Command = { type: "addRoofWindow", opId: session.newId(), at: centre, w: s.w ?? DEFAULT_ROOF_WINDOW.w, l: s.l ?? DEFAULT_ROOF_WINDOW.l };
      return edit(command, () => centre, (patch) => {
        const [roofWindow] = allCreatedIn(patch, "roofWindows");
        return roofWindow === undefined ? {} : { roofWindow };
      });
    },
    async setRoofWindow({ window, centre, preset, width, length }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if (roofWindowView(doc, window) === null) return fail(`No roof window has the id ${window}`);
      const command: Command = { type: "setRoofWindow", id: window, ...(centre === undefined ? {} : { at: centre }), ...sizes(preset, width, length) };
      return edit(command, () => {
        const after = session.drawing();
        return (after && roofWindowView(after, window)?.at) ?? null;
      }, () => ({ roofWindow: window }));
    },
  };
}
