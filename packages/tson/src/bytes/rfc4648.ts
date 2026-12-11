import type { BytesSyntaxReason } from './errors.js';

/**
 * The four base encodings of RFC 4648, each a way of writing octets as ASCII text:
 *
 * - `BASE64` (section 4): `A`-`Z`, `a`-`z`, `0`-`9`, `+` and `/`. The text is a whole number of
 *   4-character quanta, the last of them four characters of the alphabet, three and `=`, or two
 *   and `==`, and nothing follows the padding.
 * - `BASE64URL` (section 5): base64 with `-` and `_` in place of `+` and `/`, which it refuses,
 *   read and written as `BASE64` is, padding included.
 * - `BASE32` (section 6): `A`-`Z` and `2`-`7`, upper case only. The text is a whole number of
 *   8-character quanta, and the run of `=` that ends it is 0, 1, 3, 4 or 6 long; a `=` anywhere
 *   before that run is a character outside the alphabet.
 * - `BASE16` (section 8): `0`-`9` with `A`-`F` or `a`-`f`, in either case, mixed included,
 *   written in lower case. The text has an even length and no padding.
 *
 * Every encoding reads its alphabet and nothing else: a space, a tab, a line break, a character
 * beyond ASCII and a character of another alphabet are refused. The bits of a final character
 * beyond the last whole octet are ignored, which the RFC lets a reader do, so `TR==` reads as the
 * one octet `TQ==` names.
 */
export type BytesEncoding = 'BASE64' | 'BASE64URL' | 'BASE32' | 'BASE16';

/** The four encodings, in the order RFC 4648 defines them. */
export const BYTES_ENCODINGS: readonly BytesEncoding[] = Object.freeze([
  'BASE64',
  'BASE64URL',
  'BASE32',
  'BASE16',
]);

/** The characters of one quantum, which every text's length is a multiple of. */
export const QUANTUM: Readonly<Record<BytesEncoding, number>> = Object.freeze({
  BASE64: 4,
  BASE64URL: 4,
  BASE32: 8,
  BASE16: 2,
});

/** Each encoding as a message names it. */
export const LABEL: Readonly<Record<BytesEncoding, string>> = Object.freeze({
  BASE64: 'base64',
  BASE64URL: 'base64url',
  BASE32: 'base32',
  BASE16: 'base16',
});

/** Why and where a text is refused: what a `BytesSyntaxError` is made from. */
export interface Refusal {
  readonly reason: BytesSyntaxReason;
  /** The index the reason names, in UTF-16 units; absent for `LENGTH`, which names none. */
  readonly index?: number;
}

const WRONG_LENGTH: Refusal = Object.freeze({ reason: 'LENGTH' });

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE16 = '0123456789abcdef';

/** Each ASCII character's value in an alphabet, or -1; a character beyond ASCII is in none. */
const BASE64_VALUES = valuesOf(BASE64);
const BASE64URL_VALUES = valuesOf(BASE64URL);
const BASE32_VALUES = valuesOf(BASE32);
const BASE16_VALUES = base16Values();

/** Each alphabet's characters as UTF-16 units, by value: what a text is written from. */
const BASE64_UNITS = unitsOf(BASE64);
const BASE64URL_UNITS = unitsOf(BASE64URL);
const BASE32_UNITS = unitsOf(BASE32);
const BASE16_UNITS = unitsOf(BASE16);

/**
 * The octets base32's final quantum lacks, by the length of the run of padding that ends it; -1
 * where RFC 4648 has no quantum ending in that many `=`.
 */
const BASE32_SHORTFALL: readonly number[] = Object.freeze([0, 1, -1, 2, 3, -1, 4, -1]);

const PAD = 0x3d;

/**
 * The octets written per piece of text. A piece is made by one call that takes its characters as
 * arguments, and a host admits only so many: 6,000 octets are at most 12,000 characters, far
 * below the fewest any host admits. A multiple of 3 and of 5, so that only the last piece ends
 * in a partial quantum of base64 or of base32.
 */
const PIECE = 6000;

function unitsOf(alphabet: string): Uint8Array {
  return Uint8Array.from(alphabet, (character) => character.charCodeAt(0));
}

function valuesOf(alphabet: string): Int8Array {
  const values = new Int8Array(128).fill(-1);
  for (let i = 0; i < alphabet.length; i++) {
    values[alphabet.charCodeAt(i)] = i;
  }
  return values;
}

function base16Values(): Int8Array {
  const values = valuesOf(BASE16);
  for (let i = 0; i < 6; i++) {
    values[0x41 + i] = 10 + i;
  }
  return values;
}

/**
 * The octets a valid text holds, known from its length and its padding alone, or -1 where its
 * length, or base32's run of padding, already refuses it. A parser judges the count, and sizes
 * the array, before a character is scanned.
 */
