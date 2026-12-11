/**
 * The reader of a hub's stated cases: `conformance/cases/` of `ltr8-bytes`, `ltr8-datetime`,
 * `ltr8-http`, `ltr8-internet`, `ltr8-jsonpointer`, `ltr8-number` and `ltr8-uuid`.
 *
 * The contract is the section each hub's `conformance/cases/README.md` holds between its
 * `common` markers. This file is that section and nothing of any one library: it finds a hub,
 * reads every file of its suite, holds each file and each case to the contract (a breach is a
 * fault of the suite, never a failed case), and hands each well-formed case to the judge a
 * library's test gives it. {@link describeHubSuite} is what a library's test calls.
 *
 * A suite is read only where its README states a version of the case format this reader reads
 * ({@link VERSIONS}). A case is skipped only where it asks what the port declares it cannot be
 * asked, a capability it lacks ({@link capabilitiesOf}). A JavaScript string holds a lone
 * surrogate, so a text written as an array of code points, wherever in a case it stands, is read
 * to the string of those code points and its case is asked.
 */

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** Set in the environment, a hub that cannot be found fails where it would be skipped. */
export const REQUIRE = 'LTR8_REQUIRE_HUB_VECTORS';

/** The versions of the case format this reader reads. */
export const VERSIONS: readonly number[] = [2];

/** The line of a hub's README that states the version its cases are written to. */
const VERSION_LINE = /^The cases are written to version (\d+) of the case format\.$/mu;
const COMMON_BEGIN = '<!-- common: begin -->';

/** A JSON value of a case: `null` appears nowhere in a suite. */
export type Json = string | number | boolean | readonly Json[] | { readonly [key: string]: Json };

/** What a hub's README lists for one format, which a case naming anything else breaches. */
export interface Format {
  /** The options a case of the format may set. */
  readonly options: readonly string[];
  /**
   * The reasons a refusal of the format's text may state, each with whether it names a
   * position: `true` where a case states `index`, `false` where it states none.
   */
  readonly reasons: Readonly<Record<string, boolean>>;
  /** The constraints a refusal of a value read may name: options, and rules no option sets. */
  readonly constraints: readonly string[];
  /** Whether an accepted case holds the text written for the value read. */
  readonly writes: boolean;
  /**
   * The reasons the format's writer may refuse a value with, where it refuses any. Such a
   * refusal states no index: a value has no position.
   */
  readonly writerReasons?: readonly string[];
  /**
   * Whether the format answers only whether a text is of it: its `accepted` is `true` or
   * `false`, and its `refused` is only ever the options.
   */
  readonly answersWhether?: boolean;
}

/** A refusal: exactly one of a reason, with an index or none, a constraint, and the options. */
export interface Refusal {
  readonly reason?: string;
  readonly index?: number;
  readonly constraint?: string;
  readonly options?: true;
}

/**
 * A case, every key as the contract reads it. `input` and `written` are the text, a lone
 * surrogate included; `octets` the octets; `value`, `accepted` and each option the JSON as read,
 * every text in them written as an array of code points read to its string.
 */
export interface HubCase {
  readonly id: string;
  readonly format: string;
  readonly options?: Readonly<Record<string, Json>>;
  readonly input?: string;
  readonly octets?: Uint8Array;
  readonly value?: Json;
  readonly refused?: Refusal;
  readonly accepted?: Json;
  readonly written?: string;
}

/** What a case asks that a port may be unable to be asked, the first of the contract's two. */
export const OCTETS_CAPABILITY = 'octets';
/** A text that is no sequence of Unicode scalar values. */
export const LONE_SURROGATES_CAPABILITY = 'lone_surrogates';

/**
 * A capability of a hub's own, as its README states it: what in a case's content marks it.
 */
export type OwnCapabilities = Readonly<Record<string, (c: HubCase) => boolean>>;

/**
 * The capabilities a case marks by its content: `octets` where it holds octets,
 * `lone_surrogates` where any text of it holds a lone surrogate, a writer's reason, named as the
 * reason is, where it is a value refused for that reason, and each of the hub's own that `own`
 * says it marks.
 */
export function capabilitiesOf(c: HubCase, own: OwnCapabilities = {}): readonly string[] {
  const marks: string[] = [];
  if (c.octets !== undefined) marks.push(OCTETS_CAPABILITY);
  if (
    [c.input, c.written, c.value, c.accepted, c.options].some(
      (member) => member !== undefined && holdsLoneSurrogate(member),
    )
  ) {
    marks.push(LONE_SURROGATES_CAPABILITY);
  }
  if (c.value !== undefined && c.refused?.reason !== undefined) marks.push(c.refused.reason);
  for (const [capability, marked] of Object.entries(own)) {
    if (marked(c)) marks.push(capability);
  }
  return marks;
}

function holdsLoneSurrogate(value: Json): boolean {
  if (typeof value === 'string') return hasLoneSurrogate(value);
  if (Array.isArray(value)) return (value as readonly Json[]).some(holdsLoneSurrogate);
  if (typeof value === 'object') return Object.values(value).some(holdsLoneSurrogate);
  return false;
}

/**
 * The capabilities a port declares it lacks, each with why. A reader skips exactly the cases
 * they mark, and one that marks no case of the suite fails it.
 */
export type Declarations = Readonly<Record<string, string>>;

/** Judges one case against the library, answering what differed, empty where the case holds. */
export type Judge = (c: HubCase) => readonly string[];

/** A fault of the suite: a breach of the contract, in a file or in the directory. */
export interface Fault {
  readonly file: string;
  readonly fault: string;
}

