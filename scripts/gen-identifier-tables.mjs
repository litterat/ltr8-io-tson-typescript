#!/usr/bin/env node
/**
 * Generates the Unicode tables the identifier rules carry, which are the ones no host answers:
 *
 *   packages/tson/src/unicode/version-tables.ts   for every version carried, the two tables that
 *                                                  differ between versions for characters that
 *                                                  already existed, Identifier_Status=Allowed
 *                                                  (UTS #39 §3.1) and the confusables map (UTS
 *                                                  #39 §4), and the code points each version
 *                                                  newly assigns
 *   packages/tson/src/unicode/joining-tables.ts   at the newest version carried, the properties
 *                                                  of UTS #39 §3.1.1.1's contexts for the joining
 *                                                  controls: Joining_Type,
 *                                                  Canonical_Combining_Class and
 *                                                  Indic_Syllabic_Category
 *
 * The source is the Unicode data files themselves, byte for byte as unicode.org serves them, which
 * the reference library `ltr8-unicode-identifier` carries for each version and
 * `scripts/fetch-references.sh` pins. Nothing here asks the host: the host can answer none of
 * these, and a table per version cannot come from the one version a host holds.
 *
 * The newly assigned code points are what tells the versions apart at run time: a host is the
 * newest version all of whose newly assigned code points it assigns.
 *
 * The joining properties are one table and not one per version: a later version states them for
 * the characters it adds and leaves the ones it had, so the newest table answers every host.
 *
 * Encoding (`unicode/encoded.ts` reads it). A set of code points is its ranges in order, each a
 * varint gap from the end of the one before and a varint width, in base64. The confusables map of
 * the oldest version is its entries in order of source, each a varint gap from the source before,
 * a varint count, and that many code points; a later version is what it removes from the version
 * before, as gaps, and what it sets, as entries. Two versions differ in a few hundred entries of
 * some six thousand.
 *
 * Run with `npm run gen:identifier`. The output is the same on every host.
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
const JOINING_PATH = join(REPO_ROOT, 'packages/tson/src/unicode/joining-tables.ts');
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
// What `unicode/encoded.ts` does, here as JavaScript to check each table against its source
// before it is written.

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
 * GENERATED FILE — do not edit by hand. Regenerate with \`npm run gen:identifier\`, which reads
 * the Unicode data files and gives the same output on every host.
 */

import { ranges, removeSources, setEntries } from './encoded.js';

/** The Unicode versions carried, oldest first. */
export const UNICODE_VERSIONS = [${VERSIONS.map((v) => `'${v}'`).join(', ')}] as const;

/** A Unicode version carried. */
export type UnicodeVersion = (typeof UNICODE_VERSIONS)[number];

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

/**
 * The set a data file's lines put a value in.
 *
 * @param {string[][]} lines
 * @param {number} field which field holds the value
 * @param {(value: string) => boolean} holds
 * @returns {Uint8Array}
 */
function where(lines, field, holds) {
  const set = new Uint8Array(MAX_CODE_POINT + 1);
  for (const line of lines) {
    if (!holds(line[field])) continue;
    const [low, high] = rangeOf(line[0]);
    set.fill(1, low, high + 1);
  }
  return set;
}

/** @param {Uint8Array} a @param {Uint8Array} b @param {(a: number, b: number) => boolean} keep */
function combine(a, b, keep) {
  const set = new Uint8Array(MAX_CODE_POINT + 1);
  for (let cp = 0; cp <= MAX_CODE_POINT; cp++) if (keep(a[cp], b[cp])) set[cp] = 1;
  return set;
}