export function count(encoding: BytesEncoding, text: string): number {
  const length = text.length;
  if (length % QUANTUM[encoding] !== 0) {
    return -1;
  }
  switch (encoding) {
    case 'BASE64':
    case 'BASE64URL':
      if (length === 0 || text.charCodeAt(length - 1) !== PAD) {
        return (length / 4) * 3;
      }
      return (length / 4) * 3 - (text.charCodeAt(length - 2) !== PAD ? 1 : 2);
    case 'BASE32': {
      const shortfall = BASE32_SHORTFALL[padding(text)] ?? -1;
      return shortfall < 0 ? -1 : (length / 8) * 5 - shortfall;
    }
    case 'BASE16':
      return length / 2;
  }
}

/**
 * Judges every character of the text, writing its octets to `octets` where that is given: the
 * refusal, or `undefined` where the text is of the encoding. `octets` holds at least
 * {@link count} octets, and is written from its start.
 */
export function scan(
  encoding: BytesEncoding,
  text: string,
  octets: Uint8Array | undefined,
): Refusal | undefined {
  const quantum = QUANTUM[encoding];
  const units = text.length % quantum === 0;
  const refusal = units ? characters(encoding, text, octets) : WRONG_LENGTH;
  if (refusal === undefined) {
    return undefined;
  }
  // A length counts code points, and is judged before any character. A text of the encoding is
  // ASCII, where a unit is a code point, so only a refused text is counted again.
  if (codePoints(text) % quantum !== 0) {
    return WRONG_LENGTH;
  }
  // Fewer code points than units: a character beyond ASCII, which the scan stops at or before.
  return units ? refusal : characters(encoding, text, undefined);
}

function characters(
  encoding: BytesEncoding,
  text: string,
  octets: Uint8Array | undefined,
): Refusal | undefined {
  switch (encoding) {
    case 'BASE64':
      return base64(BASE64_VALUES, text, octets);
    case 'BASE64URL':
      return base64(BASE64URL_VALUES, text, octets);
    case 'BASE32':
      return base32(text, octets);
    case 'BASE16':
      return base16(text, octets);
  }
}

/** The text's length in code points: a surrogate pair is one, and a lone surrogate one. */
export function codePoints(text: string): number {
  let count = text.length;
  for (let i = 0; i + 1 < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        count -= 1;
        i += 1;
      }
    }
  }
  return count;
}

/**
 * From the left, a quantum at a time. A `=` ends the text's data: after two characters of a
 * quantum it must be followed by a second, after three it stands alone, and after none or one it
 * is refused, since a quantum of one character holds six bits, short of an octet.
 */
function base64(
  values: Int8Array,
  text: string,
  octets: Uint8Array | undefined,
): Refusal | undefined {
  const to = text.length;
  let bits = 0;
  let held = 0;
  let at = 0;
  for (let i = 0; i < to; i++) {
    const unit = text.charCodeAt(i);
    const value = unit < 128 ? (values[unit] ?? -1) : -1;
    if (value >= 0) {
      bits = (bits << 6) | value;
      held += 1;
      if (held === 4) {
        if (octets !== undefined) {
          octets[at] = bits >> 16;
          octets[at + 1] = bits >> 8;
          octets[at + 2] = bits;
        }
        at += 3;
        held = 0;
        bits = 0;
      }
      continue;
    }
    if (unit !== PAD) {
      return { reason: 'CHARACTER', index: i };
    }
    let end: number;
    if (held === 3) {
      end = i + 1;
      if (octets !== undefined) {
        octets[at] = bits >> 10;
        octets[at + 1] = bits >> 2;
      }
    } else if (held === 2 && text.charCodeAt(i + 1) === PAD) {
      end = i + 2;
      if (octets !== undefined) {
        octets[at] = bits >> 4;
      }
    } else {
      return { reason: 'PADDING', index: i };
    }
    return end === to ? undefined : { reason: 'TRAILING', index: end };
  }
  return undefined;
}

/** The run of padding that ends the text first, then its characters from the left. */
function base32(text: string, octets: Uint8Array | undefined): Refusal | undefined {
  const pads = padding(text);
  if ((BASE32_SHORTFALL[pads] ?? -1) < 0) {
    return { reason: 'PADDING', index: text.length - pads };
  }
  const end = text.length - pads;
  let bits = 0;
  let held = 0;
  let at = 0;
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    const value = unit < 128 ? (BASE32_VALUES[unit] ?? -1) : -1;
    if (value < 0) {
      return { reason: 'CHARACTER', index: i };
    }
    bits = (bits << 5) | value;
    held += 5;
    if (held >= 8) {
      held -= 8;
      if (octets !== undefined) {
        octets[at] = bits >> held;
      }
      at += 1;
      bits &= (1 << held) - 1;
    }
  }
  return undefined;
}