/** A case that failed: its id, and each thing that differed. */
export interface Failure {
  readonly id: string;
  readonly differences: readonly string[];
}

/** One file of a suite: its well-formed cases, and its faults. */
export interface SuiteFile {
  readonly name: string;
  readonly cases: readonly HubCase[];
  readonly faults: readonly Fault[];
}

/** A suite as read: its files, and the faults of the directory itself. */
export interface Suite {
  readonly directory: string;
  readonly files: readonly SuiteFile[];
  readonly faults: readonly Fault[];
}

/** What a reader reports of a suite. */
export interface Report {
  readonly directory: string;
  readonly files: number;
  readonly run: number;
  readonly passed: number;
  /** Cases skipped, each marked by a capability the port declares it lacks. */
  readonly skipped: number;
  /** The declared capabilities that mark no case of the suite, each of which fails the reader. */
  readonly idle: readonly string[];
  readonly failures: readonly Failure[];
  readonly faults: readonly Fault[];
}

const CASE_KEYS = [
  'id',
  'format',
  'options',
  'input',
  'octets',
  'value',
  'refused',
  'accepted',
  'written',
] as const;
const REFUSAL_KEYS = ['reason', 'index', 'constraint', 'options'] as const;
const NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/u;
const OCTETS = /^([0-9a-f]{2})*$/u;

// ── finding a hub ───────────────────────────────────────────────────────────────────────────

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

function setting(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === '' ? undefined : value;
}

/**
 * The hub's `conformance/cases/`, or where it was looked for and not found. `hub` is the hub's
 * name, `ltr8-bytes`. It is looked for where `LTR8_HUB_<NAME>` names the hub's checkout, else in
 * the directory `LTR8_HUBS` names, else in this repository's `.references/hubs/`, which
 * `scripts/fetch-references.sh` fills at a pinned commit, else beside this repository.
 */
export function hubCases(
  hub: string,
): { readonly directory: string } | { readonly missing: string } {
  const name = hub.replace(/^ltr8-/u, '');
  const variable = `LTR8_HUB_${name.toUpperCase().replace(/-/gu, '_')}`;
  const named = setting(variable);
  const parent = setting('LTR8_HUBS');
  const candidates =
    named !== undefined
      ? [named]
      : parent !== undefined
        ? [join(parent, hub)]
        : [join(REPOSITORY_ROOT, '.references', 'hubs', hub), join(REPOSITORY_ROOT, '..', hub)];
  for (const candidate of candidates) {
    const directory = join(candidate, 'conformance', 'cases');
    if (existsSync(directory) && statSync(directory).isDirectory()) {
      return { directory };
    }
  }
  return {
    missing:
      `${hub}'s suite is not at ${candidates.map((c) => join(c, 'conformance', 'cases')).join(' or ')}: ` +
      `run scripts/fetch-references.sh, or set ${variable} to the hub's checkout, or LTR8_HUBS ` +
      'to the directory holding the hubs',
  };
}

// ── reading a suite ─────────────────────────────────────────────────────────────────────────

/**
 * The version of the case format the README in `directory` states its cases are written to, or
 * the fault that refuses the suite: no README, no line stating a version before the contract, or
 * a version this reader does not read.
 */
export function suiteVersion(directory: string): number | Fault {
  const path = join(directory, 'README.md');
  const reads = `this reader reads version ${VERSIONS.join(', ')}`;
  if (!existsSync(path)) return { file: 'README.md', fault: `there is none, and ${reads}` };
  const text = readFileSync(path, 'utf8');
  const begin = text.indexOf(COMMON_BEGIN);
  const stated = VERSION_LINE.exec(begin < 0 ? text : text.slice(0, begin));
  if (stated === null) {
    return { file: 'README.md', fault: `states no version of the case format, and ${reads}` };
  }
  const version = Number(stated[1]);
  return VERSIONS.includes(version)
    ? version
    : { file: 'README.md', fault: `states version ${String(version)}, and ${reads}` };
}

/**
 * Reads every file of the suite in `directory`, holding each to the contract. `formats` is what
 * the hub's README lists, by format. A suite of a version this reader does not read is its
 * fault alone, and no file of it is read.
 */
export function readSuite(directory: string, formats: Readonly<Record<string, Format>>): Suite {
  const version = suiteVersion(directory);
  if (typeof version !== 'number') return { directory, files: [], faults: [version] };
  const faults: Fault[] = [];
  const files: SuiteFile[] = [];
  const ids = new Map<string, string>();
  const names = readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (names.length === 0) {
    faults.push({ file: directory, fault: 'the suite holds no .json file' });
  }
  for (const name of names) {
    const path = join(directory, name);
    if (!lstatSync(path).isFile()) {
      faults.push({ file: name, fault: 'is named as a file of the suite and is no regular file' });
      continue;
    }
    files.push(readFile(name, readFileSync(path), formats, ids));
  }
  if (names.length > 0 && files.every((file) => file.cases.length === 0)) {
    faults.push({ file: directory, fault: 'no file of the suite holds a case' });
  }
  return { directory, files, faults };
}

