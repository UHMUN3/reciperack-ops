#!/usr/bin/env bash
# Starts a release bundle the way production would and checks that it works:
#   scripts/smoke-test.sh release/reciperack-v1.1.0 4000
# Installs production dependencies, seeds a throwaway database, starts the
# server with the built frontend and checks the UI, the API and the security
# headers. Exits non-zero (and prints the server log) on any failure.
set -euo pipefail
bundle="$(cd "${1:?usage: $0 <bundle dir> [port]}" && pwd)"
port="${2:-4000}"
base="http://127.0.0.1:$port"
work="$(mktemp -d)"
log="$work/server.log"

(cd "$bundle/backend" && npm ci --omit=dev --no-audit --no-fund)
(cd "$bundle/backend" && DB_PATH="$work/smoke.db" node seed.ts)
(cd "$bundle/backend" && PORT="$port" DB_PATH="$work/smoke.db" STATIC_DIR=../frontend/dist node server.ts >"$log" 2>&1) &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT

fail() { echo "SMOKE TEST FAILED: $1"; echo "--- server log"; cat "$log"; exit 1; }
for _ in $(seq 1 30); do curl -fs "$base/api/recipes" >/dev/null 2>&1 && break; sleep 0.5; done

curl -fs "$base/" | grep -q '<div id="root">' || fail "the UI did not load at /"
curl -fs "$base/recipes" | grep -q '<div id="root">' || fail "client-side routes do not fall back to index.html"
count="$(curl -fs "$base/api/recipes" | node -e 'process.stdin.on("data",d=>b+=d);let b="";process.stdin.on("end",()=>console.log(JSON.parse(b).length))')"
[ "$count" -ge 1 ] || fail "GET /api/recipes returned no recipes"
headers="$(curl -fsI "$base/api/recipes")"
grep -qi '^content-security-policy:' <<<"$headers" || fail "security headers missing"
grep -qi '^x-request-id:' <<<"$headers" || fail "request id header missing"
grep -qi '^x-powered-by:' <<<"$headers" && fail "X-Powered-By header is exposed"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$base/api/recipes/999999")" = 404 ] || fail "missing recipe is not a 404"
grep -q '"event":"app:start"' "$log" || fail "no structured start-up log entry"
expected="$(node -p "require('$bundle/backend/package.json').version")"
health="$(curl -fs "$base/api/health")" || fail "GET /api/health failed"
grep -q "\"version\":\"$expected\"" <<<"$health" || fail "health reports $health, expected version $expected"
grep -q '"database":"ok"' <<<"$health" || fail "health reports the database is not ok"

echo "Smoke test passed: v$expected healthy, UI, $count recipes, security headers, 404 handling and JSON logs on $base"
