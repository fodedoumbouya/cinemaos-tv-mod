#!/usr/bin/env bash
# Usage: scripts/release.sh 1.5.0 "message"
# Sets the version in package.json and dist/userScript.js, commits, tags, pushes, purges jsDelivr.
set -euo pipefail
V="$1"; MSG="${2:-release $1}"
cd "$(dirname "$0")/.."
sed -i '' -E "s/\"version\": \"[0-9.]+\"/\"version\": \"$V\"/" package.json
sed -i '' -E "s/^var COS_VERSION = '[0-9.]+';/var COS_VERSION = '$V';/" dist/userScript.js
node --check dist/userScript.js
git add -A && git commit -qm "v$V: $MSG" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git tag "v$V" && git push -q origin HEAD --tags
for p in package.json dist/userScript.js; do curl -s "https://purge.jsdelivr.net/gh/fodedoumbouya/cinemaos-tv-mod/$p" >/dev/null; done
echo "released v$V"