function readFile(
  name: string,
  bytes: Uint8Array,
  formats: Readonly<Record<string, Format>>,
  ids: Map<string, string>,
): SuiteFile {
  const faults: Fault[] = [];
  const fault = (text: string): void => {
    faults.push({ file: name, fault: text });
  };
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] ?? 0;
    if (byte !== 0x0a && (byte < 0x20 || byte > 0x7e)) {
      fault(`byte ${String(i)} is 0x${byte.toString(16)}, neither printable ASCII nor a line feed`);
      return { name, cases: [], faults };
    }
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (e) {
    fault(`is not JSON: ${e instanceof Error ? e.message : String(e)}`);
    return { name, cases: [], faults };
  }
  if (!isObject(root)) {
    fault('is not one JSON object');
    return { name, cases: [], faults };
  }
  const nullAt = findNull(root, '');
  if (nullAt !== undefined) {
    fault(`holds null at ${nullAt}`);
    return { name, cases: [], faults };
  }
  const family = name.slice(0, -'.json'.length);
  const keys = Object.keys(root);
  if (keys.join(',') !== 'family,about,cases') {
    fault(`its keys are ${keys.join(', ')}, not family, about, cases`);
    return { name, cases: [], faults };
  }
  if (root.family !== family) {
    fault(`its family is ${JSON.stringify(root.family)}, not its name`);
  }
  const about = root.about;
  if (typeof about !== 'string' || !about.endsWith('.')) {
    fault('its about is not a string ending in "."');
  }
  const listed = root.cases;
  if (!Array.isArray(listed)) {
    fault('its cases are not an array');
    return { name, cases: [], faults };
  }
  const cases: HubCase[] = [];
  listed.forEach((raw: unknown, at) => {
    const read = readCase(raw, family, formats);
    if (typeof read === 'string') {
      const id = isObject(raw) && typeof raw.id === 'string' ? raw.id : `case ${String(at)}`;
      fault(`${id}: ${read}`);
      return;
    }
    const before = ids.get(read.id);
    if (before !== undefined) {
      fault(`${read.id}: the id is also in ${before}`);
      return;
    }
    ids.set(read.id, name);
    cases.push(read);
  });
  // The layout is fixed, so a file written back from what was read is the file: keys out of
  // order, a key held twice, a space out of place and an escape of another spelling each differ.
  if (faults.length === 0 && typeof about === 'string') {
    const written = fileText(family, about, listed as readonly Json[]);
    if (written !== text) {
      fault(`is not laid out as the contract fixes: ${firstDifference(text, written)}`);
    }
  }
  return { name, cases, faults };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findNull(value: unknown, at: string): string | undefined {
  if (value === null) {
    return at === '' ? 'the root' : at;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const found = findNull(value[i], `${at}[${String(i)}]`);
      if (found !== undefined) return found;
    }
  } else if (isObject(value)) {
    for (const [key, member] of Object.entries(value)) {
      const found = findNull(member, `${at}.${key}`);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/** The case, or what breaches the contract in it. */
function readCase(
  raw: unknown,
  family: string,
  formats: Readonly<Record<string, Format>>,
): HubCase | string {
  if (!isObject(raw)) return 'is not an object';
  const keys = Object.keys(raw);
  const unknown = keys.filter((key) => !(CASE_KEYS as readonly string[]).includes(key));
  if (unknown.length > 0)
    return `holds the key ${unknown.join(', ')}, which the contract does not name`;
  const bad = badNumber(raw);
  if (bad !== undefined) return bad;

  const id = raw.id;
  if (
    typeof id !== 'string' ||
    !id.startsWith(`${family}.`) ||
    !NAME.test(id.slice(family.length + 1))
  ) {
    return `its id ${JSON.stringify(id)} is not ${family}.NAME`;
  }
  const formatName = raw.format;
  if (typeof formatName !== 'string') return 'its format is not a string';
  const format = formats[formatName];
  if (format === undefined) return `its format ${formatName} is not one the README lists`;

  let options: Readonly<Record<string, Json>> | undefined;
  if ('options' in raw) {
    if (!isObject(raw.options)) return 'its options are not an object';
    const read = textsIn(raw.options as Json);
    if (read instanceof TextFault) return `its options hold a text that ${read.fault}`;
    options = read as Record<string, Json>;
    for (const option of Object.keys(options)) {
      if (!format.options.includes(option)) {
        return `its option ${option} is not one the README lists for ${formatName}`;
      }
    }
  }

  const given = (['input', 'octets', 'value'] as const).filter((key) => key in raw);
  if (given.length > 1) return `holds ${given.join(' and ')}, and at most one is allowed`;
  let input: string | undefined;
  let octets: Uint8Array | undefined;
  if ('input' in raw) {
    const text = textValue(raw.input);
    if (typeof text !== 'string') return `its input ${text.fault}`;
    input = text;
  }
  if ('octets' in raw) {
    const digits = raw.octets;
    if (typeof digits !== 'string' || !OCTETS.test(digits))
      return 'its octets are not lower-case base16';
    octets = octetsOf(digits);
  }
  let written: string | undefined;
  if ('written' in raw) {
    const text = textValue(raw.written);
    if (typeof text !== 'string') return `its written ${text.fault}`;
    written = text;
  }
  let value: Json | undefined;
  if ('value' in raw) {
    const read = textsIn(raw.value as Json);
    if (read instanceof TextFault) return `its value holds a text that ${read.fault}`;
    value = read;
  }
  let accepted: Json | undefined;
  if ('accepted' in raw) {
    const read = textsIn(raw.accepted as Json);
    if (read instanceof TextFault) return `its accepted holds a text that ${read.fault}`;
    accepted = read;
  }

  let refused: Refusal | undefined;
  if ('refused' in raw) {
    const read = readRefusal(raw.refused, format, formatName, given[0]);
    if (typeof read === 'string') return read;
    refused = read;
  }
  const answers = (['refused', 'accepted', 'written'] as const).filter((key) => key in raw);
  switch (given[0]) {
    case 'input':
    case 'octets': {
      if ('refused' in raw ? answers.length !== 1 : !('accepted' in raw)) {
        return 'holds a text, and not exactly one of refused and accepted';
      }
      if ('accepted' in raw && 'written' in raw !== format.writes) {
        return format.writes
          ? `is accepted with no written, and ${formatName} writes`
          : `holds written, and ${formatName} does not write`;
      }
      if (refused?.options === true) return 'holds a text, and its refusal is of the options';
      if (format.answersWhether === true) {
        if (refused !== undefined) {
          return `holds a text refused, and ${formatName} answers only whether a text is of it`;
        }
        if (typeof accepted !== 'boolean') {
          return `its accepted is no boolean, and ${formatName} answers only whether`;
        }
      }
      break;
    }
    case 'value':
      if (answers.length !== 1 || 'accepted' in raw) {
        return 'holds a value, and not exactly one of refused and written';
      }
      if (refused !== undefined && refused.reason === undefined) {
        return 'holds a value, and its refusal states no reason';
      }
      break;
    case undefined:
      if (refused?.options !== true || answers.length !== 1 || options === undefined) {
        return 'holds no text and no value, and is not refused for its options';
      }
      break;
  }
  return {
    id,
    format: formatName,
    ...(options === undefined ? {} : { options }),
    ...(input === undefined ? {} : { input }),
    ...(octets === undefined ? {} : { octets }),
    ...(value === undefined ? {} : { value }),
    ...(refused === undefined ? {} : { refused }),
    ...(accepted === undefined ? {} : { accepted }),
    ...(written === undefined ? {} : { written }),
  };
}

function readRefusal(
  raw: unknown,
  format: Format,
  formatName: string,
  given: 'input' | 'octets' | 'value' | undefined,
): Refusal | string {
  if (!isObject(raw)) return 'its refused is not an object';
  const keys = Object.keys(raw);
  const unknown = keys.filter((key) => !(REFUSAL_KEYS as readonly string[]).includes(key));
  if (unknown.length > 0) return `its refusal holds the key ${unknown.join(', ')}`;
  const kinds = (['reason', 'constraint', 'options'] as const).filter((key) => key in raw);
  if (kinds.length !== 1)
    return 'its refusal holds not exactly one of reason, constraint and options';
  if ('index' in raw && kinds[0] !== 'reason') return 'its refusal holds an index and no reason';
  const kind = kinds[0];
  if (kind === 'reason') {
    const reason = raw.reason;
    if (typeof reason !== 'string') return 'its reason is not a string';
    const index = raw.index;
    if (index !== undefined && (typeof index !== 'number' || index < 0)) {
      return 'its index is not an integer of zero or more';
    }
    if (given === 'value') {
      if (format.writerReasons?.includes(reason) !== true) {
        return `its reason ${reason} is not one the README lists for writing ${formatName}`;
      }
      if (index !== undefined) return 'refuses a value at an index, and a value has no position';
      return { reason };
    }
    const positioned = format.reasons[reason];
    if (positioned === undefined) {
      return `its reason ${reason} is not one the README lists for ${formatName}`;
    }
    if (positioned !== (index !== undefined)) {
      return positioned
        ? `its reason ${reason} names a position, and it states no index`
        : `its reason ${reason} names no position, and it states an index`;
    }
    return index === undefined ? { reason } : { reason, index };
  }
  if (kind === 'constraint') {
    const constraint = raw.constraint;
    if (typeof constraint !== 'string') return 'its constraint is not a string';
    if (!format.constraints.includes(constraint)) {
      return `its constraint ${constraint} is not one the README lists for ${formatName}`;
    }
    return { constraint };
  }
  return raw.options === true ? { options: true } : 'its refusal of the options is not true';
}

/** A number that is no integer of magnitude at most 2^53 - 1, anywhere in the case. */
function badNumber(value: unknown): string | undefined {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value)
      ? undefined
      : `holds the number ${String(value)}, no integer to 2^53 - 1`;
  }
  if (Array.isArray(value)) {
    for (const member of value) {
      const bad = badNumber(member);
      if (bad !== undefined) return bad;
    }
  } else if (isObject(value)) {
    for (const member of Object.values(value)) {
      const bad = badNumber(member);
      if (bad !== undefined) return bad;
    }
  }
  return undefined;
}

