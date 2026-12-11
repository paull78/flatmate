import { armsOf, configsOf, familyKinds, kindOf, MESSAGES, SIDE_IDS, presetSize, sortedIds, withSide, zoneExtent, type Command, type Document, type LayoutObject, type ObjectOption, type Side } from "@fm/domain";
import { brokenApart, colourCommand } from "@fm/editor";
import { err, type Point } from "@fm/protocol";
import { NO_DRAWING } from "./session";
import { centreOf, fail, noObject, objectOf, placementIn, type ToolKit } from "./tool-kit";
import type { DrawingTools, Reply, ZoneArg } from "./tool-types";
import { objectMoves, presetIn } from "./object-moves";

// Layout tools (spec: layouts) speak in footprint centres, like a click with the editor's Object tool; the document
// stores each placement's anchor, the middle of the footprint's back edge (layout-states.49, .54). Their replies
// start with `result`: the object and the layout the edit touched.
//
// Smart objects (smart.12, .16, .21): place_object and set_size take a preset of the object's own kind, checked here
// so the reply names that kind's presets; set_zones turns use-zone sides on or off in one state and sets a side's depth
// and insets (furnish.14, .20), its commands checked together before any is sent and submitted in one serial slot of
// the session.
//
// Options (toolsreview AC-01, in place of set_desk, set_chairs and set_opens_into): set_options switches a built-in
// unit within its family, found by the kinds table's `opensInto` column, never by kind id, and turns "With computer"
// and "Round chairs" on or off, in every layout, through `setOption`; the domain refuses a kind that doesn't list the
// option with its own reason. A switch drops every option (`setObjectKind`), so it goes first; all of them are checked
// together and sent in one serial slot (`editAll`), so a refused one leaves nothing done.
//
// Colour (colours.09, .10): set_colour and place_object's colour take a swatch name of the piece's material or a hex,
// built into the command by the editor's colourCommand and colourFor, which refuse a colour near the selection blue.
//
// Placing and moving pieces live in object-moves.ts.

type ObjectTools = Pick<DrawingTools, "placeObject" | "moveObject" | "breakApart" | "placeSet" | "setConfiguration" | "setStair" | "setSize" | "setZones" | "setOptions" | "setColour" | "setStairBelow">;

/** The configuration IDs of an object's kind, or the refusal naming the ones it has. */
function checkConfig(o: LayoutObject, config: string): string | null {
  const ids = configsOf(o).map((c) => c.id);
  return ids.includes(config) ? null : `${o.name} has the configurations ${ids.join(", ")}`;
}

