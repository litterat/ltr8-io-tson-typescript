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
# 1497 subjects over tests/<class>/<layer>/<bucket>/, with RUNNER.md normative for runners. The
# 2026 Revision 40 baseline: one directive (`!!import`) and a root tagged `!schema`, one namespace
# per schema, the merged kernel with nested schema maps, types written in place, parametric
# records, incomplete entries, dependent fields, and the extern.
SUITE_PIN="ac243231000173e09a97b8c54b8e653ab4bc6ae3"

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

# The hubs of the eight libraries under packages/tson/src/, each for its conformance/cases/: the
# stated cases every port of the library answers alike. Pinned as the corpus is, and for its
# reason. `packages/tson/test/hub/` reads them from here, or from where LTR8_HUBS or
# LTR8_HUB_<NAME> says.
HUB_ORG="https://github.com/ltr8-io"
fetch_pinned hubs/ltr8-bytes       "$HUB_ORG/ltr8-bytes"       "c5fd000959cd86a75bdd152e820b6e2939214541"
fetch_pinned hubs/ltr8-uuid        "$HUB_ORG/ltr8-uuid"        "6b7f809cdc0f5ddad5d67ced1df5907f950b9184"
fetch_pinned hubs/ltr8-number      "$HUB_ORG/ltr8-number"      "a5debbe5ff0c60003ccd1454b21b13564ae4abe9"
fetch_pinned hubs/ltr8-datetime    "$HUB_ORG/ltr8-datetime"    "a0ccfe5180788112f969dd1efad68f47e07f1be5"
fetch_pinned hubs/ltr8-http        "$HUB_ORG/ltr8-http"        "3f2d80f2bc717524859a7a7ce462284cfd945083"
fetch_pinned hubs/ltr8-jsonpointer "$HUB_ORG/ltr8-jsonpointer" "8b405e296c18b54246307014db9fd344c4cecba0"
fetch_pinned hubs/ltr8-internet    "$HUB_ORG/ltr8-internet"    "8b520a537fcc159323e56a5eda123663646627c4"
fetch_pinned hubs/ltr8-unicode-units "$HUB_ORG/ltr8-unicode-units" "6ca3ab2134523a0292abbdaa280d4042a9c070e3"

echo
echo "References ready in .references/"
