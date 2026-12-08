#!/usr/bin/env bash
# Bumps the product version in backend/ and frontend/package.json together.
#
#   scripts/bump-version.sh patch   # 1.1.0 -> 1.1.1  bug fix, no API change
#   scripts/bump-version.sh minor   # 1.1.0 -> 1.2.0  new backward-compatible feature
#   scripts/bump-version.sh major   # 1.1.0 -> 2.0.0  breaking API or data change
#
# Then move the CHANGELOG "Unreleased" notes under "## [x.y.z] - date",
# merge through a pull request, and tag the merge commit on main:
#   git tag -a vX.Y.Z -m "RecipeRack vX.Y.Z" && git push origin vX.Y.Z
set -euo pipefail
case "${1:-}" in
  major|minor|patch) ;;
  *) echo "usage: $0 major|minor|patch" >&2; exit 2 ;;
esac
root="$(cd "$(dirname "$0")/.." && pwd)"
new="$(cd "$root/backend" && npm version "$1" --no-git-tag-version)"
new="${new#v}"
(cd "$root/frontend" && npm version "$new" --no-git-tag-version --allow-same-version >/dev/null)
echo "Version is now $new in backend/ and frontend/ (package.json and package-lock.json)."
