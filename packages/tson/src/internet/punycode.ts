/**
 * RFC 3492's Punycode with IDNA's parameters (section 5): the bootstring encoding an A-label
 * carries its U-label in. Pure arithmetic over code points, with no table. Neither direction
 * applies IDNA's rules -- `xn--`, validity, case -- which are a host name's. Basic code points
 * are copied as given, so a caller folds case before decoding.
 *
 * A text that is no Punycode is refused with a reason and an index, as every format of the
 * library is, and the encoder answers `undefined` where its arithmetic overflows (RFC 3492
 * section 6.4). The arithmetic is held to 2^31 - 1, the integer a port with a signed 32-bit `int`
 * computes in, so that the same texts overflow in every port, and a code point decoded past
 * U+10FFFF, or a surrogate, is refused, no text holding one.
 */

import { PunycodeSyntaxError, type PunycodeSyntaxRefusal } from './errors.js';
import { requireString } from './quote.js';

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;
const MAX_INT = 0x7fffffff;
const MAX_CODE_POINT = 0x10ffff;

/** RFC 3492 §6.1's bias adaptation. */
function adapt(deltaIn: number, numPoints: number, first: boolean): number {
  let delta = Math.floor(first ? deltaIn / DAMP : deltaIn / 2);
  delta += Math.floor(delta / numPoints);
  let k = 0;
  while (delta > ((BASE - T_MIN) * T_MAX) / 2) {
    delta = Math.floor(delta / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * delta) / (delta + SKEW));
}

function digit(d: number): string {
  return String.fromCharCode(d < 26 ? 0x61 + d : 0x30 + d - 26);
}

function digitValue(code: number): number {
  if (code >= 0x61 && code <= 0x7a) return code - 0x61;
  if (code >= 0x41 && code <= 0x5a) return code - 0x41;
  if (code >= 0x30 && code <= 0x39) return code - 0x30 + 26;
  return -1;
}

function threshold(k: number, bias: number): number {
  if (k <= bias) return T_MIN;
  return Math.min(k - bias, T_MAX);
}

/**
 * `text`'s Punycode (RFC 3492, with section 5's parameters), or `undefined` where the arithmetic
 * overflows (section 6.4): given a U-label, the part of its A-label after the `xn--` prefix,
 * which the caller adds. Basic code points are copied as given, in whatever case, and `text` is
 * encoded whole, so an `xn--` in it is encoded as four more basic code points.
 *
 * Text all ASCII encodes to itself and the delimiter, `abc` to `abc-`, as RFC 3492 section 6.3
 * has it. That is no A-label's rest: an A-label is the form of a U-label, which holds a character
 * beyond ASCII (RFC 5890 section 2.3.2.1), so a caller encodes only a label that does.
 *
 * @throws TypeError if `text` is not a string
 */
export function encodePunycode(text: string): string | undefined {
  requireString(text);
  const input = Array.from(text, (c) => c.codePointAt(0) ?? 0);
  let output = '';
  for (const codePoint of input) {
    if (codePoint < 0x80) output += String.fromCharCode(codePoint);
  }
  const basic = output.length;
  let handled = basic;
  if (basic > 0) output += '-';
  let n = INITIAL_N;
  let delta = 0;
  let bias = INITIAL_BIAS;
  while (handled < input.length) {
    let m = MAX_INT;
    for (const codePoint of input) {
      if (codePoint >= n && codePoint < m) m = codePoint;
    }
    if ((m - n) * (handled + 1) > MAX_INT - delta) return undefined;
    delta += (m - n) * (handled + 1);
    n = m;
    for (const codePoint of input) {
      if (codePoint < n) {
        delta += 1;
        if (delta > MAX_INT) return undefined;
      }
      if (codePoint === n) {
        let q = delta;
        for (let k = BASE; ; k += BASE) {
          const t = threshold(k, bias);
          if (q < t) break;
          output += digit(t + ((q - t) % (BASE - t)));
          q = Math.floor((q - t) / (BASE - t));
        }
        output += digit(q);
        bias = adapt(delta, handled + 1, handled === basic);
        delta = 0;
        handled += 1;
      }
    }
    delta += 1;
    n += 1;
  }
  return output;
}

