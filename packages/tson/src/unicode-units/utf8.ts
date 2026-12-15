import {
  checkIndex,
  checkOctets,
  checkString,
  firstRefusedAt,
  hasWideUnits,
  isPairAt,
  isSurrogate,
  pair,
  rangeAndLimit,
  refusedReason,
  sequenceAt,
  octetOfCodePoint,
  rangeAndIndex,
  sequenceLength,
  utf8Count,
} from './sequences.js';

/**
 * Why bytes are not UTF-8, as Python's decoder names it. A sequence is judged by its first byte,
 * then each byte after it against the range the Unicode Standard allows in its place (section
 * 3.9, Table 3-7), so a sequence that can never be valid is refused as soon as that is known.
 *
 * - `INVALID_START`: the first byte begins no sequence: 0x80 to 0xBF, which only continue one;
 *   0xC0 and 0xC1, which could begin only an overlong form; 0xF5 to 0xF7, which could begin only a
 *   value past U+10FFFF; or 0xF8 to 0xFF, which are never in UTF-8.
 * - `INVALID_CONTINUATION`: a byte after the first is outside the range allowed in its place. The
 *   second byte has a narrower range after 0xE0, 0xED, 0xF0 and 0xF4, so an overlong form, a
 *   surrogate or a value past U+10FFFF that begins with one of those is refused here.
 * - `TRUNCATED`: the bytes end inside a sequence whose bytes so far are allowed.
 */
export type Utf8Reason = 'INVALID_START' | 'INVALID_CONTINUATION' | 'TRUNCATED';

/**
 * Why bytes are not UTF-8, and where. `index` is the first byte of the refused sequence and
 * `length` the number of bytes it holds: its maximal subpart, the longest run from `index` that
 * could start a valid sequence, or the first byte alone where none could. A decoder that
 * replaced instead of refusing would write one U+FFFD for it and carry on at `index + length`.
 */
export interface Utf8Refusal {
  readonly reason: Utf8Reason;
  readonly index: number;
  readonly length: number;
}

/** Bytes that are not UTF-8: a `SyntaxError` carrying the refusal's reason, index and length. */
export class Utf8SyntaxError extends SyntaxError {
  readonly reason: Utf8Reason;
  /** The index of the first byte of the refused sequence. */
  readonly index: number;
  /** The number of bytes of the refused sequence: its maximal subpart. */
  readonly length: number;

  /**
   * An error of `refusal`. Given the bytes it was found in, the message also says what was wrong
   * with them; the message is for people, and only `reason`, `index` and `length` are contract.
   */
  constructor(refusal: Utf8Refusal, octets?: Uint8Array) {
    super(`not UTF-8: ${describe(refusal, octets)}`);
    this.name = 'Utf8SyntaxError';
    this.reason = refusal.reason;
    this.index = refusal.index;
    this.length = refusal.length;
  }
}

const REASONS: readonly Utf8Reason[] = ['INVALID_START', 'INVALID_CONTINUATION', 'TRUNCATED'];

function refusalOf(sequence: number, index: number): Utf8Refusal {
  const reason = REASONS[refusedReason(sequence)] ?? 'INVALID_START';
  return Object.freeze({ reason, index, length: sequenceLength(sequence) });
}

/**
 * The number of bytes of the UTF-8 encoding of `text`, or of `text` from `from` to `to`. An
 * unpaired surrogate, which UTF-8 cannot encode, counts 3: the length of the U+FFFD that
 * {@link encodeUtf8} and `TextEncoder` write in its place.
 *
 * @throws TypeError if `text` is not a string
 * @throws RangeError if `from` and `to` are not a range of the text
 */
export function utf8Length(text: string, from = 0, to: number = text.length): number {
  checkString(text, from, to);
  return utf8Count(text, from, to);
}

/**
 * Whether the UTF-8 encoding of `text`, or of `text` from `from` to `to`, is longer than `max`
 * bytes, counted as {@link utf8Length} counts them. A text of `n` UTF-16 units is `n` to `3n`
 * bytes, so it reads nothing where `n > max` or `3n <= max`, and between those reads only until
 * the answer is settled. A `max` below zero is answered as arithmetic answers it: every text is
 * longer.
 *
 * @throws TypeError if `text` is not a string
 * @throws RangeError if `max` is not a safe integer, or `from` and `to` are not a range of the
 *   text
 */
