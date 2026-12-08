#!/usr/bin/env bash
# Builds the deployable bundle for one version into release/:
#   scripts/package-release.sh 1.1.0
# The bundle holds the backend source, the built frontend, the lock file and
# the docs. Dependencies are installed on the target (npm ci --omit=dev)
# because better-sqlite3 is a native module built for each platform.
set -euo pipefail
version="${1:?usage: $0 <version>}"
root="$(cd "$(dirname "$0")/.." && pwd)"
name="reciperack-v$version"
out="$root/release"

rm -rf "$out/$name" "$out/$name.tar.gz" "$out/$name.tar.gz.sha256"
mkdir -p "$out/$name/backend/scripts" "$out/$name/frontend"

(cd "$root/frontend" && npm ci --no-audit --no-fund && npm run build)

cp "$root"/backend/{db,logger,middleware,seed,server,service}.ts \
   "$root"/backend/package.json "$root"/backend/package-lock.json "$out/$name/backend/"
cp "$root"/backend/scripts/*.ts "$out/$name/backend/scripts/"
cp -R "$root/frontend/dist" "$out/$name/frontend/dist"
cp "$root/README.md" "$root/CHANGELOG.md" "$out/$name/"

tar -czf "$out/$name.tar.gz" -C "$out" "$name"
(cd "$out" && shasum -a 256 "$name.tar.gz" > "$name.tar.gz.sha256")
echo "Built $out/$name.tar.gz"
cat "$out/$name.tar.gz.sha256"