/** What a decoding answers: the code points decoded, or why and where the text is refused. */
type Decoded = { readonly codePoints: readonly number[] } | PunycodeSyntaxRefusal;

/**
 * RFC 3492 section 6.2's decoding, read from the left: the basic code points before the last
 * `-`, where it is not the first character, then each integer's digits. Every index is in UTF-16
 * units.
 */
function scan(encoded: string): Decoded {
  const delimiter = encoded.lastIndexOf('-');
  const result: number[] = [];
  for (let i = 0; i < Math.max(delimiter, 0); i++) {
    const code = encoded.charCodeAt(i);
    if (code >= 0x80) return { reason: 'NOT_BASIC', index: i };
    result.push(code);
  }
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  for (let read = delimiter > 0 ? delimiter + 1 : 0; read < encoded.length;) {
    const first = read;
    const oldI = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (read >= encoded.length) return { reason: 'TRUNCATED', index: encoded.length };
      const value = digitValue(encoded.charCodeAt(read));
      if (value < 0) return { reason: 'DIGIT', index: read };
      read += 1;
      if (value > Math.floor((MAX_INT - i) / w)) return { reason: 'OVERFLOW', index: first };
      i += value * w;
      const t = threshold(k, bias);
      if (value < t) break;
      if (w > Math.floor(MAX_INT / (BASE - t))) return { reason: 'OVERFLOW', index: first };
      w *= BASE - t;
    }
    const length = result.length;
    bias = adapt(i - oldI, length + 1, oldI === 0);
    if (Math.floor(i / (length + 1)) > MAX_INT - n) return { reason: 'OVERFLOW', index: first };
    n += Math.floor(i / (length + 1));
    i %= length + 1;
    if (n > MAX_CODE_POINT || (n >= 0xd800 && n <= 0xdfff)) {
      return { reason: 'CODE_POINT', index: first };
    }
    result.splice(i, 0, n);
    i += 1;
  }
  return { codePoints: result };
}

function textOf(codePoints: readonly number[]): string {
  let text = '';
  for (let start = 0; start < codePoints.length; start += 4096) {
    text += String.fromCodePoint(...codePoints.slice(start, start + 4096));
  }
  return text;
}

/**
 * Reads Punycode: the part of an A-label after its `xn--` prefix, decoded to the U-label it
 * carries. Basic code points are copied as given, in whatever case, and the digits are read in
 * either. Given the whole A-label it decodes the prefix as basic code points like any other, so
 * `xn--bcher-kva` reads to `xn--b`, U+00CA, `cher`: another text. Text with no delimiter is read
 * as digits alone, so `abc` reads to U+0082 U+0081 U+0080, and a text whose only `-` is its first
 * reads it as a digit. Nothing of IDNA2008 is judged of the text read, which is a host name's.
 *
 * @returns the text decoded
 * @throws PunycodeSyntaxError if `encoded` is not Punycode
 * @throws TypeError if `encoded` is not a string
 */
export function parsePunycode(encoded: string): string {
  requireString(encoded, 'encoded');
  const decoded = scan(encoded);
  if ('reason' in decoded) {
    throw new PunycodeSyntaxError(decoded.reason, decoded.index, encoded);
  }
  return textOf(decoded.codePoints);
}

/**
 * The text `encoded` decodes to as {@link parsePunycode} reads it, or `undefined` where it is not
 * Punycode; throws nothing but for what is no string.
 *
 * @throws TypeError if `encoded` is not a string
 */
export function decodePunycode(encoded: string): string | undefined {
  requireString(encoded, 'encoded');
  const decoded = scan(encoded);
  return 'reason' in decoded ? undefined : textOf(decoded.codePoints);
}

/**
 * Why and where {@link parsePunycode} would refuse `encoded`, as data and without an error made,
 * or `undefined` where it would return the text. The answer is frozen, and is what the
 * `PunycodeSyntaxError` of {@link parsePunycode} states: the same reason and index.
 *
 * @throws TypeError if `encoded` is not a string
 */
export function punycodeRefusal(encoded: string): PunycodeSyntaxRefusal | undefined {
  requireString(encoded, 'encoded');
  const decoded = scan(encoded);
  return 'reason' in decoded ? Object.freeze(decoded) : undefined;
}
