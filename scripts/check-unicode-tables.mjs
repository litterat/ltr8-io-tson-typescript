#!/usr/bin/env node
/**
 * Checks the checked-in Unicode tables against what they are generated from.
 *
 * The network tables (`internet/idna-tables.ts`, `internet/bidi-tables.ts`) are of one Unicode version,
 * which they record. `idna-tables.ts` is derived from the host's own character data, so a host
 * can verify it only when it carries that version:
 *
 * - Host Unicode == the version recorded → regenerate and require a no-op diff. This catches a
 *   hand-edited table and a table left stale after the generator changed.
 * - Host Unicode != that version → report both and pass. The committed table is authoritative;
 *   the host merely cannot verify it. GitHub's Node 24 runners carry Unicode 17.0 while other
 *   Node 24 builds carry 16.0, so `node-version: 24` pins the runtime but not the character data.
 *
 * Either way the two tables must agree with each other about which version they describe.
 *
 * The tables of the identifier rules are `@ltr8/unicode-identifier`'s, and are checked there.
 *
 * Exits non-zero only on a real problem.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const GENERATED = ['packages/tson/src/internet/idna-tables.ts'];

/**
 * A table the host cannot regenerate: `Bidi_Class` has no ECMAScript property escape, so
 * `scripts/gen-bidi-tables.mjs` reads the UCD data package instead. It is held to the same
 * recorded version as the other, and not regenerated here.
 */
const RECORDED_ONLY = ['packages/tson/src/internet/bidi-tables.ts'];

/** The generator that writes each host-derivable file. */
const GENERATORS = ['scripts/gen-idna-tables.mjs'];

/** @param {string} relative */
function recordedVersion(relative) {
  const source = readFileSync(join(REPO_ROOT, relative), 'utf8');
  const match = /export const (?:[A-Z0-9_]+_)?UNICODE_VERSION = '([^']+)'/.exec(source);
  if (match === null) {
    throw new Error(`${relative}: no UNICODE_VERSION found — is the file generated?`);
  }
  return match[1];
}

const versions = [...GENERATED, ...RECORDED_ONLY].map((f) => ({
  file: f,
  version: recordedVersion(f),
}));
const distinct = [...new Set(versions.map((v) => v.version))];

if (distinct.length !== 1) {
  console.error('The network tables disagree about their Unicode version:');
  for (const v of versions) console.error(`  ${v.file}  ${v.version}`);
  console.error('\nRegenerate them together with `npm run gen:idna` and `npm run gen:bidi`.');
  process.exit(1);
}

const tableVersion = distinct[0];
const hostVersion = process.versions.unicode;

console.log(`network tables:  Unicode ${tableVersion}`);
console.log(
  `host:            Unicode ${hostVersion} (Node ${process.versions.node}, ICU ${process.versions.icu})`,
);

if (hostVersion !== tableVersion) {
  console.log(
    `\nHost and network tables differ, so this host cannot verify them. That is not a failure:
the committed tables are authoritative and are what every runtime uses.

To move them to Unicode ${hostVersion}, regenerate on a host carrying it and commit the result as
a deliberate change — the tables decide which host names are well-formed, so that is a
behavioural change and belongs in its own commit.`,
  );
  process.exit(0);
}

console.log('\nHost matches; regenerating to confirm the tables are current.');

// Compare the generator's output against the files as they are on disk, not against git HEAD.
// A tree with unrelated uncommitted work is normal during a wave, and comparing to HEAD would
// report it as a stale table — which trains everyone to ignore this check.
const before = new Map(GENERATED.map((f) => [f, readFileSync(join(REPO_ROOT, f), 'utf8')]));

for (const generator of GENERATORS) {
  execFileSync('node', [join(REPO_ROOT, generator)], { cwd: REPO_ROOT, stdio: 'inherit' });
}

const stale = GENERATED.filter((f) => readFileSync(join(REPO_ROOT, f), 'utf8') !== before.get(f));

if (stale.length > 0) {
  console.error(`\nThese tables are not what the generator produces on this host:`);
  for (const f of stale) console.error(`  ${f}`);
  console.error('\nThe regenerated files are now on disk. Review the diff and commit them.');
  process.exit(1);
}

console.log('\nTables are current.');