export function isLongerThanUtf8Bytes(text: string, max: number): boolean;
export function isLongerThanUtf8Bytes(text: string, from: number, to: number, max: number): boolean;
export function isLongerThanUtf8Bytes(text: string, ...args: readonly number[]): boolean {
  checkString(text, 0, 0);
  const [from, to, max] = rangeAndLimit(text, args);
  return hasWideUnits(text, from, to, max - (to - from) + 1);
}

/**
 * Whether the UTF-8 encoding of `text`, or of `text` from `from` to `to`, is shorter than `min`
 * bytes, counted as {@link utf8Length} counts them. It reads the text no further than
 * {@link isLongerThanUtf8Bytes} does. A `min` of zero or below is answered as arithmetic answers
 * it: no text is shorter.
 *
 * @throws TypeError if `text` is not a string
 * @throws RangeError if `min` is not a safe integer, or `from` and `to` are not a range of the
 *   text
 */
export function isShorterThanUtf8Bytes(text: string, min: number): boolean;
export function isShorterThanUtf8Bytes(
  text: string,
  from: number,
  to: number,
  min: number,
): boolean;
export function isShorterThanUtf8Bytes(text: string, ...args: readonly number[]): boolean {
  checkString(text, 0, 0);
  const [from, to, min] = rangeAndLimit(text, args);
  return !hasWideUnits(text, from, to, min - (to - from));
}

/**
 * The number of bytes of the well-formed UTF-8 sequence starting at `index`, 1 to 4, reading no
 * further than `to`; 0 where the sequence there is not well formed.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `index` is not before `to`, or `to` is past the end of the bytes
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function utf8SequenceLength(
  octets: Uint8Array,
  index: number,
  to: number = octets.length,
): number {
  checkOctets(octets, index, to);
  if (index === to) {
    throw new RangeError(`index ${String(index)} is not before ${String(to)}`);
  }
  const sequence = sequenceAt(octets, index, to);
  return sequence < 0 ? 0 : sequence & 7;
}

/**
 * Where the code point at `codePointIndex` of the text that `octets`, or their range from `from`
 * to `to`, encode starts, as an index of a byte of `octets`, or `to` for the index just past the
 * range's last code point. It is the index bytes take for a position stated in code points.
 * `codePointIndex` counts from `from`, and each maximal subpart that is not UTF-8 is a code point
 * of its own, as {@link codePointLength} counts them. Each call reads the range from `from`.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `codePointIndex` is not an integer from 0 to the range's number of code
 *   points, or `from` and `to` are not a range of the bytes
 */
export function utf8Index(octets: Uint8Array, codePointIndex: number): number;
export function utf8Index(
  octets: Uint8Array,
  from: number,
  to: number,
  codePointIndex: number,
): number;
export function utf8Index(octets: Uint8Array, ...args: readonly number[]): number {
  checkOctets(octets, 0, 0);
  const [from, to, codePointIndex] = rangeAndIndex(octets, args);
  checkIndex(codePointIndex, 0, Number.MAX_SAFE_INTEGER, 'code-point');
  const index = octetOfCodePoint(octets, from, to, codePointIndex);
  if (index < 0) {
    throw new RangeError(
      `the code-point index ${String(codePointIndex)} is past the code points of the bytes ` +
        `from ${String(from)} to ${String(to)}`,
    );
  }
  return index;
}

/**
 * Why `octets` from `from` to `to` are not UTF-8, or `undefined` if they are: the refusal
 * {@link decodeUtf8} and {@link checkUtf8} throw, answered as frozen data and making no error, so
 * a caller that wants the reason reads it without catching. Its `index` is into `octets`, and its
 * `length` is the refused sequence's maximal subpart. `new Utf8SyntaxError(refusal, octets)` is
 * the error a raising read throws for it, message included.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 */
export function utf8Refusal(
  octets: Uint8Array,
  from = 0,
  to: number = octets.length,
): Utf8Refusal | undefined {
  checkOctets(octets, from, to);
  const at = firstRefusedAt(octets, from, to);
  return at < 0 ? undefined : refusalOf(sequenceAt(octets, at, to), at);
}

/**
 * Whether `octets` from `from` to `to` are UTF-8.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 */
export function isValidUtf8(octets: Uint8Array, from = 0, to: number = octets.length): boolean {
  return utf8Refusal(octets, from, to) === undefined;
}

