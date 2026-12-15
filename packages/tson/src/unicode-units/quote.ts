import {
  checkCodePoint,
  checkRange,
  isHighSurrogate,
  isLowSurrogate,
  pair,
  replacedSequenceAt,
} from './sequences.js';

/**
 * The most code points {@link quote} writes; `...` stands for any that follow.
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export const QUOTE_BOUND = 40;

/**
 * The invisible ranges {@link quote} escapes, as first and last code points. The set is frozen:
 * it is tied to no Unicode version, never extended, and never compared with the runtime's data,
 * so every runtime and every version of every port quotes alike. It holds the format characters
 * and the other default-ignorable characters (the Hangul fillers, the variation selectors, the
 * combining grapheme joiner, the Khmer inherent vowels) Unicode had assigned when it was fixed,
 * and the blocks Unicode reserves for default-ignorable code points not yet assigned (U+2065,
 * U+FFF0 to U+FFF8, and U+E0000 to U+E0FFF), where a later one would go. An invisible character
 * assigned outside them is written as itself.
 */
const INVISIBLE_RANGES: readonly (readonly [number, number])[] = [
  [0x00ad, 0x00ad],
  [0x034f, 0x034f],
  [0x0600, 0x0605],
  [0x061c, 0x061c],
  [0x06dd, 0x06dd],
  [0x070f, 0x070f],
  [0x0890, 0x0891],
  [0x08e2, 0x08e2],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x206f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0xfff0, 0xfffb],
  [0x110bd, 0x110bd],
  [0x110cd, 0x110cd],
  [0x13430, 0x1343f],
  [0x1bca0, 0x1bca3],
  [0x1d173, 0x1d17a],
  [0xe0000, 0xe0fff],
];

/**
 * Untrusted text quoted for an error message or a log line, so that it can be shown safely
 * whatever it holds. The result is in double quotes and holds at most the first 40 code points,
 * then `...` where more follow, so a megabyte of input is not a megabyte of message. Escaped, so
 * that none reaches a log as written and the quotation reads back unambiguously:
 *
 * - `"` and `\`;
 * - U+0000 to U+001F and U+007F to U+009F, the controls;
 * - U+2028 and U+2029, the line and paragraph separators;
 * - U+D800 to U+DFFF, every surrogate, which a well-formed string holds only in pairs, so an
 *   unpaired one;
 * - U+00AD, U+034F, U+0600 to U+0605, U+061C, U+06DD, U+070F, U+0890 to U+0891, U+08E2,
 *   U+115F to U+1160, U+17B4 to U+17B5, U+180B to U+180F, U+200B to U+200F, U+202A to U+202E,
 *   U+2060 to U+206F, U+3164, U+FE00 to U+FE0F, U+FEFF, U+FFA0, U+FFF0 to U+FFFB, U+110BD,
 *   U+110CD, U+13430 to U+1343F, U+1BCA0 to U+1BCA3, U+1D173 to U+1D17A and U+E0000 to
 *   U+E0FFF: the invisible characters, the format characters and the other default-ignorable
 *   ones, and the blocks reserved for more of them.
 *
 * The set is frozen, and the same on every runtime: nothing here asks the runtime's Unicode data.
 *
 * An escape is `\uXXXX` with four upper-case hexadecimal digits, or `\u{XXXXX}` above U+FFFF.
 * Every other character is written as it is.
 *
 * The quotation is a contract between ports: every port of this library quotes a text alike at
 * the same version, and the library's shared conformance cases hold each to it. A minor release
 * may change it, and the cases change with it.
 *
 * A string is quoted from `from` to `to`, in UTF-16 code units; a surrogate pair counts as one
 * code point, and the bound never splits one. A `Uint8Array` is quoted from `from` to `to`, in
 * bytes, as the text its UTF-8 encodes: each well-formed sequence is its code point, and each
 * maximal subpart that is not UTF-8 is one U+FFFD, written as itself and counting as one code
 * point toward the bound. The quotation of bytes is so the quotation of what a replacing decoder
 * such as `TextDecoder` makes of them.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the text
 */
export function quote(text: string | Uint8Array, from = 0, to: number = text.length): string {
  checkRange(text, from, to);
  let out = '"';
  let i = from;
  for (let n = 0; n < QUOTE_BOUND && i < to; n++) {
    let codePoint: number;
    if (typeof text === 'string') {
      const unit = text.charCodeAt(i);
      const next = i + 1 < to ? text.charCodeAt(i + 1) : 0;
      codePoint = isHighSurrogate(unit) && isLowSurrogate(next) ? pair(unit, next) : unit;
      i += codePoint > 0xffff ? 2 : 1;
    } else {
      const sequence = replacedSequenceAt(text, i, to);
      codePoint = sequence >>> 3;
      i += sequence & 7;
    }
    out += isEscaped(codePoint) ? escape(codePoint) : String.fromCodePoint(codePoint);
  }
  return i < to ? `${out}..."` : `${out}"`;
}

/**
 * `codePoint` written as `U+` and at least four upper-case hexadecimal digits: `U+0041`,
 * `U+1F600`. A surrogate is written as any other code point is.
 *
 * @throws RangeError if `codePoint` is not an integer from 0 to U+10FFFF
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function codePointName(codePoint: number): string {
  checkCodePoint(codePoint);
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

function isEscaped(codePoint: number): boolean {
  if (codePoint <= 0x9f) {
    return codePoint < 0x20 || codePoint >= 0x7f || codePoint === 0x22 || codePoint === 0x5c;
  }
  if (codePoint === 0x2028 || codePoint === 0x2029) return true;
  if (codePoint >= 0xd800 && codePoint <= 0xdfff) return true;
  for (const [first, last] of INVISIBLE_RANGES) {
    if (codePoint < first) return false;
    if (codePoint <= last) return true;
  }
  return false;
}

function escape(codePoint: number): string {
  const hex = codePoint.toString(16).toUpperCase();
  return codePoint > 0xffff ? `\\u{${hex}}` : `\\u${hex.padStart(4, '0')}`;
}
