#!/usr/bin/env node
/**
 * Generates the tables that differ between Unicode versions for characters that already existed,
 * for every version this library carries:
 *
 *   packages/tson/src/unicode/version-tables.ts   Identifier_Status=Allowed (UTS #39 §3.1), the
 *                                                  confusables map (UTS #39 §4), and the code
 *                                                  points each version newly assigns
 *
 * The source is the Unicode data files themselves, byte for byte as unicode.org serves them, which
 * the reference library `ltr8-unicode-identifier` carries for each version and
 * `scripts/fetch-references.sh` pins. Nothing here asks the host: the host can answer neither
 * UTS #39 file, and a table per version cannot come from the one version a host holds.
 *
 * The newly assigned code points are what tells the versions apart at run time: a host is the
 * newest version all of whose newly assigned code points it assigns.
 *
 * Encoding. A set of code points is its ranges in order, each a varint gap from the end of the
 * one before and a varint width, in base64. The confusables map of the oldest version is its
 * entries in order of source, each a varint gap from the source before, a varint count, and that
 * many code points; a later version is what it removes from the version before, as gaps, and what
 * it sets, as entries. Two versions differ in a few hundred entries of some six thousand.
 *
 * Run with `npm run gen:unicode-versions`. The output is the same on every host.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import prettier from 'prettier';

const MAX_CODE_POINT = 0x10ffff;

/** The versions carried, oldest first. */
const VERSIONS = ['16.0', '17.0', '18.0'];

/** The version before the oldest carried, which says what the oldest newly assigns. */
const BEFORE_OLDEST = '15.1';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = join(REPO_ROOT, 'packages/tson/src/unicode/version-tables.ts');
const DATA_DIR = join(
  REPO_ROOT,
  '.references/ltr8-unicode-identifier-java/src/tables/resources/io/ltr8/unicode/identifier/ucd',
);

/* ------------------------------------------------------------------------------ data files --- */

/**
 * The data lines of a file, comments and blank lines dropped, each split at its semicolons.
 *
 * @param {string} version
 * @param {string} file
 * @returns {string[][]}
 */
function fields(version, file) {
  const path = join(DATA_DIR, `${version}.0`, file);
  if (!existsSync(path)) {
    throw new Error(
      `${path} does not exist. This generator reads the Unicode data files the reference ` +
        'library carries; run ./scripts/fetch-references.sh first.',
    );
  }
  return readFileSync(path, 'utf8')
    .replace(/^\u{FEFF}/u, '')
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter((line) => line !== '')
    .map((line) => line.split(';').map((field) => field.trim()));
}

/** @param {string} text a code point or a range of them, `0041` or `0041..005A` */
function rangeOf(text) {
  const [low, high] = text.split('..').map((hex) => parseInt(hex, 16));
  return [low, high ?? low];
}

/**
 * @param {string} version
 * @param {string} file
 * @param {(value: string) => boolean} holds whether a line's second field puts its range in the set
 * @returns {Uint8Array} one byte a code point, 1 where the set holds it
 */
function setOf(version, file, holds) {
  const set = new Uint8Array(MAX_CODE_POINT + 1);
  for (const [range, value] of fields(version, file)) {
    if (!holds(value)) continue;
    const [low, high] = rangeOf(range);
    set.fill(1, low, high + 1);
  }
  return set;
}

/** @param {string} version */
function allowedOf(version) {
  return setOf(version, 'IdentifierStatus.txt', (status) => {
    if (status !== 'Allowed') throw new Error(`IdentifierStatus.txt lists a status ${status}`);
    return true;
  });
}

/** @param {string} version */
function assignedOf(version) {
  return setOf(version, 'DerivedGeneralCategory.txt', (category) => category !== 'Cn');
}

/**
 * @param {string} version
 * @returns {Map<number, number[]>} each source code point's replacement
 */
