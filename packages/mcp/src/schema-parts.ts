import { shown } from "@fm/domain";
import { isWireId, MAX_NAME_CHARS } from "@fm/protocol";
import { z } from "zod";

// The parts every group's schemas share (schemas.ts assembles the tools' schemas).

export const m = shown;

// The MCP trust boundary (process lesson 29): every tool input is bounded in shape and size here. The SDK parses
// arguments with these shapes before a handler runs; unknown fields are dropped.

export const MAX_COORD = 10_000; // metres: a floor plan, not a map
export const MAX_SIZE = 1_000; // metres
export const MAX_DELETE = 50;
export const MAX_WALLS = 50;
export const MAX_OBJECTS_MOVED = 200; // pieces a move_walls call may carry
export const MAX_FIELD_VALUE = 1_000; // characters: a bound for the boundary; the domain checks each field's own limit

export const coord = z.number().min(-MAX_COORD).max(MAX_COORD);
export const point = z.object({ x: coord, y: coord }).describe("A point in metres; y points up");
export const size = z.number().gt(0).max(MAX_SIZE);
export const id = z.string().refine(isWireId, { message: "Not an id: use the ids get_drawing returns" });
export const name = z.string().trim().min(1).max(MAX_NAME_CHARS);
export const rotation = z.number().int().describe("Whole degrees, counter-clockwise; at 0 the front faces −y");
export const layout = id.describe("A layout id from get_drawing's layouts");
export const object = id.describe("An object id from get_drawing's objects");
export const centre = point.describe("The footprint's centre in metres; y points up");
export const deck = id.describe("A deck id from get_drawing's decks");
