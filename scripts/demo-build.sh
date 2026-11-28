#!/usr/bin/env bash
# The demo build (spec: collaboration, local mode): the web app under /try/ in local mode with the demo flag, and the
# sample houses beside it as samples/<slug>.json, My Home included. Usage: [FM_SITE=<site folder>] scripts/demo-build.sh [outDir], default packages/web/dist-demo.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/packages/web/dist-demo}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"

# Vite empties the folder first, so the samples go in after it. No server address: the demo runs in local mode.
env -u VITE_SERVER_URL VITE_DEMO=1 pnpm --silent --filter @fm/web exec vite build --base /try/ --outDir "$out" --emptyOutDir --logLevel warn
pnpm --silent --filter @fm/server exec tsx scripts/run-demo-samples.ts "$out/samples"
# My Home, the frozen copy `pnpm demo:my-home` writes; the public repo doesn't have demo/, so it builds without it.
if [ -f "$root/demo/my-home.json" ]; then
  cp "$root/demo/my-home.json" "$out/samples/my-home.json"
else
  echo "demo/my-home.json missing: My Home left out"
fi
echo "demo: $out"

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