function buildJoining() {
  const newest = VERSIONS[VERSIONS.length - 1];
  const shaping = fields(newest, 'ArabicShaping.txt');
  const category = fields(newest, 'DerivedGeneralCategory.txt');
  const combining = fields(newest, 'DerivedCombiningClass.txt');
  const syllabic = fields(newest, 'IndicSyllabicCategory.txt');

  const joiningType = (type) => where(shaping, 2, (value) => value === type);
  const dual = joiningType('D');
  const transparent = joiningType('T');
  const otherwise = where(shaping, 2, (value) => value !== 'T');
  // ArabicShaping.txt's default for a code point it does not list: Mn, Me and Cf are Transparent.
  const byDefault = where(
    category,
    1,
    (value) => value === 'Mn' || value === 'Me' || value === 'Cf',
  );
  const or = (a, b) => a === 1 || b === 1;

  const tables = [
    [
      'LEFT_JOINING',
      'isLeftJoining',
      '`Joining_Type` Dual_Joining or Left_Joining (`$LJ`).',
      combine(dual, joiningType('L'), or),
    ],
    [
      'RIGHT_JOINING',
      'isRightJoining',
      '`Joining_Type` Dual_Joining or Right_Joining (`$RJ`).',
      combine(dual, joiningType('R'), or),
    ],
    ['JOIN_CAUSING', 'isJoinCausing', '`Joining_Type` Join_Causing.', joiningType('C')],
    [
      'TRANSPARENT_ADDED',
      'isExplicitlyTransparent',
      'Explicitly `Joining_Type=Transparent` where the `General_Category` default would not say so.',
      combine(transparent, byDefault, (t, d) => t === 1 && d !== 1),
    ],
    [
      'TRANSPARENT_REMOVED',
      'isExplicitlyNotTransparent',
      'Explicitly not `Joining_Type=Transparent` where the `General_Category` default would say so.',
      combine(otherwise, byDefault, (o, d) => o === 1 && d === 1),
    ],
    [
      'VIRAMA',
      'isVirama',
      '`Canonical_Combining_Class=9`, Virama (`$V`).',
      where(combining, 1, (value) => value === '9'),
    ],
    [
      'NONZERO_COMBINING',
      'isNonzeroCombiningClass',
      '`Canonical_Combining_Class` other than 0.',
      where(combining, 1, (value) => value !== '0'),
    ],
    [
      'VOWEL_DEPENDENT',
      'isVowelDependent',
      '`Indic_Syllabic_Category=Vowel_Dependent` (`$D`).',
      where(syllabic, 1, (value) => value === 'Vowel_Dependent'),
    ],
  ];

  const summary = [];
  const body = tables.map(([constant, name, doc, set]) => {
    const tableRanges = rangesOf(set);
    const encoded = encodeRanges(tableRanges);
    if (decodeRanges(encoded).join() !== tableRanges.join()) {
      throw new Error(`${constant} does not decode to its source`);
    }
    summary.push(`  ${constant}: ${String(tableRanges.length)} ranges`);
    return `let ${constant}: Uint32Array | undefined;

/** ${doc} */
export function ${name}(codePoint: number): boolean {
  return inRanges((${constant} ??= ranges('${encoded}')), codePoint);
}
`;
  });

  const source = `/**
 * The properties of UTS #39 §3.1.1.1's limited contexts for the joining controls, of Unicode
 * ${newest}, the newest version carried: \`Joining_Type\`, \`Canonical_Combining_Class\` and
 * \`Indic_Syllabic_Category=Vowel_Dependent\`, none of which a host answers.
 *
 * One table serves every host: a later Unicode version states these for the characters it adds
 * and leaves the ones it had, so a host of an earlier version is answered rightly for every
 * character it assigns.
 *
 * \`Joining_Type=Transparent\` is \`ArabicShaping.txt\`'s default for an unlisted \`Mn\`, \`Me\` or
 * \`Cf\`, so it is carried as the ranges where an explicit value disagrees with that default.
 *
 * GENERATED FILE — do not edit by hand. Regenerate with \`npm run gen:identifier\`, which reads
 * the Unicode data files and gives the same output on every host.
 */

import { inRanges, ranges } from './encoded.js';

/** The Unicode version these tables are of. */
export const JOINING_TABLES_UNICODE_VERSION = '${newest}';

${body.join('\n')}`;
  return { source, summary };
}

/** @param {string} path @param {string} text */
async function write(path, text) {
  const options = await prettier.resolveConfig(path);
  writeFileSync(path, await prettier.format(text, { ...options, filepath: path }));
  console.log(`wrote ${path}`);
}

const { source, summary } = build();
await write(OUTPUT_PATH, source);
for (const line of summary) console.log(line);

const joining = buildJoining();
await write(JOINING_PATH, joining.source);
for (const line of joining.summary) console.log(line);
