import { BALCONY_ROOF_WINDOW_PRESETS, DEFAULT_BALCONY_ROOF_WINDOW, DEFAULT_ROOF_WINDOW, ROOF_WINDOW_PRESETS, roofWindowPresets, roofWindowView, type Command, type RoofWindowPreset, type RoofWindowType } from "@fm/domain";
import { NO_DRAWING } from "./session";
import { allCreatedIn, fail, type ToolKit } from "./tool-kit";
import type { DrawingTools, RoofWindowPresetArg } from "./tool-types";

// Roof windows (roofwin.10, .34, balconywin.06, .10): add_roof_window is one addRoofWindow, its centre on the plan, a
// type, a preset or a width and a length (Large of its type by default), its id read from the patch; set_roof_window is
// one setRoofWindow, what is left out kept. Preset ids are unique across types, so a preset alone names its type, and a
// preset of another type than the one given is refused. Both run the domain's commands, as the Opening tool does, so
// every other refusal is the domain's line; windows are found through roofWindowView, never the table.

type RoofWindowTools = Pick<DrawingTools, "addRoofWindow" | "setRoofWindow">;
type Found = { type: RoofWindowType; preset: RoofWindowPreset };
type Asked = { ok: true; type: RoofWindowType | undefined } | { ok: false; error: string };

/** A preset by its id, with the type it belongs to. */
function presetOf(id: RoofWindowPresetArg | undefined): Found | null {
  const plain = ROOF_WINDOW_PRESETS.find((p) => p.id === id);
  if (plain) return { type: "plain", preset: plain };
  const balcony = BALCONY_ROOF_WINDOW_PRESETS.find((p) => p.id === id);
  return balcony ? { type: "balcony", preset: balcony } : null;
}

/** The type asked for: given, or the preset's; refused when the two disagree. */
function typeAsked(type: RoofWindowType | undefined, found: Found | null): Asked {
  if (found === null || type === undefined) return { ok: true, type: type ?? found?.type };
  if (type === found.type) return { ok: true, type };
  const ids = roofWindowPresets(type).map((p) => p.id).join(", ");
  return { ok: false, error: `${found.preset.id} is a ${found.type} window's preset; a ${type} window's are ${ids}` };
}

/** The sizes asked for: a preset's, then a width or length given beside it. */
function sizes(found: Found | null, width: number | undefined, length: number | undefined): { w?: number; l?: number } {
  const p = found?.preset;
  return { ...(p ? { w: p.w, l: p.l } : {}), ...(width === undefined ? {} : { w: width }), ...(length === undefined ? {} : { l: length }) };
}

export function roofWindowTools({ session, edit }: ToolKit): RoofWindowTools {
  return {
    async addRoofWindow({ centre, kind: type, preset, width, length }) {
      const found = presetOf(preset);
      const asked = typeAsked(type, found);
      if (!asked.ok) return fail(asked.error);
      const balcony = asked.type === "balcony";
      const fallback = balcony ? DEFAULT_BALCONY_ROOF_WINDOW : DEFAULT_ROOF_WINDOW;
      const s = sizes(found, width, length);
      const command: Command = { type: "addRoofWindow", opId: session.newId(), at: centre, w: s.w ?? fallback.w, l: s.l ?? fallback.l, ...(balcony ? { windowType: "balcony" } : {}) };
      return edit(command, () => centre, (patch) => {
        const [roofWindow] = allCreatedIn(patch, "roofWindows");
        return roofWindow === undefined ? {} : { roofWindow };
      });
    },
    async setRoofWindow({ roofWindow: window, centre, kind: type, preset, width, length }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if (roofWindowView(doc, window) === null) return fail(`No roof window has the id ${window}`);
      const found = presetOf(preset);
      const asked = typeAsked(type, found);
      if (!asked.ok) return fail(asked.error);
      const command: Command = {
        type: "setRoofWindow", id: window, ...(centre === undefined ? {} : { at: centre }), ...sizes(found, width, length),
        ...(asked.type === undefined ? {} : { windowType: asked.type }),
      };
      return edit(command, () => {
        const after = session.drawing();
        return (after && roofWindowView(after, window)?.at) ?? null;
      }, () => ({ roofWindow: window }));
    },
  };
}