/**
 * Throws what {@link decodeUtf8} would throw, without building the string.
 *
 * @throws Utf8SyntaxError if the bytes are not UTF-8
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 */
export function checkUtf8(octets: Uint8Array, from = 0, to: number = octets.length): void {
  const refusal = utf8Refusal(octets, from, to);
  if (refusal !== undefined) throw new Utf8SyntaxError(refusal, octets);
}

/**
 * The text that `octets` from `from` to `to` encode in UTF-8. Bytes that are not UTF-8 are
 * refused, never replaced with U+FFFD. A byte order mark is decoded as U+FEFF and kept: RFC 3629
 * section 6 lets a decoder strip it as a signature, and stripping it is the caller's.
 *
 * @throws Utf8SyntaxError if the bytes are not UTF-8
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 */
export function decodeUtf8(octets: Uint8Array, from = 0, to: number = octets.length): string {
  checkOctets(octets, from, to);
  const text = decode(octets, from, to);
  if (typeof text !== 'string') throw new Utf8SyntaxError(text, octets);
  return text;
}

/**
 * The text that `octets` from `from` to `to` encode in UTF-8, or `undefined` if they are not
 * UTF-8. It reads the bytes once.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function tryDecodeUtf8(
  octets: Uint8Array,
  from = 0,
  to: number = octets.length,
): string | undefined {
  checkOctets(octets, from, to);
  const text = decode(octets, from, to);
  return typeof text === 'string' ? text : undefined;
}

/** UTF-16 units handed to `String.fromCharCode` at a time, well under any engine's limit. */
const CHUNK = 0x2000;

/** The part of the host's `TextDecoder` this module uses. */
interface HostDecoder {
  decode(input: Uint8Array): string;
}

/** The host's `TextDecoder` constructor, as far as this module calls it. */
type HostDecoderConstructor = new (
  label: 'utf-8',
  options: { readonly fatal: boolean; readonly ignoreBOM: boolean },
) => HostDecoder;

/** The constructor {@link hostDecoder} last found, and the decoder it made, if any. */
let foundConstructor: unknown;
let foundDecoder: HostDecoder | undefined;

/**
 * The host's strict UTF-8 decoder, or `undefined` where the host has none. The library's one use
 * of an API beyond ECMAScript: the WHATWG Encoding Standard's `TextDecoder`, which Node, Deno,
 * Bun, browsers and workers all provide, and which no ECMAScript engine need. It is declared here
 * as far as it is used, since the library's type configuration takes no DOM lib, and looked for
 * on `globalThis` at each call, so a host without one decodes by the library's own scan.
 *
 * `fatal` refuses what Unicode's Table 3-7 refuses, as the scan does, and `ignoreBOM` keeps a
 * byte order mark, as the scan does.
 */
function hostDecoder(): HostDecoder | undefined {
  const found = (globalThis as { readonly TextDecoder?: unknown }).TextDecoder;
  if (found !== foundConstructor) {
    foundConstructor = found;
    foundDecoder = undefined;
    if (typeof found === 'function') {
      try {
        foundDecoder = new (found as HostDecoderConstructor)('utf-8', {
          fatal: true,
          ignoreBOM: true,
        });
      } catch {
        // A host whose decoder takes no such options decodes by the scan.
      }
    }
  }
  return foundDecoder;
}

/**
 * The text of a checked range, or the refusal of its first sequence that is not UTF-8. The
 * host's decoder reads it where there is one; where it refuses, or cannot read the bytes, as a
 * view of shared memory, the library's scan reads them, which alone names why and where.
 */
function decode(octets: Uint8Array, from: number, to: number): string | Utf8Refusal {
  const host = hostDecoder();
  if (host !== undefined) {
    try {
      return host.decode(octets.subarray(from, to));
    } catch {
      // The scan below answers: the refusal, or the text where the host could not read it.
    }
  }
  return scan(octets, from, to);
}

