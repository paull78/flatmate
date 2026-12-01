#!/usr/bin/env bash
# The demo build (spec: collaboration, local mode): the web app under /try/ in local mode with the demo flag, and the
# sample houses beside it as samples/<slug>.json, My Home included, and version.json. Usage: [FM_SITE=<site folder>] scripts/demo-build.sh [outDir], default packages/web/dist-demo.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/packages/web/dist-demo}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"

# The version (siteversion.02): "0.1.5", "0.1.5+3" or "dev", whether it is exactly a published release, and its link.
read -r version exact version_url < <(cd "$root/scripts" && pnpm --silent exec tsx demo-version.ts) || true
[ -n "${version_url:-}" ] || { echo "demo: couldn't work out the version (scripts/demo-version.ts)" >&2; exit 1; }
# The site gets only a release the public repo has, so its Source link leads to the code it runs (siteversion.07).
if [ -n "${FM_SITE:-}" ] && [ "$exact" != exact ]; then
  echo "The demo for the site must be a published version; this is $version. Publish first (publish/publish.sh), or build from the tag (git worktree add <dir> published/v${version%%+*})." >&2
  exit 1
fi

# Vite empties the folder first, so the samples go in after it. No server address: the demo runs in local mode.
env -u VITE_SERVER_URL VITE_DEMO=1 VITE_FM_VERSION="$version" VITE_FM_VERSION_URL="$version_url" \
  pnpm --silent --filter @fm/web exec vite build --base /try/ --outDir "$out" --emptyOutDir --logLevel warn
pnpm --silent --filter @fm/server exec tsx scripts/run-demo-samples.ts "$out/samples"
# My Home, the frozen copy `pnpm demo:my-home` writes; the public repo doesn't have demo/, so it builds without it.
if [ -f "$root/demo/my-home.json" ]; then
  cp "$root/demo/my-home.json" "$out/samples/my-home.json"
else
  echo "demo/my-home.json missing: My Home left out"
fi
# What the site's build reads (spec collaboration, the demo): the version as shown, without its "v", and the build's date.
printf '{ "version": "%s", "built": "%s" }\n' "$version" "$(date +%F)" > "$out/version.json"
echo "demo: $out ($version)"

# FM_SITE: the site repo's folder. The demo replaces its try/, which the site serves as is (no build step on Vercel).
if [ -n "${FM_SITE:-}" ]; then
  if [ ! -f "$FM_SITE/build.mjs" ]; then
    echo "FM_SITE=$FM_SITE has no build.mjs: not the site's folder, nothing copied" >&2
    exit 1
  fi
  mkdir -p "$FM_SITE/try"
  rsync -a --delete "$out/" "$FM_SITE/try/"
  echo "site: $FM_SITE/try"
fi
