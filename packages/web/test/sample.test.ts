import { describe, expect, it } from "vitest";
import { emptyStored } from "@fm/protocol";
import { loadSample, readDrawing, sampleFrom } from "../src/sample";

// A sample by link (spec demo): `?sample=<slug>` fetches `samples/<slug>.json` beside the app and hands the editor
// its name and stored document, or the slug alone when anything fails, so the editor shows its toast.

type Call = { url: string };

function fakeFetch(reply: () => Promise<Response>): { fetchFn: (url: string) => Promise<Response>; calls: Call[] } {
  const calls: Call[] = [];
  return { calls, fetchFn: (url) => { calls.push({ url }); return reply(); } };
}

const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

describe("sampleFrom", () => {
  it("is null without a sample param", () => {
    expect(sampleFrom("")).toBeNull();
    expect(sampleFrom("?name=Alice")).toBeNull();
  });

  it("reads the slug as given", () => {
    expect(sampleFrom("?sample=studio-20ft")).toBe("studio-20ft");
    expect(sampleFrom("?name=A&sample=../x")).toBe("../x"); // checked by the loader, so the visitor gets the toast
  });
});

describe("loadSample", () => {
  it("found: the file's name and stored document, fetched beside the app", async () => {
    const { fetchFn, calls } = fakeFetch(json({ name: "20 ft studio", doc: emptyStored() }));
    expect(await loadSample(fetchFn, "/try/", "studio-20ft")).toEqual({ type: "openStarting", name: "20 ft studio", stored: emptyStored() });
    expect(calls).toEqual([{ url: "/try/samples/studio-20ft.json" }]);
  });

  it("missing: the slug alone", async () => {
    const { fetchFn } = fakeFetch(json({ error: "not found" }, 404));
    expect(await loadSample(fetchFn, "/", "studio-20ft")).toEqual({ type: "openStarting", name: "studio-20ft", stored: null });
  });

  it("network error: the slug alone", async () => {
    const { fetchFn } = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(await loadSample(fetchFn, "/", "x")).toEqual({ type: "openStarting", name: "x", stored: null });
  });

  it("not JSON: the slug alone", async () => {
    const { fetchFn } = fakeFetch(async () => new Response("<html>", { status: 200 }));
    expect(await loadSample(fetchFn, "/", "x")).toEqual({ type: "openStarting", name: "x", stored: null });
  });

  it("a missing or empty name: the slug alone", async () => {
    for (const body of [{ doc: emptyStored() }, { name: "", doc: emptyStored() }, { name: 3, doc: emptyStored() }]) {
      const { fetchFn } = fakeFetch(json(body));
      expect(await loadSample(fetchFn, "/", "x")).toEqual({ type: "openStarting", name: "x", stored: null });
    }
  });

  it("a doc that isn't a stored document: the slug alone", async () => {
    const { fetchFn } = fakeFetch(json({ name: "Studio", doc: { walls: "nope" } }));
    expect(await loadSample(fetchFn, "/", "x")).toEqual({ type: "openStarting", name: "x", stored: null });
  });

  it("a malformed slug: refused with no fetch", async () => {
    for (const slug of ["../x", "", "A B", "x".repeat(65)]) {
      const { fetchFn, calls } = fakeFetch(json({ name: "Studio", doc: emptyStored() }));
      expect(await loadSample(fetchFn, "/", slug)).toEqual({ type: "openStarting", name: slug, stored: null });
      expect(calls).toEqual([]);
    }
  });
});

/** A copy of a record without one key, as a file written before that table existed. */
const without = (o: Record<string, unknown>, key: string): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

// A drawing file picked with Open… (spec: collaboration): the same `{ name, doc }` shape as a sample's file, read from text.
describe("readDrawing", () => {
  it("a saved drawing: its name and stored document", () => {
    expect(readDrawing(JSON.stringify({ name: "Studio", doc: emptyStored() }))).toEqual({ name: "Studio", stored: emptyStored() });
  });

  it("a missing, empty or non-string name: null, so the editor names it after the file", () => {
    for (const body of [{ doc: emptyStored() }, { name: "", doc: emptyStored() }, { name: 3, doc: emptyStored() }]) {
      expect(readDrawing(JSON.stringify(body))).toEqual({ name: null, stored: emptyStored() });
    }
  });

  it("a drawing saved before roof windows (no roofWindows table) opens with none (roofwin.20)", () => {
    expect(readDrawing(JSON.stringify({ name: "Old", doc: without(emptyStored(), "roofWindows") }))).toEqual({ name: "Old", stored: emptyStored() });
  });

  it("a drawing with a To ceiling window opens with it, and a window saved with numbers keeps them (AC-10)", () => {
    const row = { wall: "w", kind: "window", width: 1, side: "left", hinge: "a", glazed: false, sill: 0.9 };
    const doc = {
      ...emptyStored(),
      joints: { a: { id: "a", x: 0, y: 0 }, b: { id: "b", x: 6, y: 0 } },
      walls: { w: { id: "w", a: "a", b: "b", thickness: 0.2, top: "ceiling", base: "floor" } },
      openings: { up: { ...row, id: "up", offset: 1, head: "ceiling" }, old: { ...row, id: "old", offset: 3, head: 2.1 } },
    };
    expect(readDrawing(JSON.stringify({ name: "Gable", doc }))).toEqual({ name: "Gable", stored: doc });
  });

  it("a drawing saved before dormers (no dormers table, nor roofWindows) opens with none (dormers.05, AC-15)", () => {
    expect(readDrawing(JSON.stringify({ name: "Old", doc: without(without(emptyStored(), "roofWindows"), "dormers") }))).toEqual({ name: "Old", stored: emptyStored() });
  });

  it("only the roofWindows and dormers tables are filled: a file missing another table is still refused", () => {
    expect(readDrawing(JSON.stringify({ name: "Broken", doc: without(emptyStored(), "walls") }))).toBeNull();
  });

  it("not JSON, not an object, no doc, or a doc that isn't a stored document: null", () => {
    for (const text of ["<html>", "", "[]", "3", JSON.stringify({ name: "x" }), JSON.stringify({ name: "x", doc: { walls: "nope" } })]) {
      expect(readDrawing(text), text).toBeNull();
    }
  });
});