function isHigh(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdbff;
}

function isLow(unit: number): boolean {
  return unit >= 0xdc00 && unit <= 0xdfff;
}

/** Whether the string holds a surrogate that is no half of a pair. */
export function hasLoneSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (isHigh(unit)) {
      if (i + 1 < text.length && isLow(text.charCodeAt(i + 1))) {
        i++;
        continue;
      }
      return true;
    }
    if (isLow(unit)) return true;
  }
  return false;
}

/** What breaches the contract in a text within a case. */
class TextFault {
  constructor(readonly fault: string) {}
}

/**
 * Every text within a value, an accepted value or the options read to its string: a JSON string
 * holding no lone surrogate, or an array of integers one of which is a surrogate, which no shape
 * a hub gives a value holds but as a text. Answers the fault of the first text that is neither.
 */
function textsIn(value: Json): Json | TextFault {
  if (typeof value === 'string') {
    return hasLoneSurrogate(value) ? new TextFault('is a string holding a lone surrogate') : value;
  }
  if (Array.isArray(value)) {
    const members = value as readonly Json[];
    if (
      members.some((m) => typeof m === 'number' && m >= 0xd800 && m <= 0xdfff) &&
      members.every((m) => typeof m === 'number')
    ) {
      const text = textValue(members);
      return typeof text === 'string' ? text : new TextFault(text.fault);
    }
    const out: Json[] = [];
    for (const member of members) {
      const read = textsIn(member);
      if (read instanceof TextFault) return read;
      out.push(read);
    }
    return out;
  }
  if (typeof value === 'object') {
    const out: Record<string, Json> = {};
    for (const [key, member] of Object.entries(value)) {
      const read = textsIn(member);
      if (read instanceof TextFault) return read;
      out[key] = read;
    }
    return out;
  }
  return value;
}

