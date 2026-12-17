#!/usr/bin/env bash
# Drives the *published* CLI the way a consumer gets it: packed into tarballs, installed into a
# throwaway project, and invoked through `node_modules/.bin/tson` -- which npm creates as a symlink.
#
# That last detail is the reason this script exists. Every unit test calls `main(argv)` in-process,
# and running `dist/cli.js` by its own path is the one invocation where `process.argv[1]` equals the
# resolved `import.meta.url`. Through the symlink it does not, and the CLI was a silent no-op that
# exited 0 for every command -- including `validate`, where a script reading `$?` would conclude the
# input was valid. Nothing in the repository could see it, because nothing ran the installed binary.
#
# Run after `npm run build`. Exits non-zero on the first failed expectation.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() { echo "smoke-cli: FAIL -- $*" >&2; exit 1; }

echo "==> packing"
npm pack --loglevel=warn --workspace @ltr8/tson --workspace @ltr8/tson-cli --pack-destination "$WORK" >/dev/null

echo "==> installing into a throwaway project"
mkdir -p "$WORK/project"
cd "$WORK/project"
echo '{ "name": "smoke", "private": true, "version": "1.0.0", "type": "module" }' > package.json
npm install --no-audit --no-fund --loglevel=error "$WORK"/ltr8-tson-*.tgz "$WORK"/ltr8-tson-cli-*.tgz >/dev/null

TSON="./node_modules/.bin/tson"
[ -L "$TSON" ] || [ -f "$TSON" ] || fail "no bin at $TSON"

# The property the whole script is for: the binary must actually run through its symlink.
echo "==> --help produces output"
out="$("$TSON" --help)" || fail "--help exited non-zero"
[ -n "$out" ] || fail "--help printed nothing: the entry guard did not fire through the bin symlink"
case "$out" in *"Usage:"*) ;; *) fail "--help did not print usage" ;; esac

echo "==> init-example writes real files"
"$TSON" init-example ./demo >/dev/null || fail "init-example exited non-zero"
[ -f ./demo/person.tn ] || fail "init-example wrote no schema"
[ -f ./demo/person-data.tn ] || fail "init-example wrote no data document"

echo "==> validate: exit codes are the contract"
"$TSON" validate ./demo/person-data.tn --schema ./demo/person.tn --root person >/dev/null \
  || fail "a valid document did not exit 0"

printf '{ name: "Ada"  age: 999999  active: true }\n' > ./bad.tn
set +e
"$TSON" validate ./bad.tn --schema ./demo/person.tn --root person >/dev/null 2>&1
invalid=$?
"$TSON" validate --no-such-flag ./demo/person-data.tn >/dev/null 2>&1
usage=$?
"$TSON" no-such-command >/dev/null 2>&1
unknown=$?
set -e
[ "$invalid" -eq 1 ] || fail "invalid data exited $invalid, expected 1"
[ "$usage" -eq 2 ]   || fail "an unrecognized option exited $usage, expected 2"
[ "$unknown" -eq 2 ] || fail "an unknown command exited $unknown, expected 2"

echo "==> validate: a .json input under --schema/--root ([TSON-JSON])"
printf '{ "name": "Ada", "age": 36, "active": true }' > ./person-data.json
"$TSON" validate ./person-data.json --schema ./demo/person.tn --root person >/dev/null \
  || fail "a conforming .json document did not exit 0"

printf '{ "age": 36, "active": true }' > ./bad.json
set +e
"$TSON" validate ./bad.json --schema ./demo/person.tn --root person >/dev/null 2>&1
json_invalid=$?
"$TSON" validate ./person-data.json >/dev/null 2>&1
json_unbound=$?
set -e
[ "$json_invalid" -eq 1 ] || fail ".json missing a required field exited $json_invalid, expected 1"
[ "$json_unbound" -eq 2 ] || fail "a .json input with no --schema/--root exited $json_unbound, expected 2"

echo "==> validate: standard input is TSON by default, --input forces the encoding"
stdin_default="$(printf '{ name: "Ada"  age: 36  active: true }\n' | "$TSON" validate --schema ./demo/person.tn --root person -)" \
  || fail "TSON piped to stdin with a binding given did not exit 0"
