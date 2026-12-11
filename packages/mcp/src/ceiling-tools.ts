import { ridgeEnds, roofAfter, type CommandOf, type Ends, type Roof } from "@fm/domain";
import { ROOF_PRESETS, type Command } from "@fm/domain";
import { NO_DRAWING } from "./session";
import { fail, type ToolKit } from "./tool-kit";
import type { CeilingArgs, DrawingTools } from "./tool-types";
import { FALLS_OF_WORD } from "./schemas";
import { structureCommand } from "./roof-structure-arg";
import { WORD_OF_FALLS } from "./drawing";

// The ceiling's tool (set_ceiling), part of the building's tools (shell-tools.ts).

export function ceilingTools({ session, edit, editReply }: Pick<ToolKit, "session" | "edit" | "editReply">): Pick<DrawingTools, "setCeiling"> {
  return {
    async setCeiling({ structure, ...args }) { // ends are read on the roof the edit leaves (attic.24), so a shape or direction given with them counts
      const cmd = ceilingCommand(args);
      const doc = session.drawing();
      // The probe carries ends, as the edit will, so a height given with them keeps the pitch there too (attic.23).
      const roof = args.ends === undefined || !doc ? null : roofAfter(doc, { ...cmd, ends: cmd.ends ?? "gables" });
      const ends = args.ends === undefined || !roof ? null : endsOf(args.ends, roof);
      if (ends && "refused" in ends) return fail(ends.refused);
      const ceiling: Command = ends ? { ...cmd, ends: ends.ends } : cmd;
      if (structure === undefined) return edit(ceiling, () => null); // the domain's own refusal, if any
      if (!doc) return fail(NO_DRAWING);
      const rest = Object.values(args).some((v) => v !== undefined);
      // rafters.06: the roof first, so a gable set in the same call takes the structure; one edit, all or none.
      if (!rest) return edit(structureCommand(doc, structure), () => null);
      const r = await session.editAll([ceiling, structureCommand(doc, structure)]);
      if (!r.ok) return fail(r.error.done === 0 ? r.error.error : `${r.error.error} (after ${r.error.done} of 2 changes)`);
      return editReply(doc, r.value);
    },
  };
}

/** set_ceiling's command without its ends: a preset's shape, low side, pitch and gables, then what was given over it (roofs.14). */
function ceilingCommand(a: CeilingArgs): CommandOf<"setCeiling"> {
  const p = ROOF_PRESETS.find((x) => x.id === a.preset);
  const given = {
    ...(a.shape === undefined ? {} : { shape: a.shape }), ...(a.height === undefined ? {} : { height: a.height }),
    ...(a.pitch === undefined ? {} : { pitch: a.pitch }), ...(a.highSide === undefined ? {} : { highSide: a.highSide }),
    ...(a.falls === undefined ? {} : { falls: FALLS_OF_WORD[a.falls] }), ...(a.overhang === undefined ? {} : { overhang: a.overhang }),
  };
  const fromPreset: Omit<CommandOf<"setCeiling">, "type"> = p ? { shape: p.shape, height: p.height, ...(a.highSide === undefined ? { pitch: p.pitch } : {}), ends: "gables" } : {};
  return { type: "setCeiling", ...fromPreset, ...given };
}

/**
 * Claude's ends on the roof an edit leaves (attic.24, .32): none or both, or a side that is one of the ridge's ends, in
 * the words of `falls`; refused on a shed or flat roof and for a side that isn't an end of the ridge.
 */
function endsOf(word: NonNullable<CeilingArgs["ends"]>, roof: Roof): { ends: Ends } | { refused: string } {
  if (roof.shape !== "gable") return { refused: "Only a gable has hipped ends" };
  if (word === "none") return { ends: "gables" };
  if (word === "both") return { ends: "hips" };
  const [start, end] = ridgeEnds(roof.falls);
  const side = FALLS_OF_WORD[word];
  if (side === start) return { ends: "hipStart" };
  if (side === end) return { ends: "hipEnd" };
  return { refused: `This ridge's ends are ${WORD_OF_FALLS[start]} and ${WORD_OF_FALLS[end]}` };
}
