import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FakeShell, labelledDoc, withCommands } from "@fm/editor/testing";
import { PropertiesPanel } from "../src/panels/PropertiesPanel";

// The Colour row in the panel (spec: colours, AC-06): the finish-style summary button with its swatch and "Default";
// opened, the swatch select and Custom's picker beside its hex, the same ColourField as the finishes' Custom.

function sofaShell(): FakeShell {
  const doc = labelledDoc();
  const state = Object.keys(doc.states)[0] ?? "";
  const shell = FakeShell.withDocument(withCommands(doc, { type: "placeObject", opId: "n", state, object: { kind: "sofa" }, at: { x: 1.5, y: 3.6 }, deck: null }));
  shell.state = { ...shell.state, selection: [{ table: "placements", id: "n/p0" }] };
  return shell;
}

describe("the Colour row in Properties (AC-06)", () => {
  it("shows Default closed, and the swatches and Custom's picker once opened", () => {
    const shell = sofaShell();
    const closed = renderToStaticMarkup(<PropertiesPanel view={shell.view()} send={() => {}} />);
    expect(closed).toContain('data-finish-id="row:colour"');
    expect(closed).toContain("Default");
    expect(closed).not.toContain('data-colour-for="Custom"');
    shell.ui({ type: "toggleFinish", id: "row:colour" });
    const open = renderToStaticMarkup(<PropertiesPanel view={shell.view()} send={() => {}} />);
    expect(open).toContain("Navy");
    expect(open).toContain('data-colour-for="Custom"');
    expect(open).toContain('data-field-id="colourHex"');
  });
});
