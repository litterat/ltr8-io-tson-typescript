/**
 * The EUI-48 and EUI-64 text forms, as functions between text and octets: six or eight pairs of
 * hexadecimal digits, the first the first octet. RFC 9542 section 1.1 writes each octet as two
 * hexadecimal digits and separates successive octets by a hyphen, for both widths, and that is
 * the text written here, its digits in upper case; `:` is read in the hyphen's place, though the
 * RFC does not write it, and a digit is read in either case. The text keeps one separator
 * throughout, the two being alternatives and not a character class, so a mixed spelling
 * (`AA-BB:CC-DD:EE-FF`) is not an address. A text of one width is not an address of the other.
 */

import { MacAddressSyntaxError, type MacAddressSyntaxRefusal } from './errors.js';
import { requireString } from './quote.js';

/** A digit of another script, a fullwidth one among them, is no digit here. */
function hexDigit(unit: number): number {
  if (unit >= 0x30 && unit <= 0x39) return unit - 0x30;
  if (unit >= 0x61 && unit <= 0x66) return unit - 0x61 + 10;
  if (unit >= 0x41 && unit <= 0x46) return unit - 0x41 + 10;
  return -1;
}

/**
 * Each character up to the form's length is judged before the length, so that a refusal names the
 * same index in every port, whose strings count a character outside ASCII in units of their own.
 */
function scan(
  text: string,
  octets: 6 | 8,
  out: Uint8Array | undefined,
): MacAddressSyntaxRefusal | undefined {
  const length = octets * 3 - 1;
  const end = Math.min(text.length, length);
  let separator = 0;
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (i % 3 === 2) {
      if (i === 2 ? unit !== 0x3a && unit !== 0x2d : unit !== separator) {
        return { reason: 'SEPARATOR', index: i };
      }
      separator = unit;
      continue;
    }
    const digit = hexDigit(unit);
    if (digit < 0) return { reason: 'DIGIT', index: i };
    if (out !== undefined) {
      const at = (i - (i % 3)) / 3;
      out[at] = i % 3 === 0 ? digit << 4 : (out[at] ?? 0) | digit;
    }
  }
  return text.length === length ? undefined : { reason: 'LENGTH', index: end };
}

function parse(text: string, octets: 6 | 8): Uint8Array {
  requireString(text);
  const out = new Uint8Array(octets);
  const refused = scan(text, octets, out);
  if (refused !== undefined) {
    throw new MacAddressSyntaxError(refused.reason, refused.index, octets, text);
  }
  return out;
}

function tryParse(text: string, octets: 6 | 8): Uint8Array | undefined {
  if (typeof text !== 'string') return undefined;
  const out = new Uint8Array(octets);
  return scan(text, octets, out) === undefined ? out : undefined;
}

/** The scan's refusal of `text` as an address of `octets` octets, frozen, with no array made. */
function refusal(text: string, octets: 6 | 8): MacAddressSyntaxRefusal | undefined {
  requireString(text);
  const refused = scan(text, octets, undefined);
  return refused === undefined ? undefined : Object.freeze(refused);
}

/**
 * Reads an EUI-48 address from its text: six pairs of hexadecimal digits in either case,
 * separated throughout by `-` or throughout by `:`.
 *
 * @returns the six octets, the first the first pair of digits, in a new array the caller may
 *   change
 * @throws MacAddressSyntaxError if the text is not in that form
 * @throws TypeError if `text` is not a string
 */
export function parseEui48(text: string): Uint8Array {
  return parse(text, 6);
}

/** The six octets as {@link parseEui48} reads them, or `undefined`; throws nothing. */
export function tryParseEui48(text: string): Uint8Array | undefined {
  return tryParse(text, 6);
}

/** Whether {@link parseEui48} would return the octets; throws nothing. */
export function isValidEui48(text: string): boolean {
  return typeof text === 'string' && scan(text, 6, undefined) === undefined;
}

/**
 * Why and where {@link parseEui48} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return the octets. No array is made. The answer is frozen, and is
 * what the `MacAddressSyntaxError` of {@link parseEui48} states: the same reason and index.
 *
 * @throws TypeError if `text` is not a string
 */
export function eui48Refusal(text: string): MacAddressSyntaxRefusal | undefined {
  return refusal(text, 6);
}

/**
 * Reads an EUI-64 address from its text: eight pairs of hexadecimal digits in either case,
 * separated throughout by `-` or throughout by `:`.
 *
 * @returns the eight octets, the first the first pair of digits, in a new array the caller may
 *   change
 * @throws MacAddressSyntaxError if the text is not in that form
 * @throws TypeError if `text` is not a string
 */
export function parseEui64(text: string): Uint8Array {
  return parse(text, 8);
}

/** The eight octets as {@link parseEui64} reads them, or `undefined`; throws nothing. */
export function tryParseEui64(text: string): Uint8Array | undefined {
  return tryParse(text, 8);
}

/** Whether {@link parseEui64} would return the octets; throws nothing. */
export function isValidEui64(text: string): boolean {
  return typeof text === 'string' && scan(text, 8, undefined) === undefined;
}

/**
 * Why and where {@link parseEui64} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return the octets. No array is made. The answer is frozen, and is
 * what the `MacAddressSyntaxError` of {@link parseEui64} states: the same reason and index.
 *
 * @throws TypeError if `text` is not a string
 */
export function eui64Refusal(text: string): MacAddressSyntaxRefusal | undefined {
  return refusal(text, 8);
}

const UPPER_DIGITS = '0123456789ABCDEF';

function write(octets: Uint8Array, count: 6 | 8): string {
  if (!(octets instanceof Uint8Array)) {
    throw new TypeError('octets must be a Uint8Array');
  }
  if (octets.length !== count) {
    throw new RangeError(`expected ${String(count)} octets, found ${String(octets.length)}`);
  }
  let text = '';
  for (let i = 0; i < count; i++) {
    const octet = octets[i] ?? 0;
    if (i > 0) text += '-';
    text += UPPER_DIGITS.charAt(octet >> 4) + UPPER_DIGITS.charAt(octet & 0xf);
  }
  return text;
}

/**
 * The text of an EUI-48 address in RFC 9542 section 1.1's notation: each octet as two upper-case
 * hexadecimal digits, successive octets separated by a hyphen, as in `00-00-5E-00-53-01`. The
 * array is read and not kept.
 *
 * @throws RangeError if `octets` does not hold exactly 6
 * @throws TypeError if `octets` is not a `Uint8Array`
 */
export function eui48Text(octets: Uint8Array): string {
  return write(octets, 6);
}

/**
 * The text of an EUI-64 address in RFC 9542 section 1.1's notation: each octet as two upper-case
 * hexadecimal digits, successive octets separated by a hyphen, as in `02-00-5E-10-00-00-00-01`.
 * The array is read and not kept.
 *
 * @throws RangeError if `octets` does not hold exactly 8
 * @throws TypeError if `octets` is not a `Uint8Array`
 */
export function eui64Text(octets: Uint8Array): string {
  return write(octets, 8);
}
