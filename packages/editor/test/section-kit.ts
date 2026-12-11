// The section tests' fixture: section "A" across the sample room from (1, 2) to (5, 2), selected by a click on it.
import type { Command, Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { expect } from "vitest";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

export const add = (a: Point, b: Point, side: 1 | -1 = 1, depth: number | null = null): Command => ({ type: "addSection", a, b, side, depth });

export const P = (x: number, y: number): Point => ({ x, y });

export const LINE = add(P(1, 2), P(5, 2));

export const SELECTED = [{ table: "sections", id: "A" }];

export const row = (shell: FakeShell) => shell.doc().sections["A"];

export const past = (shell: FakeShell): number => shell.state.undo.past.length;

export function selected(doc: Document = withCommands(roomDoc(), LINE)): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.click(P(3, 2));
  expect(shell.state.selection).toEqual(SELECTED);
  return shell;
}
