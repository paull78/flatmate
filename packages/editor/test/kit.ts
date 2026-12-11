// Fixtures shared by the editor tests that sync-tests don't need: commands and references, a few documents, and
// shells and states set up to a point.
import {
  CEILING_ID, UNDERLAY_ID, emptyDocument, execute, footprints, levels, motifDefaults, quadCentre, rectangleRoom, unwrap, validateDocument,
  type Ceiling, type Command, type Document, type EntityRef, type Level, type Underlay,
} from "@fm/domain";
import type { Point } from "@fm/protocol";
import { expect } from "vitest";
import type { EditorState } from "../src/state";
import { aggregateLayout, type AggregateLayout } from "../src/view/aggregate";
import { objectsLayer } from "../src/view/objects-layer";
import { CANVAS_STYLE, type PlanStyle } from "../src/view/plan-style";
import { floorView, viewAt } from "../src/view/plan-view";
import { LOFT_ROOM_LOFT, clearRoomDoc, localState, roomDoc, studioDoc, wallBetween, withCommands } from "./builders";
import { FakeHost, FakeShell } from "./fake-shell";

/** Places a piece of `kind` at (x, y) in s0, on the floor. */
export const placeXY = (opId: string, kind: string, x: number, y: number, rotation = 0): Command => ({ type: "placeObject", deck: null, opId, state: "s0", object: { kind }, at: { x, y }, rotation });

/** Places a piece of `kind` at a point in s0, on the floor. */
export const placeAt = (opId: string, kind: string, at: Point, rotation = 0): Command => ({ type: "placeObject", deck: null, opId, state: "s0", object: { kind }, at, rotation });

/** Draws a wall between two points. */
export const wallCommand = (opId: string, from: [number, number], to: [number, number]): Command => ({ type: "addWall", opId, from: { at: { x: from[0], y: from[1] } }, to: { at: { x: to[0], y: to[1] } } });

/** Sets a project field. */
export const projectField = (key: string, value: string): Command => ({ type: "setProjectField", key, value });

export const piece = (id: string): EntityRef => ({ table: "placements", id });

export const zone = (id: string): EntityRef => ({ table: "zoneLabels", id });

/** The plain dark blue finish. */
export const navy = { ...motifDefaults("plain"), colour: "#2f3e57" };

/** The sample room under the given ceiling row. */
export const roofed = (c: Omit<Ceiling, "id">): Document => ({ ...roomDoc(), ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });

/** The sample room with a swing door 2.6 m along its south wall. */
export const doorDoc = (): Document => {
  const doc = roomDoc();
  return withCommands(doc, { type: "addOpening", opId: "d", wall: wallBetween(doc, { x: 0, y: 0 }, { x: 6, y: 0 }), kind: "swing", offset: 2.6, side: "left" });
};

/** The sample room's north wall. */
export const north = (doc: Document): string => wallBetween(doc, { x: 6, y: 4 }, { x: 0, y: 4 });

/** The document, after checking it's valid. */
export function checked(doc: Document): Document {
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  return doc;
}

/** A shell on a valid document with a 10 cm snap step. */
export function checkedShell(doc: Document): FakeShell {
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "setSnapStep", step: 0.1 });
  return shell;
}

/** A shell on the document with what's at `at` clicked. */
export function selectedAt(doc: Document, at: { x: number; y: number }): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.click(at);
  return shell;
}

/** A local state with the selection and zoom given. */
export function selecting(doc: Document, selection: EntityRef[], zoom = 80): EditorState {
  const s = localState(new FakeHost(), doc);
  return { ...s, selection, camera: { ...s.camera, zoom } };
}

/** The level of a loft deck (the loft room's by default). */
export const loftLevel = (doc: Document, deck: string = LOFT_ROOM_LOFT): Level => {
  const level = levels(doc).find((l) => l.deckIds.includes(deck));
  if (!level) throw new Error("no loft level");
  return level;
};

/** The objects layer at a loft's level (the loft room's by default). */
export const atLoft = (doc: Document, deck: string = LOFT_ROOM_LOFT) => objectsLayer(doc, viewAt("s0", loftLevel(doc, deck)), CANVAS_STYLE, "", 80);

/** The objects layer at the floor. */
export const atFloor = (doc: Document, style: PlanStyle = CANVAS_STYLE, selected = "") => objectsLayer(doc, floorView(doc, "s0"), style, selected, 80);

