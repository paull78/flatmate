import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REPO_URL, versionOf } from "../src/version";

// The demo's version (siteversion.02, .03, .07; siteversion step 01, AC-01, AC-02, AC-06): `git describe` output in, the
// version as shown, whether it is exactly a published release, and what it links to.

const MAIN = `${REPO_URL}/tree/main`;
const tag = (v: string): string => `${REPO_URL}/releases/tag/v${v}`;

describe("the demo's version", () => {
  it("is the release at an exact published tag, linked to the tag", () => {
    expect(versionOf("published/v0.1.5")).toEqual({ version: "0.1.5", exact: true, url: tag("0.1.5") });
  });

  it("counts the commits after the tag, linked to main", () => {
    expect(versionOf("published/v0.1.5-3-gabc1234")).toEqual({ version: "0.1.5+3", exact: false, url: MAIN });
  });

  it("reads the public repo's own tags", () => {
    expect(versionOf("v0.1.5")).toEqual({ version: "0.1.5", exact: true, url: tag("0.1.5") });
    expect(versionOf("v0.1.5-2-gdeadbee")).toEqual({ version: "0.1.5+2", exact: false, url: MAIN });
  });

  it("is dev with no tag, or a tag that isn't a version", () => {
    for (const d of [null, "", "published/foo", "abc1234", "v1.2"]) expect(versionOf(d), String(d)).toEqual({ version: "dev", exact: false, url: MAIN });
  });

  it("links to the repo the demo's Source link names", () => {
    const line = readFileSync(new URL("../../packages/web/src/demo/DemoLine.tsx", import.meta.url), "utf8");
    expect(/SOURCE_URL = "([^"]+)"/.exec(line)?.[1]).toBe(REPO_URL);
  });
});
