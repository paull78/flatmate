import { PLAN_SIDES, sideAt, sideField, type DeckGuardPatches, type Guard, type GuardPatch } from "@fm/domain";
import { deckView, holeView, roofWindowView, dormerView, deletedWithDormers, rectangleRoom, sheetsOf, type Command, type Document, type EntityRef } from "@fm/domain";
import type { Patch, Point } from "@fm/protocol";
import { NO_DRAWING } from "./session";
import { createdIn, fail, middle, missingId, noDeck, placementIn, type EditResult, type ToolKit } from "./tool-kit";
import type { DeckArgs, DrawingTools, GuardArg, NewWall } from "./tool-types";
import { ceilingTools } from "./ceiling-tools";
import { finishTools } from "./finish-tools";

// The building's tools: projects, walls, rooms, the ceiling, title block fields, delete and decks. Each is one domain
// command through the session, except draw_room and add_walls (several commands, checked together and submitted in
// one serial slot of the session, so a parallel tool call cannot land between them).
//
// Decks (decks.08, .11, .16): add_deck is one addDeck command with the given overrides, its ID read from the patch;
// set_deck is one setDeck, x and y merged with the deck's centre.
//
// set_ceiling and set_finish live in ceiling-tools.ts and finish-tools.ts.

type ShellTools = Pick<DrawingTools,
  | "listProjects" | "createProject" | "openProject" | "getDrawing" | "drawRoom" | "addWall" | "addWalls" | "setWallLength" | "setWallThickness"
  | "setWallTop" | "setCeiling" | "moveJoint" | "moveWalls" | "splitWall" | "straightenWall" | "labelRoom" | "rename" | "setFinish" | "setProjectField" | "delete" | "addDeck" | "setDeck">;

/** A guard as Claude gives it, as the domain's commands take it: what's left out stays out. */
export function guardPatch(given: GuardArg): GuardPatch {
  return { ...(given.kind === undefined ? {} : { kind: given.kind }), ...(given.height === undefined ? {} : { height: given.height }) };
}

/**
 * The deck fields given, as addDeck and setDeck take them: a field left out stays out (exactOptionalPropertyTypes).
 * `guards` names sides by where they face on the plan at `rotation`, the deck's after the edit (edges.05).
 */
function deckFields(f: DeckArgs & { at?: Point | undefined }, rotation: number): { name?: string; at?: Point; w?: number; d?: number; rotation?: number; guard?: Guard; top?: number; solid?: boolean } & DeckGuardPatches {
  const sides: DeckGuardPatches = {};
  for (const name of PLAN_SIDES) {
    const given = f.guards?.[name];
    if (given !== undefined) sides[sideField(sideAt({ rotation }, name))] = guardPatch(given);
  }
  return {
    ...sides,
    ...(f.name === undefined ? {} : { name: f.name }),
    ...(f.at === undefined ? {} : { at: f.at }),
    ...(f.width === undefined ? {} : { w: f.width }),
    ...(f.depth === undefined ? {} : { d: f.depth }),
    ...(f.rotation === undefined ? {} : { rotation: f.rotation }),
    ...(f.top === undefined ? {} : { top: f.top }),
    ...(f.solid === undefined ? {} : { solid: f.solid }),
    ...(f.guard === undefined ? {} : { guard: f.guard }),
  };
}

/**
 * The ids of the walls these addWall commands drew, in their order (toolsreview AC-03): the domain names each
 * `${opId}/w0` (addWall); one the drawing doesn't hold is left out.
 */
function wallsOfIn(doc: Document | null, commands: readonly Command[], ids: readonly string[] = []): string[] {
  const drawn = commands.flatMap((c) => (c.type === "addWall" ? [`${c.opId}/w0`] : []));
  return [...drawn, ...ids].filter((id) => doc !== null && Object.hasOwn(doc.walls, id));
}

const addWall = (opId: string, { a, b, thickness, on }: NewWall): Command => ({
  type: "addWall",
  opId,
  from: { at: a },
  to: { at: b },
  ...(thickness === undefined ? {} : { thickness }),
  ...(on === undefined ? {} : { base: on }),
});

function tableOf(doc: Document, id: string): EntityRef["table"] | null {
  if (Object.hasOwn(doc.walls, id)) return "walls";
  if (Object.hasOwn(doc.joints, id)) return "joints";
  if (Object.hasOwn(doc.zoneLabels, id)) return "zoneLabels";
  if (Object.hasOwn(doc.openings, id)) return "openings";
  if (Object.hasOwn(doc.dimensions, id)) return "dimensions";
  if (deckView(doc, id) !== null) return "decks";
  if (holeView(doc, id) !== null) return "deckHoles";
  if (Object.hasOwn(doc.objects, id)) return "objects";
  if (Object.hasOwn(doc.sections, id)) return "sections";
  if (Object.hasOwn(doc.areas, id)) return "areas";
  if (roofWindowView(doc, id) !== null) return "roofWindows";
  if (dormerView(doc, id) !== null) return "dormers";
  return null;
}

