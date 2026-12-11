import { GUARD_HEIGHT_TEXT, NEW_BELOW_GUARD, anchorAtMm, assertNever, droppedElevation, placementFit, isGuardHeight, deckView, defaultSize, depthOf, heightsOf, inEveryLayout, kindConfigs, kindOf, levelOf, presetSize, type Arms, type Command, type Document, type Heights, type ObjectKind, type Preset } from "@fm/domain";
import { colourFor, furnitureSet, groupCentre, pieceLandsOn, placeNote, setBox, setHeight, setPieces, turnedPlaces } from "@fm/editor";
import { err, ok, type Point, type Result } from "@fm/protocol";
import { NO_DRAWING } from "./session";
import { presetNamed, presetNamesOf } from "./preset-names";
import { centreOf, createdIn, fail, noDeck, noObject, noLayout, objectOf, placementIn, stateRef, withArticle, type ToolKit } from "./tool-kit";
import type { DrawingTools, Reply } from "./tool-types";

// Placing and moving pieces (place_object, move_object, place_set), part of the furniture tools (object-tools.ts).
//
// Decks (decks.08, .11, .16): place_object and move_object pass `on` as the placement's surface; without it the
// domain's landing rule picks it from the piece's fit shape and footprint centre, as the editor's Object tool and a
// drag do. move_object with only `on` keeps the anchor and the rotation.
//
// Stairs (stairs.10, .18, stairdraw.08): place_object and move_object pass `reaches` ("nothing" unlinks on a move); the
// domain links the stair, sets its height from the deck and places it in every layout state. Touching an edge links
// nothing. The kind's default heights here only feed the landing rule; the command sends none.
//
// Height (clarity.06): place_object's `height` is the one way Claude gets a lower piece, as it never lowers by itself. It
// sends a size whose width and depth repeat the kind's or the preset's, which the command needs with `h`.

/** `on` as a surface: null for the floor, the deck's ID, or the refusal naming an unknown deck. */
function surfaceOf(doc: Document, on: string): Result<string | null, string> {
  if (on === "floor") return ok(null);
  return deckView(doc, on) === null ? err(noDeck(on)) : ok(on);
}

/**
 * Where a single piece put somewhere new by position lands (decks.11): the editor's own question (`pieceLandsOn`, what
 * the Object tool's ghost and a drag ask), so the piece's role goes with it: a stair's pose, a wheel well, a beam, a
 * seat's tuck, a rug. At the floor level (levels.08), where landing always answers a surface.
 */
function landsOn(
  doc: Document,
  piece: { state: string; kind: string; config: string; w: number; d: number; arms?: Arms; riser?: number | null; heights: Heights; current: string | null | undefined; ignore: readonly string[] },
  at: Point,
  rotation: number,
): string | null {
  const asked = { kind: piece.kind, config: piece.config, ...(piece.arms === undefined ? {} : { arms: piece.arms }), riser: piece.riser ?? null, heights: piece.heights, ignore: piece.ignore, level: levelOf(doc, null), land: true as const, current: piece.current };
  const landed = pieceLandsOn(doc, piece.state, asked, { w: piece.w, d: piece.d }, at, rotation);
  switch (landed.kind) {
    case "surface":
      return landed.deck;
    case "none": // the floor level always has the floor
      return null;
    default:
      return assertNever(landed);
  }
}

/** A kind's preset by the name Claude gives it (preset-names.ts), or the refusal naming the ones it has. */
export function presetIn(kind: ObjectKind, name: string): Result<Preset, string> {
  const preset = presetNamed(kind.id, name);
  if (preset !== null) return ok(preset);
  const names = presetNamesOf(kind.id);
  return err(names.length === 0 ? `${kind.label} has no presets` : `${kind.label} has the presets ${names.join(", ")}`);
}