/** A text value as a string: a JSON string, or the array of code points of a lone surrogate's. */
function textValue(raw: unknown): string | { readonly fault: string } {
  if (typeof raw === 'string') {
    return hasLoneSurrogate(raw) ? { fault: 'is a string holding a lone surrogate' } : raw;
  }
  if (!Array.isArray(raw)) return { fault: 'is neither a string nor an array of code points' };
  let text = '';
  let lone = false;
  for (let i = 0; i < raw.length; i++) {
    const point: unknown = raw[i];
    if (typeof point !== 'number' || !Number.isInteger(point) || point < 0 || point > 0x10ffff) {
      return { fault: 'is an array holding what is no code point' };
    }
    if (isHigh(point) && isLow(typeof raw[i + 1] === 'number' ? (raw[i + 1] as number) : 0)) {
      return { fault: 'is an array holding a high surrogate directly followed by a low one' };
    }
    lone ||= point >= 0xd800 && point <= 0xdfff;
    text += String.fromCodePoint(point);
  }
  return lone ? text : { fault: 'is an array of code points holding no lone surrogate' };
}

// ── the layout of a file ────────────────────────────────────────────────────────────────────

/** A file of a suite as the contract lays it out, which is how a file is written. */
export function fileText(family: string, about: string, cases: readonly Json[]): string {
  const lines = cases.map((c) => jsonText(c, CASE_KEYS));
  const head = `{"family": ${stringText(family)}, "about": ${stringText(about)}, "cases": [`;
  return `${head}\n${lines.join(',\n')}${lines.length > 0 ? '\n' : ''}]}\n`;
}

/** The value as the layout writes it: `order` the keys of this object, every other's ascending. */
function jsonText(value: Json, order?: readonly string[]): string {
  if (typeof value === 'string') return stringText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return `[${(value as readonly Json[]).map((member) => jsonText(member)).join(', ')}]`;
  }
  const object = value as Readonly<Record<string, Json>>;
  const keys =
    order !== undefined
      ? order.filter((name) => name in object)
      : Object.keys(object).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys
    .map((name) => {
      const member = object[name] ?? '';
      const inner = order === CASE_KEYS && name === 'refused' ? REFUSAL_KEYS : undefined;
      return `${stringText(name)}: ${jsonText(member, inner)}`;
    })
    .join(', ')}}`;
}

function stringText(text: string): string {
  let out = '"';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    switch (unit) {
      case 0x22:
        out += '\\"';
        break;
      case 0x5c:
        out += '\\\\';
        break;
      case 0x08:
        out += '\\b';
        break;
      case 0x0c:
        out += '\\f';
        break;
      case 0x0a:
        out += '\\n';
        break;
      case 0x0d:
        out += '\\r';
        break;
      case 0x09:
        out += '\\t';
        break;
      default:
        out +=
          unit < 0x20 || unit > 0x7e
            ? `\\u${unit.toString(16).padStart(4, '0')}`
            : String.fromCharCode(unit);
    }
  }
  return `${out}"`;
}

function firstDifference(actual: string, expected: string): string {
  let at = 0;
  while (at < actual.length && at < expected.length && actual[at] === expected[at]) at++;
  const line = actual.slice(0, at).split('\n').length;
  const show = (text: string): string => JSON.stringify(text.slice(Math.max(0, at - 20), at + 30));
  return `line ${String(line)} holds ${show(actual)} where the layout writes ${show(expected)}`;
}

// ── judging a suite ─────────────────────────────────────────────────────────────────────────

/** Every failure among the file's cases. Whatever the judge throws fails the case it judged. */
export function judgeFile(file: SuiteFile, judge: Judge): readonly Failure[] {
  const failures: Failure[] = [];
  for (const c of file.cases) {
    let differences: readonly string[];
    try {
      differences = judge(c);
    } catch (e) {
      differences = [`the judge ended abnormally: ${describeThrown(e)}`];
    }
    if (differences.length > 0) failures.push({ id: c.id, differences });
  }
  return failures;
}

/**
 * The file with the cases a declaration marks taken out, and each declaration that marked one
 * added to `met`.
 */
function asked(
  file: SuiteFile,
  declared: Declarations,
  met: Set<string>,
  own: OwnCapabilities,
): SuiteFile {
  const cases = file.cases.filter((c) => {
    const marks = capabilitiesOf(c, own).filter((mark) => mark in declared);
    for (const mark of marks) met.add(mark);
    return marks.length === 0;
  });
  return { ...file, cases };
}

/**
 * Reads the suite in `directory` and judges every case of it but those a capability in
 * `declared` marks, `own` being the hub's own capabilities.
 */
