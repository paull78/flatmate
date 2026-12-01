// The demo's version (spec collaboration, the demo; siteversion.02): read from `git describe`, the latest
// `published/vX.Y.Z` tag publish/publish.sh writes, or in the public repo its own `vX.Y.Z` tags. A build N commits
// after its tag is "X.Y.Z+N"; with no such tag it is "dev". Only an exact tag is a release the public repo has, so only
// an exact one may go on the site (siteversion.07).

/** The public repo, as the demo's Source link names it (`SOURCE_URL` in packages/web/src/demo/DemoLine.tsx; a test pins both). */
export const REPO_URL = "https://github.com/paull78/flatmate";

export interface DemoVersion {
  /** As shown, without the "v": "0.1.5", "0.1.5+3" or "dev". */
  version: string;
  /** Exactly a published release. */
  exact: boolean;
  /** The release's tag on GitHub, else the main branch. */
  url: string;
}

const DESCRIBED = /^(?:published\/)?v(\d+\.\d+\.\d+)(?:-(\d+)-g[0-9a-f]+)?$/;

/** The version `git describe --tags` printed (null when it found no tag). */
export function versionOf(described: string | null): DemoVersion {
  const m = DESCRIBED.exec((described ?? "").trim());
  const main = { version: "dev", exact: false, url: `${REPO_URL}/tree/main` };
  if (!m?.[1]) return main;
  if (m[2] !== undefined) return { ...main, version: `${m[1]}+${m[2]}` };
  return { version: m[1], exact: true, url: `${REPO_URL}/releases/tag/v${m[1]}` };
}