export function objectMoves({ session, editReply, edit }: Pick<ToolKit, "session" | "editReply" | "edit">): Pick<DrawingTools, "placeObject" | "moveObject" | "placeSet"> {
  /**
   * A group move (mcp-fixes.02): the pieces of one layout moved and turned as the canvas's group drag and R do, about
   * the centre of their footprints' box, then by the offset that puts that centre at `at`; one movePlacements, so the
   * fit is checked once, at the end, and nothing moves if a piece doesn't fit. Each piece keeps its surface.
   */
  async function moveGroup(doc: Document, state: string, objects: readonly string[], at: Point | undefined, turn: number): Promise<Reply> {
    if (![0, 90, 180, 270].includes(turn)) return fail("A turn is 0, 90, 180 or 270");
    const ref = stateRef(doc, state);
    if (ref === null) return fail(noLayout(state));
    const ids: string[] = [];
    for (const object of objects) {
      const found = placementIn(doc, state, object);
      if (!found.ok) return fail(found.error);
      ids.push(found.value.placement.id);
    }
    const c = groupCentre(doc, ids);
    const offset = at === undefined ? { x: 0, y: 0 } : { x: at.x - c.x, y: at.y - c.y };
    const moves = turnedPlaces(doc, ids, c, turn, offset);
    if (moves === null) return fail("A piece of the group has no footprint");
    return edit({ type: "movePlacements", moves }, () => at ?? c, () => ({ objects: [...objects], layout: ref.id }));
  }

  return {
    async placeObject({ layout: state, kind, centre: at, rotation = 0, name, preset, on, reaches, height: givenHeight, width: givenWidth, depth: givenDepth, everyLayout, colour: givenColour, guard, sides }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const ref = stateRef(doc, state);
      if (ref === null) return fail(noLayout(state));
      const k = kindOf(kind);
      if (k === null) return fail(`Unknown kind ${kind}`);
      if (k.retired) return fail(`${k.label} (${k.id}) is retired: stored ones stay, new ones can't be placed`);
      // everyLayout is placeObject's link (mcp-fixes.05); a stair, beam or wheel well stands in every layout.
      if (everyLayout === false && inEveryLayout(kind)) return fail(`${withArticle(k.label)} stands in every layout: place it without everyLayout false`);
      const p = preset === undefined ? null : presetIn(k, preset);
      if (p !== null && !p.ok) return fail(p.error);
      const colour = givenColour === undefined ? null : colourFor(kind, givenColour); // a swatch name or a hex (colours.09, .10)
      if (colour !== null && !colour.ok) return fail(colour.error);
      // A stair from below's guard (atticstair.08): its height is the piece's; another kind's guard the domain refuses.
      if (guard?.height !== undefined && !isGuardHeight(guard.height)) return fail(GUARD_HEIGHT_TEXT);
      const height = givenHeight ?? guard?.height;
      const sideOn = Object.fromEntries(Object.entries(sides ?? {}).filter(([, v]) => v !== undefined));
      const belowGuard = guard === undefined && sides === undefined ? null : { ...NEW_BELOW_GUARD, ...(guard?.kind === undefined ? {} : { kind: guard.kind }), ...sideOn };
      // A size of its own (sizing.11 d): both or neither; a stair's size is its run and rise.
      if ((givenWidth === undefined) !== (givenDepth === undefined)) return fail("Pass both width and depth"); // set_size's words
      const sized = givenWidth !== undefined && givenDepth !== undefined ? { w: givenWidth, d: givenDepth } : null;
      if (sized !== null && k.stair !== null) return fail("A stair's size comes from its run and rise: place it without width and depth, then use set_stair");
      // The anchor is the back edge of the footprint the object is placed with: the first configuration's, sized and
      // raised as placeObject sizes it (its preset's heights, catalog.07, else its kind's).
      const first = kindConfigs(kind)[0]?.id;
      const size = p === null ? defaultSize(kind) : presetSize(kind, p.value.id);
      const depth = sized?.d ?? (first === undefined ? undefined : size?.d[first]);
      const width = sized?.w ?? (first === undefined ? undefined : size?.w[first]);
      const own = first === undefined || size === null ? null : heightsOf(size, first);
      if (first === undefined || depth === undefined || width === undefined || own === null) return fail(`Unknown kind ${kind}`);
      const heights = height === undefined ? own : { ...own, h: height };
      const anchor = anchorAtMm(at, depth, rotation);
      const given = on === undefined ? null : surfaceOf(doc, on);
      if (given !== null && !given.ok) return fail(given.error);
      const deck = given !== null ? given.value : landsOn(doc, { state, kind, config: first, w: width, d: depth, heights, current: undefined, ignore: [] }, anchor, rotation);
      if (reaches !== undefined && deckView(doc, reaches) === null) return fail(noDeck(reaches));
      // A hung piece whose elevation doesn't fit there, with no height given, hangs as low as it must (fitlower.02).
      const candidate = { kind, state, at: anchor, rotation, config: first, w: width, d: depth, surface: deck, ...heights };
      const dropped = height !== undefined || placementFit(doc, candidate).fits ? null : droppedElevation(doc, candidate)?.z ?? null;
      const opId = session.newId();
      const command: Command = {
        type: "placeObject",
        opId,
        state,
        object: { kind, ...(name === undefined ? {} : { name }), ...(p === null || !p.ok ? {} : { preset: p.value.id }), ...(height === undefined && sized === null && dropped === null ? {} : { size: { w: width, d: depth, ...(height === undefined ? {} : { h: height }), ...(dropped === null ? {} : { z: dropped }) } }), ...(colour === null ? {} : { colour: colour.value }), ...(belowGuard === null ? {} : { belowGuard }) },
        at: anchor,
        rotation,
        deck,
        ...(reaches === undefined ? {} : { reaches }),
        ...(everyLayout === undefined ? {} : { linked: everyLayout }),
      };
      return edit(command, () => at, (patch) => {
        const object = createdIn(patch, "objects");
        const after = session.drawing();
        const note = after === null ? null : placeNote(doc, after, command, state); // one layout only (review.06)
        return { ...(object === undefined ? {} : { object }), layout: ref.id, ...(dropped === null ? {} : { elevation: dropped }), ...(note === null ? {} : { note }) };
      });
    },
    async moveObject({ layout: state, object, objects, turn: groupTurn, centre: at, rotation, on, reaches, everyLayout }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if (objects !== undefined) {
        if (object !== undefined) return fail("Pass object or objects, not both");
        if (rotation !== undefined || on !== undefined || reaches !== undefined || everyLayout !== undefined) {
          return fail("A group takes centre and turn: move a piece alone for rotation, on, reaches or everyLayout");
        }
        return moveGroup(doc, state, objects, at, groupTurn ?? 0);
      }
      if (object === undefined) return fail("Pass object, or objects for a group");
      if (groupTurn !== undefined) return fail("A turn moves a group: pass objects, or rotation for one piece");
      const found = placementIn(doc, state, object);
      if (!found.ok) return fail(found.error);
      const { placement: p, state: ref } = found.value;
      // The link (review.07), as the Properties switch sets it: alone, or with a move as two edits, unlinked before
      // the move and linked after it, so the move is this layout's and a link copies where it ended up. The two are
      // checked together on the current drawing before either is sent (`editAll`): a refused one leaves nothing done.
      const link = (linked: boolean): Command => ({ type: "setLinked", placementId: p.id, on: linked });
      const moving = at !== undefined || rotation !== undefined || on !== undefined || reaches !== undefined;
      if (everyLayout !== undefined && !moving) return edit(link(everyLayout), () => centreOf(doc, p.id), () => ({ object, layout: ref.id }));
      const o = objectOf(doc, object);
      const centre = at ?? centreOf(doc, p.id);
      const depth = depthOf(doc, p);
      const width = o?.w[p.config];
      const heights = o === null ? null : heightsOf(o, p.config);
      if (o === null || centre === null || depth === null || width === undefined || heights === null) return fail(noObject(object));
      const given = on === undefined ? null : surfaceOf(doc, on);
      if (given !== null && !given.ok) return fail(given.error);
      const turn = rotation ?? p.rotation;
      // Neither moved nor turned: keep the stored anchor exactly, so nothing drifts by rounding.
      const unchanged = at === undefined && ((turn % 360) + 360) % 360 === p.rotation;
      const anchor = unchanged ? p.at : anchorAtMm(centre, depth, turn);
      // A piece put somewhere new by position lands (decks.11); one left in place keeps its surface unless `on` names one.
      const piece = { state, kind: o.kind, config: p.config, w: width, d: depth, arms: o.arms, riser: o.riser ?? null, heights, current: p.deck, ignore: [p.id] };
      const deck = given !== null ? given.value : unchanged ? undefined : landsOn(doc, piece, anchor, turn);
      if (reaches !== undefined && reaches !== "nothing" && deckView(doc, reaches) === null) return fail(noDeck(reaches));
      const reached = reaches === undefined ? {} : { reaches: reaches === "nothing" ? null : reaches };
      const move: Command = { type: "movePlacement", placementId: p.id, at: anchor, rotation: turn, ...(deck === undefined ? {} : { deck }), ...reached };
      if (everyLayout === undefined) return edit(move, () => centre, () => ({ object, layout: ref.id }));
      const commands = everyLayout ? [move, link(true)] : [link(false), move];
      const r = await session.editAll(commands);
      if (r.ok) {
        session.pointAt(centre);
        return editReply(doc, r.value, { object, layout: ref.id });
      }
      const { error, done, refused } = r.error;
      if (refused) return fail(error); // checked together on the current drawing: nothing was sent
      return fail(done === 0 ? error : `${error} (after ${done} of ${commands.length} changes)`);
    },
    async placeSet({ set, layout: state, centre: at, rotation = 0 }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const ref = stateRef(doc, state);
      if (ref === null) return fail(noLayout(state));
      const found = furnitureSet(set);
      if (found === undefined) return fail(`Unknown set ${set}`);
      const { w, d } = setBox(found);
      const anchor = anchorAtMm(at, d, rotation);
      // The whole box lands as one piece: a block as tall as the set's tallest piece, on the floor or one deck (seated.11).
      const deck = landsOn(doc, { state, kind: "block", config: "standard", w, d, heights: { h: setHeight(found), z: 0 }, current: undefined, ignore: [] }, anchor, rotation);
      return edit({ type: "placePieces", opId: session.newId(), pieces: setPieces(found, anchor, rotation, state, deck) }, () => at, (patch) => ({
        objects: (patch?.puts ?? []).filter((p) => p.table === "objects").map((p) => p.entity.id),
        layout: ref.id,
      }));
    },
  };
}
