#!/usr/bin/env bash
# Builds the dev copy of the site for GitHub Pages into dist/.
# The live site is built separately by .github/workflows/deploy.yml.
set -euo pipefail

BASE_PATH="${1:-/neowheels-wheel-match/}"

npx vite build --base="$BASE_PATH"

# Keep the dev copy out of search results and easy to tell apart from live.
sed -i \
  -e 's|<meta name="robots" content="[^"]*" />|<meta name="robots" content="noindex, nofollow" />|' \
  -e 's|<title>|<title>[DEV] |' \
  dist/index.html
grep -q 'content="noindex, nofollow"' dist/index.html
grep -q '<title>\[DEV\] ' dist/index.html

# GitHub Pages serves 404.html for unknown paths, so /cars/:id links still load the app.
cp dist/index.html dist/404.html
touch dist/.nojekyll
