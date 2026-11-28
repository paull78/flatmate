import { describe, expect, it } from "vitest";
import { needsPhoneNote } from "../src/demo/phone-note";

// The phone note (spec demo, AC-10): shown when the device has no fine pointer (no mouse or trackpad), whatever its width.

const media = (fine: boolean) => (query: string) => ({ matches: query === "(any-pointer: fine)" ? fine : false });

describe("needsPhoneNote", () => {
  it("a fine pointer needs no note", () => {
    expect(needsPhoneNote(media(true))).toBe(false);
  });

  it("no fine pointer needs the note", () => {
    expect(needsPhoneNote(media(false))).toBe(true);
  });
});