export function objectTools({ session, editReply, edit }: ToolKit): ObjectTools {
  const { placeObject, moveObject, placeSet } = objectMoves({ session, editReply, edit });

  /** Where an edit to a whole object happened: the centre of its first placement, read after the edit. */
  function objectCentre(doc: Document, objectId: string): () => Point | null {
    const first = sortedIds(doc.placements).find((id) => doc.placements[id]?.object === objectId);
    return () => (first === undefined ? null : centreOf(session.drawing(), first));
  }
  /** Turns an object's option on or off (library.10); the domain answers for a kind that doesn't list it. */
  async function setOptions({ object, opensInto, computer, roundChairs }: Parameters<DrawingTools["setOptions"]>[0]): Promise<Reply> {
    const doc = session.drawing();
    if (doc === null) return fail(NO_DRAWING);
    if (opensInto === undefined && computer === undefined && roundChairs === undefined) return fail("Pass opensInto, computer or roundChairs");
    const o = objectOf(doc, object);
    if (o === null) return fail(noObject(object));
    const commands: Command[] = [];
    if (opensInto !== undefined) {
      const units = familyKinds("builtIn");
      if (kindOf(o.kind)?.family !== "builtIn") return fail(`${o.name} (${o.id}) is not a built-in unit`);
      const kind = units.find((k) => k.opensInto?.toLowerCase() === opensInto);
      if (kind === undefined) return fail(`A built-in unit opens into ${units.flatMap((k) => k.opensInto?.toLowerCase() ?? []).join(", ")}`);
      commands.push({ type: "setObjectKind", objectId: object, kind: kind.id });
    }
    const options: [ObjectOption, boolean | undefined][] = [["computer", computer], ["roundChairs", roundChairs]];
    for (const [option, on] of options) if (on !== undefined) commands.push({ type: "setOption", objectId: object, option, on });
    const r = await session.editAll(commands);
    if (r.ok) {
      const centre = objectCentre(doc, object)();
      if (centre !== null) session.pointAt(centre);
      return editReply(doc, r.value, { object });
    }
    const { error, done, refused } = r.error;
    if (refused) return fail(error); // checked together on the current drawing: nothing was sent
    return fail(done === 0 ? error : `${error} (after ${done} of ${commands.length} changes)`);
  }

  return {
    placeObject,
    moveObject,
    async setConfiguration({ layout: state, object, config }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const found = placementIn(doc, state, object);
      if (!found.ok) return fail(found.error);
      const { placement: p, state: ref } = found.value;
      const o = objectOf(doc, object);
      const refused = o === null ? noObject(object) : checkConfig(o, config);
      if (refused !== null) return fail(refused);
      return edit({ type: "setConfiguration", placementId: p.id, config }, () => centreOf(session.drawing(), p.id), () => ({ object, layout: ref.id }));
    },
    async setSize({ object, preset, config, width, depth, height, elevation, backArm, leftArm }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const heights = height !== undefined || elevation !== undefined;
      const armsGiven = backArm !== undefined || leftArm !== undefined;
      if (preset !== undefined && (config !== undefined || width !== undefined || depth !== undefined || heights || armsGiven)) {
        return fail("Pass either a preset, or a size (width, depth, height, elevation, config, backArm, leftArm), not both");
      }
      if (preset === undefined && width === undefined && depth === undefined && !heights && !armsGiven) return fail("Pass a preset, or width and depth, or a height, elevation, backArm or leftArm");
      const o = objectOf(doc, object);
      if (o === null) return fail(noObject(object));
      // The arms go in the same size command as the width and depth, checked once with them (catalog.18).
      const current = armsOf(o);
      if (armsGiven && current === null) return fail(MESSAGES.noArms);
      const arms = armsGiven && current !== null ? { arms: { back: backArm ?? current.back, left: leftArm ?? current.left } } : {};
      if (preset !== undefined) {
        const k = kindOf(o.kind);
        const p = k === null ? err(`${o.name} has no presets`) : presetIn(k, preset);
        if (!p.ok) return fail(p.error);
        const size = presetSize(o.kind, p.value.id, o); // its heights where it gives them, else the piece's (catalog.07)
        if (size === null) return fail(noObject(object));
        return edit({ type: "setObjectSize", objectId: object, w: p.value.w, d: size.d, h: size.h, z: size.z }, objectCentre(doc, object), () => ({ object }));
      }
      if ((width === undefined) !== (depth === undefined)) return fail("Pass both width and depth");
      const configs = configsOf(o).map((c) => c.id);
      const only = configs.length === 1 ? configs[0] : undefined;
      const which = config ?? only;
      if (which === undefined) return fail(`${o.name} has the configurations ${configs.join(", ")}: pass config`);
      const refused = checkConfig(o, which);
      if (refused !== null) return fail(refused);
      // Heights or arms alone keep the width (every configuration shares it) and every depth.
      const w = width ?? o.w[which];
      if (w === undefined) return fail(noObject(object));
      return edit({
        type: "setObjectSize", objectId: object, w, d: depth === undefined ? {} : { [which]: depth },
        ...(height === undefined ? {} : { h: { [which]: height } }),
        ...(elevation === undefined ? {} : { z: { [which]: elevation } }),
        ...arms,
      }, objectCentre(doc, object), () => ({ object }));
    },
    async setZones({ layout: state, object, ...args }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const found = placementIn(doc, state, object);
      if (!found.ok) return fail(found.error);
      const { placement: p, state: ref } = found.value;
      const o = objectOf(doc, object);
      if (o === null) return fail(noObject(object));
      if (configsOf(o).every((c) => c.zone === null)) return fail(`${o.name} (${o.id}) has no use zone`);
      const given: Record<Side, ZoneArg | undefined> = { front: args.front, back: args.back, left: args.left, right: args.right };
      // A boolean turns its side on or off; "default" and numbers turn it on; a side left out stays as it is.
      const on = (side: Side): boolean => {
        const arg = given[side];
        return arg === undefined ? p.sides[side] : typeof arg === "boolean" ? arg : true;
      };
      const commands: Command[] = [{ type: "setZoneSides", placementId: p.id, sides: { front: on("front"), back: on("back"), left: on("left"), right: on("right") } }];
      for (const side of SIDE_IDS) {
        const arg = given[side];
        if (arg === undefined || typeof arg === "boolean") continue;
        if (arg === "default") {
          commands.push({ type: "setZoneExtent", placementId: p.id, side, extent: null });
          continue;
        }
        // Read as on: the side may be about to turn on, and zoneExtent is null for a side that is off.
        const now = zoneExtent(doc, { ...p, sides: withSide(p.sides, side, true) }, side);
        const { depth = now?.depth, start = now?.start, end = now?.end } = arg;
        if (depth === undefined || start === undefined || end === undefined) {
          return fail(`${o.name} (${o.id}) has no use zone in this configuration: pass depth, start and end`);
        }
        commands.push({ type: "setZoneExtent", placementId: p.id, side, extent: { depth, start, end } });
      }
      const r = await session.editAll(commands);
      if (r.ok) {
        const centre = centreOf(session.drawing(), p.id);
        if (centre !== null) session.pointAt(centre);
        return editReply(doc, r.value, { object, layout: ref.id });
      }
      const { error, done, refused } = r.error;
      if (refused) return fail(error); // checked together on the current drawing: nothing was sent
      return fail(done === 0 ? error : `${error} (after ${done} of ${commands.length} changes)`);
    },
    setOptions,
    async setStair({ object, riser, going, handrail, handrailLeft: left, handrailRight: right, hooks, leftEntry }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if ([riser, going, handrail, left, right, hooks, leftEntry].every((v) => v === undefined)) return fail("Pass a riser, a going, a handrail, hooks, leftEntry or several");
      const o = objectOf(doc, object);
      if (o === null) return fail(noObject(object));
      const sides = { ...(left === undefined ? {} : { handrailLeft: left }), ...(right === undefined ? {} : { handrailRight: right }) };
      const options = { ...(hooks === undefined ? {} : { hooks }), ...(leftEntry === undefined ? {} : { leftEntry }) };
      const values = { ...(riser === undefined ? {} : { riser }), ...(going === undefined ? {} : { going }), ...(handrail === undefined ? {} : { handrail }), ...sides, ...options };
      return edit({ type: "setStair", objectId: object, ...values }, objectCentre(doc, object), () => ({ object }));
    },
    async setStairBelow({ object, guard, sides }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if (objectOf(doc, object) === null) return fail(noObject(object));
      return edit({ type: "setStairBelow", objectId: object, ...(guard === undefined ? {} : { guard }), ...(sides === undefined ? {} : { sides }) }, objectCentre(doc, object), () => ({ object }));
    },
    async setColour({ objects, colour }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      const missing = objects.find((id) => objectOf(doc, id) === null);
      if (missing !== undefined) return fail(noObject(missing));
      // Built by the editor, which refuses the selection blue and a name off the material's list (colours.10).
      const command = colourCommand((id) => objectOf(doc, id)?.kind ?? null, objects, colour);
      if (!command.ok) return fail(command.error);
      return edit(command.value, objectCentre(doc, objects[0] ?? ""), () => ({ objects: [...objects] }));
    },
    placeSet,
    async breakApart({ object }) {
      const doc = session.drawing();
      if (doc === null) return fail(NO_DRAWING);
      if (objectOf(doc, object) === null) return fail(noObject(object));
      const broken = brokenApart(doc, object);
      if (!broken.ok) return fail(broken.error);
      const near = objectCentre(doc, object)(); // read now: the set is gone after the edit
      return edit({ type: "placePieces", opId: session.newId(), ...broken.value }, () => near, (patch) => ({
        objects: (patch?.puts ?? []).filter((p) => p.table === "objects").map((p) => p.entity.id),
      }));
    },
  };
}