case "$stdin_default" in *"valid"*) ;; *) fail "stdin default did not read as TSON: $stdin_default" ;; esac

stdin_json="$(printf '{ "name": "Ada", "age": 36, "active": true }' | "$TSON" validate --schema ./demo/person.tn --root person --input json -)" \
  || fail "--input json piped to stdin with a binding given did not exit 0"
case "$stdin_json" in *"valid"*) ;; *) fail "--input json did not read stdin as JSON: $stdin_json" ;; esac

echo "==> hash and compile produce output"
[ -n "$("$TSON" hash ./demo/person.tn)" ] || fail "hash printed nothing"
[ -n "$("$TSON" compile ./demo/person.tn)" ] || fail "compile printed nothing"

echo "==> strip: exit codes and the reading form"
printf '!!id:"https://example.test/t-1.tn"\n!!import:"https://tson.io/2026/40/m/core.tn?sha256=00"\n!schema {\n  @doc:"A thing."\n  thing => int32\n}\n' > ./thing.tn
stripped="$("$TSON" strip ./thing.tn)" || fail "strip of a well-formed schema did not exit 0"
[ "$stripped" = "$(printf '!!import:"40/core"\n!schema {\nthing => int32\n}')" ] || fail "strip printed an unexpected reading form: $stripped"
printf '!!import:"https://tson.io/2026/40/m/core.tn"\n!schema { thing => }\n' > ./broken.tn
set +e
"$TSON" strip ./broken.tn >/dev/null 2>&1
strip_malformed=$?
"$TSON" strip ./missing.tn >/dev/null 2>&1
strip_unreadable=$?
"$TSON" strip --no-such-flag ./thing.tn >/dev/null 2>&1
strip_usage=$?
set -e
[ "$strip_malformed" -eq 1 ] || fail "strip of a malformed schema exited $strip_malformed, expected 1"
[ "$strip_unreadable" -eq 2 ] || fail "strip of a missing file exited $strip_unreadable, expected 2"
[ "$strip_usage" -eq 2 ] || fail "strip with an unrecognized option exited $strip_usage, expected 2"

echo "==> the library resolves for a consumer, ESM and CJS"
cat > check.mjs <<'JS'
import { readTree } from '@ltr8/tson';
import { sha256Hex } from '@ltr8/tson/identity';
import { standardLibrary } from '@ltr8/tson/stdlib';
import { parseJson } from '@ltr8/tson/json';
if (readTree(new TextEncoder().encode('{ a: 1 }')).kind !== 'record') throw new Error('esm readTree');
if ((await sha256Hex(new TextEncoder().encode('!!id:"x"\nb'))).length !== 64) throw new Error('esm hash');
if (typeof standardLibrary !== 'function') throw new Error('esm stdlib');
if (parseJson('[1]').kind !== 'array') throw new Error('esm parseJson');
JS
cat > check.cjs <<'JS'
const { readTree } = require('@ltr8/tson');
const { parseJson } = require('@ltr8/tson/json');
if (readTree(new TextEncoder().encode('{ a: 1 }')).kind !== 'record') throw new Error('cjs readTree');
if (parseJson('[1]').kind !== 'array') throw new Error('cjs parseJson');
JS
node check.mjs || fail "ESM import of the published package failed"
node check.cjs || fail "CJS require of the published package failed"

echo "==> the runtime dependencies are @ltr8 libraries, and nothing else"
# Nine libraries, each depending on @ltr8/unicode-units, and @ltr8/internet on
# @ltr8/unicode-identifier. A library may hold its own copy of unicode-units where the top-level
# one is a prerelease its range does not take, so names are counted, not copies.
names="$(node -e "
const l = require('./package-lock.json');
const keys = Object.keys(l.packages).filter((k) => k.startsWith('node_modules/'));
const names = new Set(keys.map((k) => k.slice(k.lastIndexOf('node_modules/') + 13)));
console.log([...names].sort().join(' '));
")"
for name in $names; do
  case "$name" in @ltr8/*) ;; *) fail "installing pulled in $name, which is no @ltr8 library" ;; esac
done
count="$(echo "$names" | wc -w | tr -d ' ')"
[ "$count" -eq 11 ] || fail "installing pulled in $count packages, expected exactly 11: $names"

echo "smoke-cli: OK"