function confusablesOf(version) {
  const map = new Map();
  for (const [source, target, type] of fields(version, 'confusables.txt')) {
    if (type !== 'MA') throw new Error(`confusables.txt lists a mapping of type ${type}`);
    map.set(
      parseInt(source, 16),
      target.split(/\s+/).map((hex) => parseInt(hex, 16)),
    );
  }
  return map;
}

/** @param {Uint8Array} set @returns {number[][]} its ranges, in order */
function rangesOf(set) {
  const ranges = [];
  for (let cp = 0; cp <= MAX_CODE_POINT; cp++) {
    if (set[cp] !== 1) continue;
    const low = cp;
    while (cp < MAX_CODE_POINT && set[cp + 1] === 1) cp++;
    ranges.push([low, cp]);
  }
  return ranges;
}

/* -------------------------------------------------------------------------------- encoding --- */

/** @param {number[]} out @param {number} value */
function pushVarint(out, value) {
  let rest = value;
  while (rest >= 0x80) {
    out.push((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  out.push(rest);
}

/** @param {number[]} bytes */
function base64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

/** @param {number[][]} ranges */
function encodeRanges(ranges) {
  const out = [];
  let next = 0;
  for (const [low, high] of ranges) {
    pushVarint(out, low - next);
    pushVarint(out, high - low);
    next = high + 1;
  }
  return base64(out);
}

/** @param {[number, number[]][]} entries in order of source */
function encodeEntries(entries) {
  const out = [];
  let previous = 0;
  for (const [source, replacement] of entries) {
    pushVarint(out, source - previous);
    pushVarint(out, replacement.length);
    for (const codePoint of replacement) pushVarint(out, codePoint);
    previous = source;
  }
  return base64(out);
}

/** @param {number[]} sources in order */
function encodeSources(sources) {
  const out = [];
  let previous = 0;
  for (const source of sources) {
    pushVarint(out, source - previous);
    previous = source;
  }
  return base64(out);
}

/* -------------------------------------------------------------------------------- decoding --- */
// The decoders the output carries, here as JavaScript to check each table against its source
// before it is written. `DECODERS` below is the same code, typed.

/** @param {string} encoded */
function varints(encoded) {
  const bytes = Buffer.from(encoded, 'base64');
  const values = [];
  for (let i = 0; i < bytes.length;) {
    let value = 0;
    let shift = 0;
    for (;;) {
      const byte = bytes[i++];
      value |= (byte & 0x7f) << shift;
      if (byte < 0x80) break;
      shift += 7;
    }
    values.push(value);
  }
  return values;
}

/** @param {string} encoded @returns {number[][]} */
function decodeRanges(encoded) {
  const values = varints(encoded);
  const ranges = [];
  let next = 0;
  for (let i = 0; i < values.length; i += 2) {
    const low = next + values[i];
    const high = low + values[i + 1];
    ranges.push([low, high]);
    next = high + 1;
  }
  return ranges;
}

/** @param {Map<number, number[]>} map @param {string} removed @param {string} set */
function applyDelta(map, removed, set) {
  const next = new Map(map);
  let source = 0;
  for (const gap of varints(removed)) {
    source += gap;
    next.delete(source);
  }
  const values = varints(set);
  source = 0;
  for (let i = 0; i < values.length;) {
    source += values[i++];
    const count = values[i++];
    next.set(source, values.slice(i, i + count));
    i += count;
  }
  return next;
}

/** @param {Map<number, number[]>} a @param {Map<number, number[]>} b */
function sameMap(a, b) {
  if (a.size !== b.size) return false;
  for (const [source, replacement] of a) {
    const other = b.get(source);
    if (other === undefined || other.join() !== replacement.join()) return false;
  }
  return true;
}

/* ---------------------------------------------------------------------------------- output --- */

const DECODERS = `const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * The varints \`encoded\` holds. Base64 is decoded here rather than by \`atob\` or \`Buffer\`,
 * neither of which every host this runs on declares.
 */
function varints(encoded: string): number[] {
  const lookup = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) lookup[BASE64_ALPHABET.charCodeAt(i)] = i;

  const values: number[] = [];
  let value = 0;
  let shift = 0;
  let bits = 0;
  let held = 0;
  for (let i = 0; i < encoded.length; i++) {
    const sextet = lookup[encoded.charCodeAt(i)] ?? -1;
    if (sextet < 0) break; // padding, which ends the text
    bits = (bits << 6) | sextet;
    held += 6;
    if (held < 8) continue;
    held -= 8;
    const byte = (bits >> held) & 0xff;
    bits &= (1 << held) - 1;
    value |= (byte & 0x7f) << shift;
    if (byte < 0x80) {
      values.push(value);
      value = 0;
      shift = 0;
    } else {
      shift += 7;
    }
  }
  return values;
}

/** The ranges \`encoded\` holds, as pairs: the first and last code point of each, in order. */
function ranges(encoded: string): Uint32Array {
  const values = varints(encoded);
  const pairs = new Uint32Array(values.length);
  let next = 0;
  for (let i = 0; i + 1 < values.length; i += 2) {
    const low = next + (values[i] ?? 0);
    const high = low + (values[i + 1] ?? 0);
    pairs[i] = low;
    pairs[i + 1] = high;
    next = high + 1;
  }
  return pairs;
}

/** Sets in \`map\` the entries \`encoded\` holds. */
function setEntries(map: Map<number, string>, encoded: string): void {
  const values = varints(encoded);
  let source = 0;
  for (let i = 0; i < values.length; ) {
    source += values[i++] ?? 0;
    const count = values[i++] ?? 0;
    let replacement = '';
    for (let k = 0; k < count; k++) replacement += String.fromCodePoint(values[i++] ?? 0);
    map.set(source, replacement);
  }
}

/** Removes from \`map\` the sources \`encoded\` holds. */
function removeSources(map: Map<number, string>, encoded: string): void {
  let source = 0;
  for (const gap of varints(encoded)) {
    source += gap;
    map.delete(source);
  }
}
`;

function build() {
  const allowed = {};
  const newlyAssigned = {};
  const removed = {};
  const set = {};
  let base = '';

  let assignedBefore = assignedOf(BEFORE_OLDEST);
  /** @type {Map<number, number[]> | undefined} */
  let confusablesBefore;
  const summary = [];

  for (const version of VERSIONS) {
    const allowedRanges = rangesOf(allowedOf(version));
    allowed[version] = encodeRanges(allowedRanges);
    if (decodeRanges(allowed[version]).join() !== allowedRanges.join()) {
      throw new Error(`Identifier_Status ${version} does not decode to its source`);
    }

    const assigned = assignedOf(version);
    const fresh = new Uint8Array(MAX_CODE_POINT + 1);
    for (let cp = 0; cp <= MAX_CODE_POINT; cp++) {
      if (assignedBefore[cp] === 1 && assigned[cp] !== 1) {
        throw new Error(`U+${cp.toString(16)} is assigned before ${version} and not in it`);
      }
      if (assigned[cp] === 1 && assignedBefore[cp] !== 1) fresh[cp] = 1;
    }
    const freshRanges = rangesOf(fresh);
    if (freshRanges.length === 0) throw new Error(`${version} assigns nothing new`);
    newlyAssigned[version] = encodeRanges(freshRanges);
    assignedBefore = assigned;

    const confusables = confusablesOf(version);
    const sorted = [...confusables].sort((a, b) => a[0] - b[0]);
    if (confusablesBefore === undefined) {
      base = encodeEntries(sorted);
      if (!sameMap(applyDelta(new Map(), '', base), confusables)) {
        throw new Error(`confusables ${version} does not decode to its source`);
      }
    } else {
      const gone = [...confusablesBefore.keys()]
        .filter((source) => !confusables.has(source))
        .sort((a, b) => a - b);
      const changed = sorted.filter(
        ([source, replacement]) => confusablesBefore.get(source)?.join() !== replacement.join(),
      );
      removed[version] = encodeSources(gone);
      set[version] = encodeEntries(changed);
      if (!sameMap(applyDelta(confusablesBefore, removed[version], set[version]), confusables)) {
        throw new Error(`confusables ${version} does not decode to its source`);
      }
    }
    confusablesBefore = confusables;
    summary.push(
      `  ${version}: ${String(allowedRanges.length)} allowed ranges, ` +
        `${String(confusables.size)} confusables, ${String(freshRanges.length)} newly assigned ranges`,
    );
  }

  const [oldest, ...later] = VERSIONS;
  const record = (table, versions) =>
    `{\n${versions.map((v) => `  '${v}': '${table[v]}',`).join('\n')}\n}`;

  const source = `/**
 * The tables that differ between Unicode versions for characters that already existed, for every
 * version carried: \`Identifier_Status=Allowed\` (UTS #39 §3.1) and the confusables map (UTS #39
 * §4), with the code points each version newly assigns, which tell a host's version.
 *
 * GENERATED FILE — do not edit by hand. Regenerate with \`npm run gen:unicode-versions\`, which
 * reads the Unicode data files and gives the same output on every host.
 */

/** The Unicode versions carried, oldest first. */
export const UNICODE_VERSIONS = [${VERSIONS.map((v) => `'${v}'`).join(', ')}] as const;

/** A Unicode version carried. */
export type UnicodeVersion = (typeof UNICODE_VERSIONS)[number];

${DECODERS}
const ALLOWED: Record<UnicodeVersion, string> = ${record(allowed, VERSIONS)};

const NEWLY_ASSIGNED: Record<UnicodeVersion, string> = ${record(newlyAssigned, VERSIONS)};

/** The confusables map of Unicode ${oldest}. */
const CONFUSABLES = '${base}';

/** The sources each later version's map lacks of the version before. */
const CONFUSABLES_REMOVED: Record<Exclude<UnicodeVersion, '${oldest}'>, string> = ${record(removed, later)};

/** The entries each later version's map adds to the version before, or changes in it. */
const CONFUSABLES_SET: Record<Exclude<UnicodeVersion, '${oldest}'>, string> = ${record(set, later)};

/**
 * The code points that are \`Identifier_Status=Allowed\` in \`version\`, as the first and last code
 * point of each range, in order. Decoded on each call: a caller keeps the result.
 */
export function identifierAllowedRanges(version: UnicodeVersion): Uint32Array {
  return ranges(ALLOWED[version]);
}

/**
 * The code points \`version\` assigns that the version before it does not, as the first and last
 * code point of each range, in order. Decoded on each call.
 */
export function newlyAssignedRanges(version: UnicodeVersion): Uint32Array {
  return ranges(NEWLY_ASSIGNED[version]);
}

/**
 * \`version\`'s confusables map: each source code point's replacement. Built on each call, from
 * the oldest version's map and what each version up to \`version\` removes and sets.
 */
export function confusableMappings(version: UnicodeVersion): Map<number, string> {
  const map = new Map<number, string>();
  setEntries(map, CONFUSABLES);
  if (version === '${oldest}') return map;
  for (const later of UNICODE_VERSIONS) {
    if (later === '${oldest}') continue;
    removeSources(map, CONFUSABLES_REMOVED[later]);
    setEntries(map, CONFUSABLES_SET[later]);
    if (later === version) break;
  }
  return map;
}
`;
  return { source, summary };
}

const { source, summary } = build();
const options = await prettier.resolveConfig(OUTPUT_PATH);
writeFileSync(OUTPUT_PATH, await prettier.format(source, { ...options, filepath: OUTPUT_PATH }));
console.log(`wrote ${OUTPUT_PATH}`);
for (const line of summary) console.log(line);
