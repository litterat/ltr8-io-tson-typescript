/**
 * RFC 3492's Punycode with IDNA's parameters (section 5): the bootstring encoding an A-label
 * carries its U-label in. Pure arithmetic over code points, with no table. Neither direction
 * applies IDNA's rules -- `xn--`, validity, case -- which are a host name's. Basic code points
 * are copied as given, so a caller folds case before decoding.
 *
 * Both directions answer `undefined` and throw nothing where the arithmetic overflows (RFC 3492
 * section 6.4) or the input is not Punycode. The arithmetic is held to 31 bits, the integer a port
 * with a signed 32-bit `int` computes in, so that the same labels overflow in every port.
 */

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

/**
 * The text `encoded` decodes to, or `undefined` where it is not Punycode: a non-basic code point
 * before the last delimiter, a character that is not a digit after it, a truncated integer, or
 * overflow. `encoded` is the part of an A-label after its `xn--` prefix, and the answer the
 * U-label. Given the whole A-label it decodes the prefix as basic code points like any other, so
 * `xn--bcher-kva` answers `xn--b`, U+00CA, `cher`: defined, and another text. Text with no
 * delimiter is read as digits alone, so `abc` decodes to U+0082 U+0081 U+0080.
 *
 * @throws TypeError if `encoded` is not a string
 */
export function decodePunycode(encoded: string): string | undefined {
  requireString(encoded, 'encoded');
  const delimiter = encoded.lastIndexOf('-');
  const result: number[] = [];
  for (let i = 0; i < Math.max(delimiter, 0); i++) {
    const code = encoded.charCodeAt(i);
    if (code >= 0x80) return undefined;
    result.push(code);
  }
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  for (let read = delimiter > 0 ? delimiter + 1 : 0; read < encoded.length;) {
    const oldI = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (read >= encoded.length) return undefined;
      const value = digitValue(encoded.charCodeAt(read));
      read += 1;
      if (value < 0 || value > Math.floor((MAX_INT - i) / w)) return undefined;
      i += value * w;
      const t = threshold(k, bias);
      if (value < t) break;
      if (w > Math.floor(MAX_INT / (BASE - t))) return undefined;
      w *= BASE - t;
    }
    const length = result.length;
    bias = adapt(i - oldI, length + 1, oldI === 0);
    if (Math.floor(i / (length + 1)) > MAX_INT - n) return undefined;
    n += Math.floor(i / (length + 1));
    i %= length + 1;
    if (n > MAX_CODE_POINT || (n >= 0xd800 && n <= 0xdfff)) return undefined;
    result.splice(i, 0, n);
    i += 1;
  }
  let text = '';
  for (let start = 0; start < result.length; start += 4096) {
    text += String.fromCodePoint(...result.slice(start, start + 4096));
  }
  return text;
}