export function runSuite(
  directory: string,
  formats: Readonly<Record<string, Format>>,
  judge: Judge,
  declared: Declarations = {},
  own: OwnCapabilities = {},
): Report {
  const suite = readSuite(directory, formats);
  const met = new Set<string>();
  const files = suite.files.map((file) => asked(file, declared, met, own));
  const failures = files.flatMap((file) => judgeFile(file, judge));
  const count = (of: readonly SuiteFile[]): number =>
    of.reduce((sum, file) => sum + file.cases.length, 0);
  const run = count(files);
  return {
    directory,
    files: suite.files.length,
    run,
    passed: run - failures.length,
    skipped: count(suite.files) - run,
    idle: Object.keys(declared).filter((capability) => !met.has(capability)),
    failures,
    faults: [...suite.faults, ...suite.files.flatMap((file) => file.faults)],
  };
}

/** One line of what a reader reports, and a line for each fault and each failed case. */
export function reportText(hub: string, report: Report): string {
  const lines = [
    `${hub}'s suite at ${report.directory}: ${String(report.files)} files, ` +
      `${String(report.run)} cases run, ${String(report.passed)} passed, ` +
      `${String(report.failures.length)} failed, ${String(report.skipped)} skipped, ` +
      `${String(report.faults.length)} faults`,
    ...report.faults.map((f) => `  fault of the suite: ${f.file}: ${f.fault}`),
    ...report.idle.map((capability) => `  declared, and marking no case: ${capability}`),
    ...report.failures.map((f) => `  ${f.id}: ${f.differences.join('; ')}`),
  ];
  return lines.join('\n');
}

/**
 * The cases on which this library answers otherwise than the suite, by id, each with why: the
 * place in `questions/` that states the difference. Such a case must differ. One that comes to
 * hold fails, so that the list never outlives its reason.
 */
export type Differences = Readonly<Record<string, string>>;

/**
 * The tests of a hub's suite: one for each file, every case of it judged by `judge`, and a last
 * one of the totals. A case marked by a capability in `declared` is skipped and counted; `own`
 * is each capability of the hub's own, as its README states what marks it. Where the hub is not
 * found the tests are skipped, saying where it was looked for, or fail where {@link REQUIRE} is
 * set.
 */
export function describeHubSuite(
  hub: string,
  formats: Readonly<Record<string, Format>>,
  judge: Judge,
  differences: Differences = {},
  declared: Declarations = {},
  own: OwnCapabilities = {},
): void {
  const where = hubCases(hub);
  if ('missing' in where) {
    if (setting(REQUIRE) !== undefined) {
      describe(`${hub}'s stated cases`, () => {
        it('are found', () => {
          throw new Error(`${where.missing}, which ${REQUIRE} requires`);
        });
      });
    } else {
      describe.skip(`${hub}'s stated cases: ${where.missing}`, () => {
        it('are skipped', () => undefined);
      });
    }
    return;
  }
  describe(`${hub}'s stated cases`, () => {
    const suite = readSuite(where.directory, formats);
    let run = 0;
    let failed = 0;
    let differing = 0;
    let judged = 0;
    const met = new Set<string>();
    const lacked = new Set<string>();
    let skipped = 0;
    for (const whole of suite.files) {
      const file = asked(whole, declared, lacked, own);
      skipped += whole.cases.length - file.cases.length;
      it(`${file.name}: ${String(file.cases.length)} cases`, () => {
        const failures = new Map(judgeFile(file, judge).map((f) => [f.id, f.differences]));
        const said = file.faults.map((f) => `fault of the suite: ${f.fault}`);
        for (const c of file.cases) {
          const found = failures.get(c.id);
          if (c.id in differences) {
            met.add(c.id);
            if (found === undefined) {
              said.push(
                `${c.id}: holds, and is listed as a difference: ${differences[c.id] ?? ''}`,
              );
            } else {
              differing++;
            }
          } else if (found !== undefined) {
            said.push(`${c.id}: ${found.join('; ')}`);
          }
        }
        judged++;
        run += file.cases.length;
        failed += said.length - file.faults.length;
        expect(said.join('\n')).toBe('');
      });
    }
    it('the suite holds no fault, and every file of it was judged', () => {
      const faults = [...suite.faults, ...suite.files.flatMap((file) => file.faults)];
      const report =
        `${hub}'s suite at ${suite.directory}: ${String(judged)} files, ${String(run)} cases run, ` +
        `${String(run - failed - differing)} passed, ${String(failed)} failed, ` +
        `${String(differing)} listed as differences, ${String(skipped)} skipped, ` +
        `${String(faults.length)} faults`;
      console.log(report);
      // A run that filtered out a file's test would otherwise total a part of the suite as the
      // whole.
      expect(judged, report).toBe(suite.files.length);
      expect(faults.map((f) => `${f.file}: ${f.fault}`)).toEqual([]);
      expect(run, report).toBeGreaterThan(0);
      expect(
        Object.keys(differences).filter((id) => !met.has(id)),
        'each listed difference names a case of the suite',
      ).toEqual([]);
      expect(
        Object.keys(declared).filter((capability) => !lacked.has(capability)),
        'each declared capability marks a case of the suite',
      ).toEqual([]);
    });
  });
}

// ── what a judge is written with ────────────────────────────────────────────────────────────

/** The octets a string of base16 digits names. */
export function octetsOf(digits: string): Uint8Array {
  const out = new Uint8Array(digits.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(digits.slice(2 * i, 2 * i + 2), 16);
  }
  return out;
}

/** Octets as the suite writes them: lower-case base16, the empty string for none. */
export function base16(octets: Uint8Array): string {
  let out = '';
  for (const octet of octets) out += octet.toString(16).padStart(2, '0');
  return out;
}

/**
 * `index`, an index into the UTF-16 units of `text`, as the code-point index a case states.
 *
 * @throws RangeError if `index` is outside the text, or stands inside a surrogate pair, which no
 *   index of a case does. A library that states "no position" as `-1` fails its case here, where
 *   an answer of `undefined` would pass for a refusal that names no index.
 */
