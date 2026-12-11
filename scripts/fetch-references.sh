#!/usr/bin/env bash
#
# Fetch the public reference repositories the TypeScript port is written against into the
# gitignored .references/ directory.
#
#   ltr8-io-tson-java             pinned to JAVA_PIN so the port target cannot move underneath us
#   ltr8-io-tson-test-suite       pinned to SUITE_PIN, the shared conformance corpus
#   hubs/ltr8-<name>              the hub of each library under packages/tson/src/, for its cases
#
# Each is pinned to a commit, never a branch. Tracking the suite's main meant any vector added
# or reshaped upstream turned this repo's CI red with no change here -- and the corpus migration
# ahead would break every consumer at once. Bumping a pin is a deliberate commit.
#
# Idempotent: re-running fetches only what changed. Pass --force to re-clone from scratch.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REF_DIR="$REPO_ROOT/.references"

JAVA_REPO="https://github.com/litterat/ltr8-io-tson-java"
JAVA_PIN="1ec6d39a2405e11a3ed334d5b924750a2438c9ae"
SUITE_REPO="https://github.com/litterat/ltr8-io-tson-test-suite"
# 1458 subjects over tests/<class>/<layer>/<bucket>/, with RUNNER.md normative for runners. The
# 2026 Revision 40 baseline: one directive (`!!import`) and a root tagged `!schema`, one namespace
# per schema, the merged kernel with nested schema maps, types written in place, parametric
# records, incomplete entries, dependent fields, and the extern.
SUITE_PIN="87f4969c6ecc6f34d41b489c1da5c5c572072a2e"

if [ "${1:-}" = "--force" ]; then
  echo "==> --force: removing $REF_DIR"
  rm -rf "$REF_DIR"
fi

mkdir -p "$REF_DIR"

# fetch_pinned <dir> <url> <committish>
# Shallow-fetches exactly one commit into a checkout at <dir>.
fetch_pinned() {
  local dir="$1" url="$2" ref="$3"
  local path="$REF_DIR/$dir"
  mkdir -p "$(dirname "$path")"

  if [ ! -d "$path/.git" ]; then
    echo "==> cloning $dir"
    rm -rf "$path"
    git init --quiet "$path"
    git -C "$path" remote add origin "$url"
  fi

  local head
  head="$(git -C "$path" rev-parse --verify --quiet HEAD || true)"
  if [ -n "$head" ] && [ "$head" = "$(git -C "$path" rev-parse --verify --quiet "$ref^{commit}" || true)" ]; then
    echo "==> $dir already at $ref"
    return
  fi

  echo "==> fetching $dir @ $ref"
  git -C "$path" fetch --depth 1 --quiet origin "$ref"
  git -C "$path" checkout --quiet --detach FETCH_HEAD
  echo "    $dir -> $(git -C "$path" rev-parse --short HEAD)"
}

fetch_pinned ltr8-io-tson-java       "$JAVA_REPO"  "$JAVA_PIN"
fetch_pinned ltr8-io-tson-test-suite "$SUITE_REPO" "$SUITE_PIN"

# The hubs of the seven libraries under packages/tson/src/, each for its conformance/cases/: the
# stated cases every port of the library answers alike. Pinned as the corpus is, and for its
# reason. `packages/tson/test/hub/` reads them from here, or from where LTR8_HUBS or
# LTR8_HUB_<NAME> says.
HUB_ORG="https://github.com/ltr8-io"
fetch_pinned hubs/ltr8-bytes       "$HUB_ORG/ltr8-bytes"       "907b8172d59f2d36684289433104873bc867c07a"
fetch_pinned hubs/ltr8-uuid        "$HUB_ORG/ltr8-uuid"        "2371b2c8e965c0192786e91511284bd457a123c8"
fetch_pinned hubs/ltr8-number      "$HUB_ORG/ltr8-number"      "47e9e9f425cb7a282b75c55539f9e3bae6f55337"
fetch_pinned hubs/ltr8-datetime    "$HUB_ORG/ltr8-datetime"    "1502ba02030ad11a9142e29fce5dc496829018a9"
fetch_pinned hubs/ltr8-http        "$HUB_ORG/ltr8-http"        "ad4e9ef9c00e1f2873474314320b4904df98c7b1"
fetch_pinned hubs/ltr8-jsonpointer "$HUB_ORG/ltr8-jsonpointer" "9668be4ae012b3dcc5c76fd27276e4b095f27e56"
fetch_pinned hubs/ltr8-internet    "$HUB_ORG/ltr8-internet"    "f6a5bd1aa1ac14202ebcda887ba85a66551f8ba0"

echo
echo "References ready in .references/"
