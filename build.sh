#!/usr/bin/env bash
# Packages the extension for the Chrome Web Store (and Microsoft Edge Add-ons).
# Usage: ./build.sh   ->  dist/legacy-advanced-find-<version>.zip
set -euo pipefail
cd "$(dirname "$0")"

FILES=(manifest.json launch.js index.html style.css connect.js fetchxml.js ui.js xlsx.js app.js
       icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png
       fonts/selawik-300.woff2 fonts/selawik-400.woff2 fonts/selawik-600.woff2 fonts/selawik-700.woff2 fonts/OFL.txt)

version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' manifest.json | head -1)
page=$(sed -n 's/.*id="build">\([^<]*\)<.*/\1/p' index.html | head -1)
[ -n "$version" ] || { echo "No version in manifest.json" >&2; exit 1; }
[ "$version" = "$page" ] || { echo "manifest.json version $version differs from index.html $page" >&2; exit 1; }
for f in "${FILES[@]}"; do [ -f "$f" ] || { echo "Missing $f" >&2; exit 1; }; done
if command -v node >/dev/null; then for f in *.js; do node --check "$f"; done; fi

mkdir -p dist
out="dist/legacy-advanced-find-$version.zip"
rm -f "$out"
zip -q -X "$out" "${FILES[@]}"
echo "Built $out ($(du -h "$out" | cut -f1))"
