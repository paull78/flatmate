// Readers of what the editor shows, shared by the tests: a shell's tool state and fields, a scene's layers, and the
// primitives of a layer or a sheet page by kind.
import type { Document } from "@fm/domain";
import { viewedLevel, type EditorState } from "../src/state";
import type { Event } from "../src/ports/events";
import { handles } from "../src/view/handles";
import type { SheetPage } from "../src/export/sheet";
import type { ObjectGhost } from "../src/tools/types";
import type { LayerName, Primitive, Scene } from "../src/view/scene-types";
import type { Field, ViewModel } from "../src/view/view-model-types";
import { FakeShell } from "./fake-shell";

export type Segment = Extract<Primitive, { kind: "segment" }>;
export type Arc = Extract<Primitive, { kind: "arc" }>;
export type Text = Extract<Primitive, { kind: "text" }>;

/** The object tool's ghost, or null with another tool. */
export const ghost = (shell: FakeShell): ObjectGhost | null => (shell.state.tool.name === "object" ? shell.state.tool.state.ghost : null);

/** The select tool's state, or null with another tool. */
export const selectState = (shell: FakeShell) => (shell.state.tool.name === "select" ? shell.state.tool.state : null);

/** The select tool's state kind, or null with another tool. */
export const selectKind = (shell: FakeShell): string | null => (shell.state.tool.name === "select" ? shell.state.tool.state.kind : null);

/** The select tool's moving state, or null. */
export function moving(shell: FakeShell) {
  const t = shell.state.tool;
  return t.name === "select" && t.state.kind === "moving" ? t.state : null;
}

/** The command bar's prompt. */
export const prompt = (shell: FakeShell): string => shell.view().commandBar.prompt;

/** The viewed level's height, or undefined at the floor. */
export const viewedHeight = (shell: FakeShell): number | undefined => viewedLevel(shell.state)?.height;

/** The properties panel's fields, or none. */
export const fields = (vm: ViewModel): Field[] => ("fields" in vm.properties ? vm.properties.fields : []);

/** Types a value into a properties field. */
export const setField = (shell: FakeShell, fieldId: string, value: string): void => void shell.ui({ type: "setField", fieldId, value });

/** A shell on the document with the export panel open. */
export const exportOpened = (doc: Document): FakeShell => {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "openExport" });
  return shell;
};

/** The open sheets view; throws if it isn't open. */
export function sheetsView(shell: FakeShell) {
  const v = shell.view().sheetsView;
  if (!v) throw new Error("the view isn't open");
  return v;
}

/** A scene layer's primitives. */
export const layer = (scene: Scene, name: LayerName): readonly Primitive[] => scene.layers.find((l) => l.name === name)?.primitives ?? [];

/** A layer of the shell's scene. */
export const shellLayer = (shell: FakeShell, name: LayerName): readonly Primitive[] => shell.scene().layers.find((l) => l.name === name)?.primitives ?? [];

/** The shell's overlays layer. */
export const overlays = (shell: FakeShell): readonly Primitive[] => shell.scene().layers.find((l) => l.name === "overlays")?.primitives ?? [];

export const segments = (ps: readonly Primitive[]): Segment[] => ps.flatMap((p) => (p.kind === "segment" ? [p] : []));

export const polygons = (ps: readonly Primitive[]) => ps.flatMap((p) => (p.kind === "polygon" ? [p] : []));

export const arcs = (ps: readonly Primitive[]): Arc[] => ps.flatMap((p) => (p.kind === "arc" ? [p] : []));

/** The arcs that close a full circle. */
export const fullArcs = (ps: readonly Primitive[]) => ps.filter((p) => p.kind === "arc" && Math.abs(p.to - p.from - 2 * Math.PI) < 1e-12);

/** Whether an arc is a full circle. */
export const fullCircle = (a: Arc) => Math.abs(a.to - a.from - 2 * Math.PI) < 1e-12;

/** The strings of the text primitives. */
export const texts = (ps: readonly Primitive[]): string[] => ps.flatMap((p) => (p.kind === "text" ? [p.text] : []));

/** A sheet page's text primitives. */
export const pageTexts = (page: SheetPage): Text[] => page.primitives.flatMap((p) => (p.kind === "text" ? [p] : []));

/** A sheet page's strings. */
export const pageStrings = (page: SheetPage): string[] => page.primitives.flatMap((p) => (p.kind === "text" ? [p.text] : []));

/** A segment's width in pixels, NaN for a width in metres. */
export const widthPx = (s: Segment): number => ("px" in s.width ? s.width.px : NaN);

/** The zone depth and end handles. */
export const zoneHandles = (state: EditorState, doc: Document) => handles(state, doc).filter((h) => h.kind === "zoneDepth" || h.kind === "zoneEnd");

/** A key pressed with the command key (meta). */
export const metaKey = (key: string): Event => ({ type: "key", key, mods: { shift: false, ctrl: false, alt: false, meta: true } });
