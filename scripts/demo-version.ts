// Prints the demo's version for scripts/demo-build.sh, one line: "<version> <exact|ahead> <url>" (siteversion.02).
// The private repo's `published/v*` tags first, else the public repo's `v*` ones, else none ("dev").
import { execFileSync } from "node:child_process";
import { versionOf } from "./src/version";

function describe(match: string): string | null {
  try {
    return execFileSync("git", ["describe", "--tags", "--match", match], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

const v = versionOf(describe("published/v*") ?? describe("v*"));
console.log(`${v.version} ${v.exact ? "exact" : "ahead"} ${v.url}`);
