import { MAX_SHEET_TEXT, SHEET_SCALES, SHEET_SIZES, SHEET_SLOTS, SHEET_SPLITS, SHEET_KINDS } from "@fm/domain";
import { z } from "zod";
import { coord, id, layout, name } from "./schema-parts";

// Sheets (sheetset; AC-15): the kinds, splits and sizes are the domain's lists. A scale and a text are only bounded here, so
// a wrong one reads in the domain's words, as a refused edit does; the text's bound stops a flood, not a long report.
const sheetId = id.describe("A sheet id from get_drawing's sheets");
const sheetFields = {
  inPdf: z.boolean().optional().describe("Whether it prints and takes a number; default true on a new sheet"),
  scale: z.union([z.number(), z.literal("general")]).optional().describe(`The N of its own scale of one to N, one of ${SHEET_SCALES.join(", ")}, or "general" to follow the set's generalScale (the default)`),
  split: z.enum(SHEET_SPLITS).optional().describe("A compare or section sheet's panes: auto (whichever lets the drawing be largest; the default), stacked or sideBySide"),
  framing: z.object({ x: coord, y: coord }).optional().describe("The point at the frame's centre, in metres from the centre of what's drawn on the floor (on a section sheet, of the section: along the cut and up), y up; both zero (the default) centres it"),
  finishes: z.boolean().optional().describe("Whether it draws floor finishes; default true"),
  marks: z.boolean().optional().describe("Whether its plans draw the section marks; default true"),
  drawings: z
    .array(z.object({ layout, deck: id.optional().describe("A loft's deck id from get_drawing's levels; left out for the floor") }))
    .max(16)
    .optional()
    .describe(`What it draws, each a layout at a level: one on a plan or a cover, two to ${SHEET_SLOTS.length} on a compare sheet, one to ${SHEET_SLOTS.length} floor layouts on a section sheet, none on a report`),
  text: z.string().max(5 * MAX_SHEET_TEXT).optional().describe(`A report's whole text, up to ${MAX_SHEET_TEXT.toLocaleString("en-US")} characters: # title, ## heading, **bold**, *italic*; a blank line starts a paragraph`),
  size: z.enum(SHEET_SIZES).optional().describe("A report's body size; default normal"),
  section: id.optional().describe("A section sheet's section, a letter from get_drawing's sections"),
};

export const SHEET_SCHEMAS = {
  add_sheet: {
    kind: z.enum(SHEET_KINDS).describe(SHEET_KINDS.join(", ")),
    title: name.describe("Its title, printed on the page and in the cover's index"),
    after: sheetId.optional().describe("The sheet it follows; default: the end of the list"),
    ...sheetFields,
  },
  set_sheet: { sheet: sheetId, title: name.optional().describe("Its title, printed on the page and in the cover's index"), ...sheetFields },
  delete_sheet: { sheet: sheetId },
  move_sheet: { sheet: sheetId, index: z.number().int().describe("Its place in the list once moved, counted from zero") },
  read_report: { sheet: sheetId.describe("A report's sheet id from get_drawing's sheets") },
};