/** The text of a checked range by the library's own scan, or the refusal of its first fault. */
function scan(octets: Uint8Array, from: number, to: number): string | Utf8Refusal {
  const units = new Uint16Array(to - from);
  let length = 0;
  for (let i = from; i < to;) {
    const lead = octets[i] ?? 0;
    if (lead < 0x80) {
      units[length++] = lead;
      i++;
      continue;
    }
    const sequence = sequenceAt(octets, i, to);
    if (sequence < 0) return refusalOf(sequence, i);
    const codePoint = sequence >>> 3;
    if (codePoint > 0xffff) {
      units[length++] = 0xd800 + ((codePoint - 0x10000) >> 10);
      units[length++] = 0xdc00 + ((codePoint - 0x10000) & 0x3ff);
    } else {
      units[length++] = codePoint;
    }
    i += sequence & 7;
  }
  let text = '';
  for (let at = 0; at < length; at += CHUNK) {
    text += String.fromCharCode.apply(
      null,
      units.subarray(at, Math.min(at + CHUNK, length)) as unknown as number[],
    );
  }
  return text;
}

/**
 * The UTF-8 encoding of `text`, or of `text` from `from` to `to`. An unpaired surrogate, which
 * UTF-8 cannot encode, is written as U+FFFD, as `TextEncoder` writes it, so the result is always
 * `utf8Length(text, from, to)` bytes long. To refuse an unpaired surrogate instead, ask
 * `loneSurrogateIndex` first.
 *
 * @throws TypeError if `text` is not a string
 * @throws RangeError if `from` and `to` are not a range of the text
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function encodeUtf8(
  text: string,
  from = 0,
  to: number = text.length,
): Uint8Array<ArrayBuffer> {
  checkString(text, from, to);
  const octets = new Uint8Array(utf8Count(text, from, to));
  let at = 0;
  for (let i = from; i < to; i++) {
    let codePoint = text.charCodeAt(i);
    if (codePoint < 0x80) {
      octets[at++] = codePoint;
      continue;
    }
    if (isPairAt(text, i, to)) {
      codePoint = pair(codePoint, text.charCodeAt(i + 1));
      i++;
    } else if (isSurrogate(codePoint)) {
      codePoint = 0xfffd;
    }
    at = write(octets, at, codePoint);
  }
  return octets;
}

/** Writes the UTF-8 of one code point above U+007F at `at`, and returns the index after it. */
function write(octets: Uint8Array, at: number, codePoint: number): number {
  if (codePoint < 0x800) {
    octets[at] = 0xc0 | (codePoint >> 6);
    octets[at + 1] = 0x80 | (codePoint & 0x3f);
    return at + 2;
  }
  if (codePoint < 0x10000) {
    octets[at] = 0xe0 | (codePoint >> 12);
    octets[at + 1] = 0x80 | ((codePoint >> 6) & 0x3f);
    octets[at + 2] = 0x80 | (codePoint & 0x3f);
    return at + 3;
  }
  octets[at] = 0xf0 | (codePoint >> 18);
  octets[at + 1] = 0x80 | ((codePoint >> 12) & 0x3f);
  octets[at + 2] = 0x80 | ((codePoint >> 6) & 0x3f);
  octets[at + 3] = 0x80 | (codePoint & 0x3f);
  return at + 4;
}

function describe({ reason, index, length }: Utf8Refusal, octets?: Uint8Array): string {
  const lead = octets?.[index];
  if (lead === undefined) {
    return reason === 'INVALID_START'
      ? `the byte at index ${String(index)} begins no sequence`
      : reason === 'TRUNCATED'
        ? `the bytes end inside the sequence at index ${String(index)}`
        : `the sequence at index ${String(index)} is not continued at ${String(index + length)}`;
  }
  const at = `${hexByte(lead)} at index ${String(index)}`;
  switch (reason) {
    case 'INVALID_START':
      if (lead < 0xc0) return `${at} continues a sequence, and none begins before it`;
      if (lead < 0xc2) return `${at} can begin only an overlong form`;
      if (lead < 0xf8) return `${at} can begin only a value past U+10FFFF`;
      return `${at} is never in UTF-8`;
    case 'TRUNCATED':
      return `${at} begins a sequence the bytes end inside`;
    case 'INVALID_CONTINUATION': {
      const next = octets?.[index + length] ?? 0;
      if (length === 1 && (next & 0xc0) === 0x80) {
        if (lead === 0xed) return `${at} begins a surrogate code point`;
        if (lead === 0xf4) return `${at} begins a value past U+10FFFF`;
        return `${at} begins an overlong form`;
      }
      const where = `${hexByte(next)} at index ${String(index + length)}`;
      return `${at} begins a sequence that ${where} does not continue`;
    }
  }
}

function hexByte(octet: number): string {
  return `0x${octet.toString(16).toUpperCase().padStart(2, '0')}`;
}
