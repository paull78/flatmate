import { describe, expect, it } from "vitest";
import type { ExportContent } from "@fm/editor";
import { FakeShell, labelledDoc, withCommands } from "@fm/editor/testing";

// A piece's colour shows in 3D only (spec: colours, AC-03; colours.04): the downloaded PDF and SVG of a drawing with a
// navy sofa are byte for byte those of the same drawing with a plain one.

type Drawing = ReturnType<typeof labelledDoc>;

function sofaDoc(colour: string | null): Drawing {
  const doc = labelledDoc();
  const state = Object.keys(doc.states)[0] ?? "";
  const placed = withCommands(doc, { type: "placeObject", opId: "n", state, object: { kind: "sofa" }, at: { x: 1.5, y: 3.4 }, deck: null });
  return colour === null ? placed : withCommands(placed, { type: "setObjectColour", objectIds: ["n/o0"], colour });
}

function download(doc: Drawing, format: "svg" | "pdf"): ExportContent {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "openExport" });
  shell.ui({ type: "download", format });
  const content = shell.effectsOf("saveFile")[0]?.content;
  if (content?.kind !== format) throw new Error(`no ${format} download`);
  return content;
}

describe("a coloured piece on paper (AC-03)", () => {
  it("the PDF and SVG downloads are equal with and without a colour", () => {
    for (const format of ["pdf", "svg"] as const) expect(download(sofaDoc("#2c3e5c"), format)).toEqual(download(sofaDoc(null), format));
  });
});