export function shellTools({ session, drawingReply, editReply, opened, edit, jointPoint, wallMiddle }: ToolKit): ShellTools {
  const { setCeiling } = ceilingTools({ session, edit, editReply });
  const wallsOf = (commands: readonly Command[], ids: readonly string[] = []): string[] => wallsOfIn(session.drawing(), commands, ids);
  const wallMissing = (wall: string): string | null => {
    const doc = session.drawing();
    return doc && missingId(doc, { walls: [wall] });
  };
  const { setFinish } = finishTools({ session, edit });
  return {
    async listProjects() {
      const r = await session.listProjects();
      return r.ok ? { text: JSON.stringify({ projects: r.value }), isError: false } : fail(r.error);
    },
    async createProject({ name }) {
      return opened(await session.createProject(name));
    },
    async openProject({ id }) {
      const r = await session.openProject(id);
      // The server's "Unknown project", worded as every other missing id (toolsreview AC-04).
      return opened(r.ok || r.error !== "Unknown project" ? r : { ok: false, error: `No project has the id ${id}` });
    },
    async getDrawing(args = {}) {
      return drawingReply(args.region);
    },
    async drawRoom({ corner, width, depth, thickness }) {
      const before = session.drawing();
      const commands = rectangleRoom(corner, width, depth, session.newId(), thickness);
      const r = await session.editAll(commands);
      if (r.ok) {
        session.pointAt({ x: corner.x + width / 2, y: corner.y + depth / 2 });
        return editReply(before, r.value, { walls: wallsOf(commands) });
      }
      const { error, done, refused } = r.error;
      if (refused) return fail(`${error}: nothing was drawn`);
      return fail(done === 0 ? error : `${error} (after ${done} of 4 walls: the room is not closed)`);
    },
    async addWall(wall) {
      const doc = session.drawing();
      const missing = doc && missingId(doc, { decks: [wall.on] });
      if (missing) return fail(missing);
      const command = addWall(session.newId(), wall);
      return edit(command, () => middle(wall.a, wall.b), () => ({ walls: wallsOf([command]) }));
    },
    async addWalls({ walls }) {
      const before = session.drawing();
      const missing = before && missingId(before, { decks: walls.map((w) => w.on) });
      if (missing) return fail(missing);
      const commands = walls.map((wall) => addWall(session.newId(), wall));
      const r = await session.editAll(commands);
      if (r.ok) {
        const last = walls.at(-1);
        if (last !== undefined) session.pointAt(middle(last.a, last.b));
        return editReply(before, r.value, { walls: wallsOf(commands) });
      }
      const { error, done, refused, at } = r.error;
      const n = walls.length;
      if (refused) return fail(`Wall ${at + 1} of ${n}: ${error}: nothing was drawn`);
      return fail(done === 0 ? error : `${error} (after ${done} of ${n} walls)`);
    },
    async setWallLength({ wall, length }) {
      const missing = wallMissing(wall);
      if (missing) return fail(missing);
      const w = session.drawing()?.walls[wall];
      return edit({ type: "setWallLength", wallId: wall, length, keep: "a" }, () => (w ? jointPoint(w.b) : null));
    },
    async setWallThickness({ wall, thickness }) {
      const missing = wallMissing(wall);
      if (missing) return fail(missing);
      return edit({ type: "setWallThickness", wallId: wall, thickness }, () => wallMiddle(wall));
    },
    async setWallTop({ wall, top }) {
      const missing = wallMissing(wall);
      if (missing) return fail(missing);
      return edit({ type: "setWallTop", wallId: wall, top }, () => wallMiddle(wall));
    },
    setCeiling,
    async moveJoint({ joint, to }) { // connects where it lands (straight.18), as the canvas drag does
      const doc = session.drawing();
      const missing = doc && missingId(doc, { joints: [joint] });
      if (missing) return fail(missing);
      return edit({ type: "connectJoint", opId: session.newId(), jointId: joint, to }, () => to);
    },
    async straightenWall({ wall }) { // straight.43: the whole nearly straight side, as Properties' Straighten
      const missing = wallMissing(wall);
      if (missing) return fail(missing);
      return edit({ type: "straightenWalls", wallId: wall }, () => wallMiddle(wall), () => ({ wall }));
    },
    async splitWall({ wall, offset }) {
      const missing = wallMissing(wall);
      if (missing) return fail(missing);
      const opId = session.newId();
      // The domain keeps the wall's id on its joint-a half and names the other `${opId}/w1` (splitWall).
      return edit({ type: "splitWall", opId, wallId: wall, offset }, () => wallMiddle(wall), () => ({ wall, walls: wallsOf([], [wall, `${opId}/w1`]) }));
    },
    async moveWalls({ walls, by, objects, layout }) { // straight.14: the walls (and pieces) named, by a delta; the same command as a wall or group drag
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const placements: string[] = [];
      const missing = missingId(doc, { walls });
      if (missing) return fail(missing);
      if (objects !== undefined && layout === undefined) return fail("Pass layout with objects: the layout the pieces are in");
      for (const object of objects ?? []) {
        const found = placementIn(doc, layout ?? "", object);
        if (!found.ok) return fail(found.error);
        placements.push(found.value.placement.id);
      }
      return edit({ type: "moveWalls", walls, by, ...(placements.length > 0 ? { placements } : {}) }, () => (walls[0] === undefined ? null : wallMiddle(walls[0])));
    },
    async labelRoom({ point, name }) {
      const id = session.newId();
      return edit({ type: "labelZone", id, at: point, name, finish: null }, () => point, () => ({ label: id }));
    },
    async rename({ id, name }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      // One rename for what has no set_ tool of its own (mcp.07); the rest name the tool that renames them.
      if (Object.hasOwn(doc.zoneLabels, id)) return edit({ type: "renameZone", id, name }, () => doc.zoneLabels[id]?.at ?? null);
      if (Object.hasOwn(doc.states, id)) return edit({ type: "renameState", stateId: id, name }, () => null);
      if (Object.hasOwn(doc.objects, id)) return edit({ type: "renameObject", objectId: id, name }, () => null);
      if (deckView(doc, id) !== null) return fail(`${id} is a deck: rename it with set_deck`);
      if (Object.hasOwn(doc.areas, id)) return fail(`${id} is a named area: rename it with set_area`);
      if (sheetsOf(doc).some((s) => s.id === id)) return fail(`${id} is a sheet: rename it with set_sheet`);
      return fail(`No room label, layout or piece has the id ${id}`);
    },
    setFinish,
    async setProjectField({ key, value }) {
      return edit({ type: "setProjectField", key, value }, () => null);
    },
    async delete({ ids, layout: state }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      // A layout goes on its own: deleteState is its own command (mcp.07), the domain refusing the last one.
      const layout = ids.find((id) => Object.hasOwn(doc.states, id));
      if (layout !== undefined) return ids.length === 1 ? edit({ type: "deleteState", stateId: layout }, () => null) : fail("Delete a layout on its own");
      const refs: EntityRef[] = [];
      for (const id of ids) {
        const table = tableOf(doc, id);
        if (table === null) return fail(`No wall, column, joint, room label, opening, dimension, deck, hole, piece, section, named area, roof window, dormer or layout has the id ${id}`);
        if (table !== "objects") {
          refs.push({ table, id });
          continue;
        }
        // A piece leaves one layout, as canvas Delete does; with no placement left it goes (cleanup.08).
        if (state === undefined) return fail(`${doc.objects[id]?.name ?? "Object"} (${id}) is a piece: pass layout to say which one`);
        const found = placementIn(doc, state, id);
        if (!found.ok) return fail(found.error);
        refs.push({ table: "placements", id: found.value.placement.id });
      }
      const said = deletedWithDormers(doc, refs.filter((r) => r.table === "dormers").map((r) => r.id)); // dormers.08
      return edit({ type: "deleteEntities", ids: refs }, () => null, () => (said ? { note: `${said}.` } : {}));
    },
    async addDeck({ preset = "platform", centre, ...fields }) {
      const command: Command = { type: "addDeck", opId: session.newId(), preset, ...deckFields(fields, fields.rotation ?? 0), at: centre };
      const added = (patch: Patch | null): EditResult => {
        const id = createdIn(patch, "decks");
        return id === undefined ? {} : { deck: id };
      };
      return edit(command, () => centre, added);
    },
    async setDeck({ deck, centre, ...fields }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const now = deckView(doc, deck);
      if (now === null) return fail(noDeck(deck));
      const at = centre;
      const command: Command = { type: "setDeck", deckId: deck, ...deckFields({ ...fields, at }, fields.rotation ?? now.rotation) };
      return edit(command, () => {
        const after = session.drawing();
        return (after && deckView(after, deck)?.at) ?? null;
      }, () => ({ deck }));
    },
  };
}
