import { LOWER_HEIGHT, MOTIFS, PLAIN_WHITE, deckView, motifsFor, outsideOf, roofCovering, roomWallsOf, sideFinishes, sidesOf, suits, withMotif, type Finish, type SideFinish, type Surface } from "@fm/domain";
import { NO_DRAWING } from "./session";
import { fail, type ToolKit } from "./tool-kit";
import type { DrawingTools } from "./tool-types";

// set_finish (finishes.14, .37, deck-floors.03): a label's or a deck's finish (with the same motif) or withMotif's (the
// one motif-change rule), then the given fields over it; "none" clears it. The domain checks the result and its refusal
// names the field's range (finishes.27).

export function finishTools({ session, edit }: Pick<ToolKit, "session" | "edit">): Pick<DrawingTools, "setFinish"> {
  return {
    async setFinish({ label, deck, wall, side, wallsOf, roof, outside, reset, lower, height, motif: given, colour, strength, size, angle }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const targets = [label, deck, wall, wallsOf, roof, outside].filter((t) => t !== undefined).length;
      if (targets !== 1) return fail("Pass one of label, deck, wall, wallsOf, roof or outside");
      if (reset) { // a custom side back to the default it faces (inherit.04)
        if (wall === undefined || side === undefined) return fail("Pass reset with wall and side: it returns a custom wall side to its default");
        if (given !== undefined) return fail("Pass reset without a motif: it returns the side to the default it faces");
        const row = Object.hasOwn(doc.walls, wall) ? doc.walls[wall] : undefined;
        if (row === undefined) return fail(`No wall has the id ${wall}`);
        const [a, b] = [doc.joints[row.a], doc.joints[row.b]];
        return edit({ type: "resetWallSide", wallId: wall, side }, () => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null));
      }
      if (given === undefined) return fail('Pass motif: a motif id, or "none" to remove the part named');
      const motif = given;
      // The surface the target is, and the motif must suit it (surfaces step 14).
      const surface: Surface = wall !== undefined || wallsOf !== undefined || outside ? "wall" : roof ? "roof" : "floor";
      if (motif !== "none" && !suits(motif, surface)) {
        return fail(`${motif} suits ${MOTIFS[motif].surfaces.map((s) => `${s}s`).join(" and ")}, not ${surface}s: a ${surface} takes ${motifsFor(surface).join(", ")}`);
      }
      const next = (current: Finish | null): Finish | null => motif === "none" ? null : {
        ...(current?.motif === motif ? current : withMotif(current, motif)),
        ...(colour === undefined ? {} : { colour }), // the domain lower-cases it
        ...(strength === undefined ? {} : { strength }),
        ...(size === undefined ? {} : { size }),
        ...(angle === undefined ? {} : { angle }),
      };
      const part = lower ? "lower" : "finish";
      /** A default's command for one part, from what it holds now (a room's or the house's, inherit.01). */
      const partOf = (was: SideFinish | null) => {
        const current = lower ? (was?.lower?.finish ?? null) : (was?.finish ?? null);
        return { part, finish: next(current), ...(lower ? { height: height ?? was?.lower?.height ?? LOWER_HEIGHT.default } : {}) } as const;
      };
      if (wall !== undefined) {
        const row = Object.hasOwn(doc.walls, wall) ? doc.walls[wall] : undefined;
        if (row === undefined) return fail(`No wall has the id ${wall}`);
        if (side === undefined) return fail("Pass side with wall: left or right, looking from joint a to joint b");
        const [a, b] = [doc.joints[row.a], doc.joints[row.b]];
        const at = () => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null);
        const KEEPS = "A custom side keeps a finish: pass reset to return it to the default it faces";
        const custom = sidesOf(row)?.[side] ?? null;
        if (custom) { // a custom side: one part (inherit.08)
          if (!lower && motif === "none") return fail(KEEPS);
          return edit({ type: "setWallFinish", wallId: wall, side, ...partOf(custom) }, at);
        }
        // An inherited side becomes custom from what it shows, as Customize does (inherit.04), then the part is set.
        const shown = sideFinishes(doc, wall)?.[side] ?? null;
        const band = shown?.lower ?? null;
        if (lower) {
          const finish = next(band?.finish ?? null);
          return edit({ type: "setWallSide", wallId: wall, side, finish: shown?.finish ?? PLAIN_WHITE, lower: finish, height: height ?? band?.height ?? LOWER_HEIGHT.default }, at);
        }
        const finish = next(shown?.finish ?? null);
        if (finish === null) return fail(KEEPS);
        return edit({ type: "setWallSide", wallId: wall, side, finish, lower: band?.finish ?? null, ...(band ? { height: band.height } : {}) }, at);
      }
      if (wallsOf !== undefined) {
        const row = Object.hasOwn(doc.zoneLabels, wallsOf) ? doc.zoneLabels[wallsOf] : undefined;
        if (row === undefined) return fail(`No room label has the id ${wallsOf}`);
        return edit({ type: "setRoomWallFinishes", labelId: wallsOf, ...partOf(roomWallsOf(row)) }, () => row.at);
      }
      if (outside) return edit({ type: "setOutsideFinish", ...partOf(outsideOf(doc)) }, () => null);
      if (roof) return edit({ type: "setRoofCovering", finish: next(roofCovering(doc)) }, () => null);
      if (deck !== undefined) {
        const view = deckView(doc, deck);
        if (view === null) return fail(`No deck has the id ${deck}`);
        return edit({ type: "setDeckFinish", deckId: deck, finish: next(view.finish) }, () => view.at);
      }
      if (label === undefined) return fail("Pass one of label, deck, wall, wallsOf, roof or outside"); // unreached: the count above, for the type
      const row = Object.hasOwn(doc.zoneLabels, label) ? doc.zoneLabels[label] : undefined;
      if (row === undefined) return fail(`No room label has the id ${label}`);
      return edit({ type: "setFinish", id: label, finish: next(row.finish) }, () => row.at);
    },
  };
}
