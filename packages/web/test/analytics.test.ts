import { describe, expect, it } from "vitest";
import { ANALYTICS_SCRIPT, analyticsWanted, type FlagStore } from "../src/demo/analytics";

// The site's analytics rule (spec demo, AC-05), the same as flatmate-site's build.mjs: counted only on the live
// address, never in a browser marked with ?me (?notme undoes it), and never when storage can't be read.

class FakeStore implements FlagStore {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

const SITE = "flatmate.ottana.net";
const at = (hostname: string, search = "") => ({ hostname, search });

describe("analyticsWanted", () => {
  it("another host loads nothing", () => {
    for (const host of ["localhost", "flatmate-site.vercel.app", "127.0.0.1"]) expect(analyticsWanted(at(host), () => new FakeStore())).toBe(false);
  });

  it("the site's host loads the script", () => {
    expect(analyticsWanted(at(SITE, "?sample=studio-20ft"), () => new FakeStore())).toBe(true);
    expect(ANALYTICS_SCRIPT).toBe("/_vercel/insights/script.js");
  });

  it("?me sets the flag and loads nothing, now and later", () => {
    const store = new FakeStore();
    expect(analyticsWanted(at(SITE, "?sample=x&me"), () => store)).toBe(false);
    expect(store.getItem("fm-me")).toBe("1");
    expect(analyticsWanted(at(SITE), () => store)).toBe(false);
  });

  it("?notme clears it", () => {
    const store = new FakeStore();
    store.setItem("fm-me", "1");
    expect(analyticsWanted(at(SITE, "?notme"), () => store)).toBe(true);
    expect(store.getItem("fm-me")).toBeNull();
  });

  it("?meow is not ?me", () => {
    const store = new FakeStore();
    expect(analyticsWanted(at(SITE, "?meow"), () => store)).toBe(true);
    expect(store.getItem("fm-me")).toBeNull();
  });

  it("storage that throws loads nothing and doesn't throw", () => {
    const broken: FlagStore = {
      getItem: () => { throw new Error("SecurityError"); },
      setItem: () => { throw new Error("SecurityError"); },
      removeItem: () => { throw new Error("SecurityError"); },
    };
    expect(analyticsWanted(at(SITE), () => broken)).toBe(false);
    expect(analyticsWanted(at(SITE, "?me"), () => broken)).toBe(false);
    expect(analyticsWanted(at(SITE), () => { throw new Error("SecurityError"); })).toBe(false); // localStorage itself
  });
});
