import { DECK_SCHEMAS } from "./schemas-decks";
import { LAYOUT_AND_VIEW_SCHEMAS, OPENING_SCHEMAS, SECTION_SCHEMAS } from "./schemas-openings";
import { PIECE_SCHEMAS } from "./schemas-pieces";
import { SHEET_SCHEMAS } from "./schemas-sheets";
import { FIELD_SCHEMAS, WALL_SCHEMAS } from "./schemas-walls";

// Every tool's input schema, assembled from its group's module in the order the tools have always been listed here.
// The shared parts and the trust boundary's bounds are in schema-parts.ts.

export { MAX_COORD, MAX_DELETE, MAX_FIELD_VALUE, MAX_OBJECTS_MOVED, MAX_SIZE, MAX_WALLS } from "./schema-parts";
export { ENDS_WORDS, FALLS_OF_WORD, FALLS_WORDS } from "./schemas-walls";

export const SCHEMAS = {
  ...WALL_SCHEMAS,
  ...SHEET_SCHEMAS,
  ...FIELD_SCHEMAS,
  ...DECK_SCHEMAS,
  ...PIECE_SCHEMAS,
  ...SECTION_SCHEMAS,
  ...OPENING_SCHEMAS,
  ...LAYOUT_AND_VIEW_SCHEMAS,
};