export function codePointIndex(text: string, index: number): number {
  if (!Number.isInteger(index) || index < 0 || index > text.length) {
    throw new RangeError(
      `the index ${String(index)} is outside a text of ${String(text.length)} units`,
    );
  }
  if (
    index > 0 &&
    index < text.length &&
    isHigh(text.charCodeAt(index - 1)) &&
    isLow(text.charCodeAt(index))
  ) {
    throw new RangeError(`the index ${String(index)} stands inside a surrogate pair`);
  }
  let count = 0;
  for (let i = 0; i < index; i++) {
    if (isHigh(text.charCodeAt(i)) && i + 1 < text.length && isLow(text.charCodeAt(i + 1))) i++;
    count++;
  }
  return count;
}

/** The number of code points of `text`, a lone surrogate counting as one. */
export function codePointLength(text: string): number {
  return codePointIndex(text, text.length);
}

/** `index`, a code-point index into `text`, as the index into its UTF-8 octets. */
export function utf8Index(text: string, index: number): number {
  let octets = 0;
  let count = 0;
  for (let i = 0; i < text.length && count < index; i++, count++) {
    const point = text.codePointAt(i) ?? 0;
    if (point > 0xffff) i++;
    octets += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return octets;
}

/** What was thrown, for a difference: its class, and its message. */
export function describeThrown(thrown: unknown): string {
  if (thrown instanceof Error) return `${thrown.constructor.name}: ${thrown.message}`;
  return `a thrown ${typeof thrown}: ${String(thrown)}`;
}

/** What a function did: the value it answered, or what it threw. */
export type Outcome<V> = { readonly value: V } | { readonly thrown: unknown };

export function outcomeOf<V>(run: () => V): Outcome<V> {
  try {
    return { value: run() };
  } catch (thrown) {
    return { thrown };
  }
}

/** A library's refusal of a text, as a case states one. */
export interface SyntaxRefusal {
  readonly reason: string;
  /** In code points (octets, for octet input), or `undefined` where the refusal names none. */
  readonly index: number | undefined;
}

/** A library's refusal of a text answered as data, as a case states one. */
export type CaseRefusal = SyntaxRefusal | { readonly constraint: string };

/** How a library's entry points for one question are held to a case. */
export interface Question<V, R extends object = object> {
  /** Each read that refuses by raising, by the name a difference states it under. */
  readonly raising: Readonly<Record<string, () => V>>;
  /** Each read that answers the value or `undefined`. */
  readonly optional?: Readonly<Record<string, () => V | undefined>>;
  /** Each read that answers whether. */
  readonly boolean?: Readonly<Record<string, () => boolean>>;
  /** The library's syntax refusal in what was thrown, as the case states one, or `undefined`. */
  readonly syntax: (thrown: unknown) => SyntaxRefusal | undefined;
  /** The constraint the library's constraint refusal names, as the case names it, or `undefined`. */
  readonly constraint?: (thrown: unknown) => string | undefined;
  /** What differs between the value read and the case's `accepted`, or `undefined` where nothing. */
  readonly differs: (value: V, accepted: Json) => string | undefined;
  /** The library's writer, where the format writes. */
  readonly write?: (value: V) => string;
  /**
   * Each function that answers why and where the text is refused without raising: the library's
   * own data, or `undefined` where the text is read.
   */
  readonly refusal?: Readonly<Record<string, () => R | undefined>>;
  /** What {@link refusal} answered, as the case states a refusal, or `undefined` if it is none. */
  readonly refused?: (answer: R) => CaseRefusal | undefined;
}

/**
 * Holds every entry point of `question` to a case that states a text: refused with a reason,
 * refused with a constraint, or accepted, with the text written where the case holds one.
 */
export function judgeRead<V, R extends object = object>(
  c: HubCase,
  question: Question<V, R>,
): string[] {
  const out: string[] = [];
  const refused = c.refused;
  for (const [name, read] of Object.entries(question.raising)) {
    const outcome = outcomeOf(read);
    if (refused !== undefined) {
      if ('value' in outcome) {
        out.push(`${name} accepted, expected ${refusalText(refused)}`);
      } else if (refused.reason !== undefined) {
        const syntax = question.syntax(outcome.thrown);
        if (syntax === undefined) {
          out.push(
            `${name} threw ${describeThrown(outcome.thrown)}, expected ${refusalText(refused)}`,
          );
        } else if (syntax.reason !== refused.reason || syntax.index !== refused.index) {
          out.push(`${name} refused with ${refusalText(syntax)}, expected ${refusalText(refused)}`);
        }
      } else {
        const constraint = question.constraint?.(outcome.thrown);
        if (constraint === undefined) {
          out.push(
            `${name} threw ${describeThrown(outcome.thrown)}, expected ${refusalText(refused)}`,
          );
        } else if (constraint !== refused.constraint) {
          out.push(
            `${name} refused for the constraint ${constraint}, expected ${refusalText(refused)}`,
          );
        }
      }
      continue;
    }
    if ('thrown' in outcome) {
      out.push(`${name} threw ${describeThrown(outcome.thrown)}, expected accepted`);
      continue;
    }
    const differs =
      c.accepted === undefined ? undefined : question.differs(outcome.value, c.accepted);
    if (differs !== undefined) out.push(`${name} read ${differs}`);
    if (c.written !== undefined) {
      const write = question.write;
      if (write === undefined) {
        out.push('the case holds written, and the judge has no writer');
      } else {
        const written = outcomeOf(() => write(outcome.value));
        if ('thrown' in written) {
          out.push(`the writer threw ${describeThrown(written.thrown)} for the value ${name} read`);
        } else if (written.value !== c.written) {
          out.push(
            `the writer wrote ${JSON.stringify(written.value)} for the value ${name} read, ` +
              `expected ${JSON.stringify(c.written)}`,
          );
        }
      }
    }
  }
  for (const [name, read] of Object.entries(question.optional ?? {})) {
    const outcome = outcomeOf(read);
    if ('thrown' in outcome) {
      out.push(`${name} threw ${describeThrown(outcome.thrown)}, and it raises nothing`);
    } else if (refused !== undefined) {
      if (outcome.value !== undefined)
        out.push(`${name} accepted, expected ${refusalText(refused)}`);
    } else if (outcome.value === undefined) {
      out.push(`${name} refused, expected accepted`);
    } else {
      const differs =
        c.accepted === undefined ? undefined : question.differs(outcome.value, c.accepted);
      if (differs !== undefined) out.push(`${name} read ${differs}`);
    }
  }
  for (const [name, read] of Object.entries(question.boolean ?? {})) {
    const outcome = outcomeOf(read);
    if ('thrown' in outcome) {
      out.push(`${name} threw ${describeThrown(outcome.thrown)}, and it raises nothing`);
    } else if (outcome.value !== (refused === undefined)) {
      out.push(
        `${name} answered ${String(outcome.value)}, expected ${refused === undefined ? 'accepted' : refusalText(refused)}`,
      );
    }
  }
  for (const [name, ask] of Object.entries(question.refusal ?? {})) {
    const outcome = outcomeOf(ask);
    if ('thrown' in outcome) {
      out.push(`${name} threw ${describeThrown(outcome.thrown)}, and it raises nothing`);
      continue;
    }
    const answer = outcome.value;
    if (refused === undefined) {
      if (answer !== undefined) {
        out.push(`${name} answered ${JSON.stringify(answer)}, expected nothing of a text accepted`);
      }
      continue;
    }
    if (answer === undefined) {
      out.push(`${name} answered nothing, expected ${refusalText(refused)}`);
      continue;
    }
    if (!Object.isFrozen(answer)) out.push(`${name} answered data that is not frozen`);
    // Held where the library's reason is the case's own: a judge that restates a reason the
    // hub does not have also drops what that reason carries.
    if (
      refused.reason !== undefined &&
      refused.index === undefined &&
      'reason' in answer &&
      answer.reason === refused.reason &&
      'index' in answer
    ) {
      out.push(`${name} answered an index property, and the refusal names no position`);
    }
    const stated = question.refused?.(answer);
    if (stated === undefined) {
      out.push(`${name} answered ${JSON.stringify(answer)}, expected ${refusalText(refused)}`);
    } else if (
      'constraint' in stated
        ? stated.constraint !== refused.constraint
        : stated.reason !== refused.reason || stated.index !== refused.index
    ) {
      out.push(`${name} answered ${refusalText(stated)}, expected ${refusalText(refused)}`);
    }
  }
  return out;
}

/**
 * Whether `named`, a constraint as the library names it, is `stated`, the case's name of an
 * option or rule, in the library's own casing: `allow_idn` is `ALLOW_IDN` or `allowIdn`.
 */
export function namesConstraint(named: string, stated: string): boolean {
  const camel = stated.replace(/_([a-z0-9])/gu, (_, letter: string) => letter.toUpperCase());
  return named === stated.toUpperCase() || named === camel;
}

/** A refusal as a difference states it. */
export function refusalText(refusal: Refusal | CaseRefusal): string {
  if ('constraint' in refusal) return `a refusal for the constraint ${refusal.constraint}`;
  if ('options' in refusal) return 'a refusal of the options';
  const at = refusal.index === undefined ? 'at no index' : `at ${String(refusal.index)}`;
  return `${String(refusal.reason)} ${at}`;
}

/**
 * Holds a library's writer to a case that states a value: the text written is the case's, or
 * the writer refuses. A writer's refusal is held to the verdict alone, as the contract holds it:
 * the reason the case names is its own name for why, which the library's error need not carry.
 * `isRefusal` tells the library's refusal of a value from an abnormal end, which fails the case;
 * a writer that refuses no value is given none, and whatever it throws fails the case.
 */
export function judgeWrite(
  c: HubCase,
  write: () => string,
  isRefusal: (thrown: unknown) => boolean = () => false,
): string[] {
  const outcome = outcomeOf(write);
  if (c.refused !== undefined) {
    if ('value' in outcome) {
      return [
        `the writer wrote ${JSON.stringify(outcome.value)}, expected ${refusalText(c.refused)}`,
      ];
    }
    return isRefusal(outcome.thrown)
      ? []
      : [`the writer threw ${describeThrown(outcome.thrown)}, expected ${refusalText(c.refused)}`];
  }
  if ('thrown' in outcome) {
    return [
      `the writer threw ${describeThrown(outcome.thrown)}, expected ${JSON.stringify(c.written)}`,
    ];
  }
  return outcome.value === c.written
    ? []
    : [`the writer wrote ${JSON.stringify(outcome.value)}, expected ${JSON.stringify(c.written)}`];
}

/** What differs between two JSON values, compared member by member, or `undefined`. */
export function jsonDiffers(actual: Json, expected: Json): string | undefined {
  return jsonText(actual) === jsonText(expected)
    ? undefined
    : `${jsonText(actual)}, expected ${jsonText(expected)}`;
}
