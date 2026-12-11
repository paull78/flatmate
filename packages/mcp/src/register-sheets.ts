import { MAX_SHEET_TEXT, SCALE_REFUSAL, SHEET_SLOTS } from "@fm/domain";
import { result, strict, type Tool } from "./register-kit";
import { SCHEMAS } from "./schemas";
import type { DrawingTools } from "./tool-types";

/** The PDF's sheets. */
export function registerSheets(tool: Tool, tools: DrawingTools): void {
  tool(
    "add_sheet",
    {
      description:
        `Add a sheet to the PDF: a plan (one drawing), a compare sheet (two to ${SHEET_SLOTS.length} drawings at one scale and one framing, in ` +
        "panes that share their edges), a cover (one drawing beside the project's title and an index of the sheets), " +
        `a section (\`section\`, a letter, for one to ${SHEET_SLOTS.length} layouts, split like a compare sheet) or ` +
        "a report (no drawing, `text` in columns, flowing onto as many numbered pages as it needs). It goes after `after`, or last. `inPdf` false keeps it out of the PDF and its numbering; `marks` false leaves the section marks off its plans. " +
        "get_drawing's sheets lists every sheet in order: id, kind, title, number (null when not In PDF), pages, scale (what it prints at; null on a report), " +
        "ownScale, partOfPlan (the frame leaves part of the plan out: a note, never an error), and drawings, framing, finishes, split, section, or for a report its length, first line and size. " +
        "A project starts with an automatic list, one plan per layout and per loft with pieces of its own, with ids auto/ and its place (sheetsAutomatic: true), so re-read " +
        "them if a layout or a loft changes. The first edit to the list stores every sheet under the id it has then, so an id read just before it stays good. " +
        "From then on the list is yours: a new layout gets no sheet by itself, and deleting a layout or a deck takes its sheets with it. " +
        "Refused like any edit. The reply's result gives the sheet's id.",
      inputSchema: strict(SCHEMAS.add_sheet),
    },
    async (args) => result(await tools.addSheet(args)),
  );
  tool(
    "set_sheet",
    {
      description:
        `Change a sheet's title, inPdf, scale, size, drawings, section, split, framing, finishes, marks or text: what's left out stays. ${SCALE_REFUSAL}, so the sheet can be measured with a scale ruler. ` +
        "Framing is in metres, not on paper, so it survives a scale change; a compare sheet's panes share it. A sheet prints what its frame shows, however little. " +
        `A report's text replaces the whole text, up to ${MAX_SHEET_TEXT.toLocaleString("en-US")} characters: read_report it first. Someone typing in that report keeps their words, and leaving their box then overwrites yours, as the last writer wins, ` +
        "so read it again after they stop. What a kind doesn't print is refused (text on a plan, a scale on a report).",
      inputSchema: strict(SCHEMAS.set_sheet),
    },
    async (args) => result(await tools.setSheet(args)),
  );
  tool(
    "delete_sheet",
    { description: "Delete a sheet from the PDF; a layout it drew stays. The last sheet can't be deleted.", inputSchema: strict(SCHEMAS.delete_sheet) },
    async (args) => result(await tools.deleteSheet(args)),
  );
  tool(
    "move_sheet",
    { description: "Move a sheet to `index` (from zero) in the list, which is the PDF's order; the numbers follow.", inputSchema: strict(SCHEMAS.move_sheet) },
    async (args) => result(await tools.moveSheet(args)),
  );
  tool(
    "read_report",
    { description: "The whole text of the report `sheet`, as stored, with its marks and line breaks. get_drawing and every edit's reply give only its length and first line.", inputSchema: strict(SCHEMAS.read_report) },
    async (args) => result(await tools.readReport(args)),
  );
}
