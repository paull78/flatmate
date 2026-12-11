import { DORMER_WIDTH, MESSAGES, dormerView, slopeAt, type Command, type Falls } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { NO_DRAWING } from "./session";
import { allCreatedIn, fail, type ToolKit } from "./tool-kit";
import type { DrawingTools } from "./tool-types";

// Dormers (dormers.13): add_dormer is one addDormer, a centre over a slope picking the slope it sits on and the front's
// centre along that slope's eave (1.60 m wide by default), its id read from the patch; set_dormer is one setDormer,
// what is left out kept, a centre moving it along its eave. Both run the domain's commands, as the Opening tool does,
// so every refusal is the domain's line; dormers are found through dormerView, never the table.

type DormerTools = Pick<DrawingTools, "addDormer" | "setDormer">;

/** A point's position along the eave of a slope falling `falls`: x for a slope falling toward −y or +y, else y. */
const along = (falls: Falls, p: Point): number => (falls === "-y" || falls === "+y" ? p.x : p.y);

export function dormerTools({ session, edit }: ToolKit): DormerTools {
  return {
    async addDormer({ centre, width, height, pitch }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const falls = slopeAt(doc, centre);
      if (falls === null) return fail(MESSAGES.dormerFlat);
      const command: Command = { type: "addDormer", opId: session.newId(), falls, at: along(falls, centre), w: width ?? DORMER_WIDTH, ...(height === undefined ? {} : { height }), ...(pitch === undefined ? {} : { pitch }) };
      return edit(command, () => centre, (patch) => {
        const [dormer] = allCreatedIn(patch, "dormers");
        return dormer === undefined ? {} : { dormer };
      });
    },
    async setDormer({ dormer, centre, width, height, pitch }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const view = dormerView(doc, dormer);
      if (view === null) return fail(`No dormer has the id ${dormer}`);
      const command: Command = {
        type: "setDormer", id: dormer, ...(centre === undefined ? {} : { at: along(view.falls, centre) }), ...(width === undefined ? {} : { w: width }),
        ...(height === undefined ? {} : { height }), ...(pitch === undefined ? {} : { pitch }),
      };
      return edit(command, () => {
        const after = session.drawing();
        const v = after && dormerView(after, dormer);
        return v ? { x: (v.front[0].x + v.front[1].x) / 2, y: (v.front[0].y + v.front[1].y) / 2 } : null;
      }, () => ({ dormer }));
    },
  };
}