/** An octet at a time, its two characters judged together. */
function base16(text: string, octets: Uint8Array | undefined): Refusal | undefined {
  const to = text.length;
  for (let i = 0, at = 0; i < to; i += 2, at++) {
    const first = text.charCodeAt(i);
    const second = text.charCodeAt(i + 1);
    const high = first < 128 ? (BASE16_VALUES[first] ?? -1) : -1;
    const low = second < 128 ? (BASE16_VALUES[second] ?? -1) : -1;
    if ((high | low) < 0) {
      return { reason: 'CHARACTER', index: high < 0 ? i : i + 1 };
    }
    if (octets !== undefined) {
      octets[at] = (high << 4) | low;
    }
  }
  return undefined;
}

/** The length of the run of `=` that ends the text. */
function padding(text: string): number {
  let end = text.length;
  while (end > 0 && text.charCodeAt(end - 1) === PAD) {
    end--;
  }
  return text.length - end;
}

/**
 * The text of `octets`: padded where the encoding has padding, base32 in upper case and base16
 * in lower case.
 */
export function write(encoding: BytesEncoding, octets: Uint8Array): string {
  if (octets.length <= PIECE) {
    return piece(encoding, octets, 0, octets.length);
  }
  const pieces: string[] = [];
  for (let from = 0; from < octets.length; from += PIECE) {
    pieces.push(piece(encoding, octets, from, Math.min(from + PIECE, octets.length)));
  }
  return pieces.join('');
}

/**
 * The text of the octets over `[from, to)`, its characters gathered as numbers and made a string
 * at once: a string grown a character at a time is far slower to build once it is long.
 */
function piece(encoding: BytesEncoding, octets: Uint8Array, from: number, to: number): string {
  switch (encoding) {
    case 'BASE64':
      return String.fromCharCode.apply(null, base64Units(BASE64_UNITS, octets, from, to));
    case 'BASE64URL':
      return String.fromCharCode.apply(null, base64Units(BASE64URL_UNITS, octets, from, to));
    case 'BASE32':
      return String.fromCharCode.apply(null, base32Units(octets, from, to));
    case 'BASE16':
      return String.fromCharCode.apply(null, base16Units(octets, from, to));
  }
}

function base64Units(alphabet: Uint8Array, octets: Uint8Array, from: number, to: number): number[] {
  const units = new Array<number>(Math.ceil((to - from) / 3) * 4);
  let at = 0;
  let i = from;
  for (; i + 3 <= to; i += 3) {
    const bits = ((octets[i] ?? 0) << 16) | ((octets[i + 1] ?? 0) << 8) | (octets[i + 2] ?? 0);
    units[at] = alphabet[bits >> 18] ?? 0;
    units[at + 1] = alphabet[(bits >> 12) & 0x3f] ?? 0;
    units[at + 2] = alphabet[(bits >> 6) & 0x3f] ?? 0;
    units[at + 3] = alphabet[bits & 0x3f] ?? 0;
    at += 4;
  }
  if (to - i === 2) {
    const bits = ((octets[i] ?? 0) << 8) | (octets[i + 1] ?? 0);
    units[at] = alphabet[bits >> 10] ?? 0;
    units[at + 1] = alphabet[(bits >> 4) & 0x3f] ?? 0;
    units[at + 2] = alphabet[(bits << 2) & 0x3f] ?? 0;
    units[at + 3] = PAD;
  } else if (to - i === 1) {
    const bits = octets[i] ?? 0;
    units[at] = alphabet[bits >> 2] ?? 0;
    units[at + 1] = alphabet[(bits << 4) & 0x3f] ?? 0;
    units[at + 2] = PAD;
    units[at + 3] = PAD;
  }
  return units;
}

function base32Units(octets: Uint8Array, from: number, to: number): number[] {
  const units = new Array<number>(Math.ceil((to - from) / 5) * 8);
  let at = 0;
  let bits = 0;
  let held = 0;
  for (let i = from; i < to; i++) {
    bits = (bits << 8) | (octets[i] ?? 0);
    held += 8;
    while (held >= 5) {
      held -= 5;
      units[at] = BASE32_UNITS[(bits >> held) & 0x1f] ?? 0;
      at += 1;
    }
    bits &= (1 << held) - 1;
  }
  if (held > 0) {
    units[at] = BASE32_UNITS[(bits << (5 - held)) & 0x1f] ?? 0;
    at += 1;
  }
  return units.fill(PAD, at);
}

function base16Units(octets: Uint8Array, from: number, to: number): number[] {
  const units = new Array<number>((to - from) * 2);
  for (let i = from, at = 0; i < to; i++, at += 2) {
    const octet = octets[i] ?? 0;
    units[at] = BASE16_UNITS[octet >> 4] ?? 0;
    units[at + 1] = BASE16_UNITS[octet & 0xf] ?? 0;
  }
  return units;
}