/** An aggregate kind's layout; throws for another kind. */
export function layoutOf(kind: string, w: number, d: number): AggregateLayout {
  const layout = aggregateLayout(kind, w, d);
  if (!layout) throw new Error(`${kind} is not an aggregate`);
  return layout;
}

/** A sheet-dated host: today is 2026-10-13. */
export function datedHost(): FakeHost {
  const h = new FakeHost();
  h.today = () => "2026-10-13";
  return h;
}

/** The sample room under a 30° shed roof falling to −y, 2.50 at its eaves. */
export const shed = (): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 });

/** The sample room under a 35° gable (falls −y), 2.30 at its eaves, with a 30 cm overhang. */
export const gable = (): Document => roofed({ height: 2.3, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3 });

/** A 3.2 × 2 m room from the origin. */
export const smallRoom = (): Document => withCommands(emptyDocument(), ...rectangleRoom({ x: 0, y: 0 }, 3.2, 2));

/** A clear 3 × 3 m room with the commands run in it. */
export const squareRoom = (...cmds: Command[]): Document => withCommands(clearRoomDoc(3, 3, "c"), ...cmds);

/** The sample room with a loft deck "m". */
export const loftDoc = (): Document => withCommands(roomDoc(), { type: "addDeck", opId: "m", preset: "loft", at: { x: 1.2, y: 2.5 } });

/** An empty document with the commands run in order. */
export const fromEmpty = (...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, emptyDocument());

/** A shell on the sample room with the commands run. */
export const shellWith = (...cmds: Command[]): FakeShell => FakeShell.withDocument(withCommands(roomDoc(), ...cmds));

/** A shell on the studio with the 3D view open. */
export function open3d(): FakeShell {
  const s = FakeShell.withDocument(studioDoc());
  s.key("3");
  return s;
}

/** Places a piece of `kind` at a point in s0 on a deck, or on the floor for null. */
export const placeOnDeck = (opId: string, kind: string, at: Point, deck: string | null): Command => ({ type: "placeObject", opId, state: "s0", object: { kind }, at, rotation: 0, deck });

/** Places corner desk "k". */
export const cornerDesk = (at: Point, rotation: number): Command => ({ type: "placeObject", deck: null, opId: "k", state: "s0", object: { kind: "cornerDesk" }, at, rotation });

/** Adds a roof window, 78 × 118 cm by default. */
export const roofWindow = (opId: string, x: number, y: number, w = 0.78, l = 1.18): Command => ({ type: "addRoofWindow", opId, at: { x, y }, w, l });

/** A flat ceiling at a height. */
export const ceiling = (height: number): Command => ({ type: "setCeiling", height });

/** A 2 m wall from (20, y), far from the sample room. */
export const wallAtY = (y: number): Command => ({ type: "addWall", opId: `w${y}`, from: { at: { x: 20, y } }, to: { at: { x: 22, y } } });

/** A second layout, Night, with piece "p" copied as "p1" at (1, 0.5). */
export function withSecondLayout(doc: Document): Document {
  const p = doc.placements["p"];
  if (!p) throw new Error("no placement");
  return {
    ...doc,
    states: { ...doc.states, s1: { id: "s1", name: "Night", order: 1 } },
    placements: { ...doc.placements, p1: { ...p, id: "p1", state: "s1", at: { x: 1, y: 0.5 } } },
  };
}

/** Where the studio's bed is. */
export const BED = { x: 1.5, y: 2 };

/** A shell with what's at `click` (the studio's bed by default) selected. */
export function bedSelected(doc: Document = studioDoc(), click: Point = BED): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.click(click);
  return shell;
}

/** A shell with a 10 cm snap step and a stair kind picked. */
export function stairShell(doc: Document, kind = "stair"): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "setSnapStep", step: 0.1 });
  shell.ui({ type: "pickKind", kind });
  return shell;
}

/** The underlay row; throws if there is none. */
export function underlayRow(doc: Document): Underlay {
  const u = doc.underlays[UNDERLAY_ID];
  if (!u) throw new Error("no underlay row");
  return u;
}

/** The sample room's south wall. */
export const south = (doc: Document): string => wallBetween(doc, { x: 0, y: 0 }, { x: 6, y: 0 });

/** The sample room's east wall. */
export const east = (doc: Document): string => wallBetween(doc, { x: 6, y: 0 }, { x: 6, y: 4 });

/** The centre of the first piece's footprint. */
export const centreOf = (doc: Document): Point => quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []) ?? { x: Number.NaN, y: Number.NaN };
