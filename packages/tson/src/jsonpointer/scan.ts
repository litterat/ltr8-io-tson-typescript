import type { JsonPointerSyntaxReason } from './errors.js';

/** A refusal of a text: the reason, and the index in the unit of the text judged. */
export interface Fault {
  readonly reason: JsonPointerSyntaxReason;
  readonly index: number;
}

const SLASH = 0x2f;
const TILDE = 0x7e;
const PERCENT = 0x25;
const ZERO = 0x30;
const ONE = 0x31;

/** RFC 3986's `fragment` characters but `%`, by code: `true` where the character is one. */
const ADMITTED: readonly boolean[] = admittedTable();

function admittedTable(): boolean[] {
  const table = new Array<boolean>(128).fill(false);
  const admitted =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~!$&'()*+,;=:@/?";
  for (let i = 0; i < admitted.length; i++) {
    table[admitted.charCodeAt(i)] = true;
  }
  return table;
}

/** Whether RFC 3986's `fragment` admits the character of code `unit` as itself, not encoded. */
export function isAdmitted(unit: number): boolean {
  return ADMITTED[unit] === true;
}

export function isHighSurrogate(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdbff;
}

export function isLowSurrogate(unit: number): boolean {
  return unit >= 0xdc00 && unit <= 0xdfff;
}

/**
 * The index of the first surrogate of `text` that is not half of a pair, or `undefined` where
 * the string is a sequence of code points.
 */
export function loneSurrogateIndex(text: string): number | undefined {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (isHighSurrogate(unit) && i + 1 < text.length && isLowSurrogate(text.charCodeAt(i + 1))) {
      i++;
    } else if (unit >= 0xd800 && unit <= 0xdfff) {
      return i;
    }
  }
  return undefined;
}

/**
 * Judges a pointer's text in a string. A lone surrogate is answered at once, being of the lower
 * layer; a refusal of the pointer is held, so that a lone surrogate after it is still the one
 * given.
 */
export function scanText(text: string): Fault | undefined {
  const length = text.length;
  if (length === 0) {
    return undefined;
  }
  let syntax: Fault | undefined =
    text.charCodeAt(0) === SLASH ? undefined : { reason: 'START', index: 0 };
  for (let i = 0; i < length; i++) {
    const unit = text.charCodeAt(i);
    if (unit === TILDE) {
      if (syntax === undefined && !isEscapeDigit(i + 1 < length ? text.charCodeAt(i + 1) : -1)) {
        syntax = { reason: 'ESCAPE', index: i };
      }
    } else if (unit >= 0xd800 && unit <= 0xdfff) {
      if (isHighSurrogate(unit) && i + 1 < length && isLowSurrogate(text.charCodeAt(i + 1))) {
        i++;
      } else {
        return { reason: 'ENCODING', index: i };
      }
    }
  }
  return syntax;
}

/** Judges a pointer's text in its UTF-8 octets, as {@link scanText} judges a string. */
export function scanOctets(octets: Uint8Array): Fault | undefined {
  const length = octets.length;
  if (length === 0) {
    return undefined;
  }
  let syntax: Fault | undefined = octets[0] === SLASH ? undefined : { reason: 'START', index: 0 };
  let i = 0;
  while (i < length) {
    const octet = octets[i] ?? 0;
    if (octet < 0x80) {
      if (
        octet === TILDE &&
        syntax === undefined &&
        !isEscapeDigit(i + 1 < length ? (octets[i + 1] ?? 0) : -1)
      ) {
        syntax = { reason: 'ESCAPE', index: i };
      }
      i++;
    } else {
      const sequence = sequenceLength(octets, i);
      if (sequence === 0) {
        return { reason: 'ENCODING', index: i };
      }
      i += sequence;
    }
  }
  return syntax;
}

function isEscapeDigit(unit: number): boolean {
  return unit === ZERO || unit === ONE;
}

/**
 * The octets of the well-formed UTF-8 sequence at `i`, whose first octet is not ASCII, or 0
 * where it is not well-formed: the Unicode Standard's Table 3-7, which refuses overlong forms,
 * encoded surrogates and code points past U+10FFFF by the range of the second octet.
 */
function sequenceLength(octets: Uint8Array, i: number): number {
  const lead = octets[i] ?? 0;
  const length = leadLength(lead);
  if (length === 0 || octets.length - i < length) {
    return 0;
  }
  const second = octets[i + 1] ?? 0;
  if (second < leastSecond(lead) || second > greatestSecond(lead)) {
    return 0;
  }
  for (let k = 2; k < length; k++) {
    const next = octets[i + k] ?? 0;
    if (next < 0x80 || next > 0xbf) {
      return 0;
    }
  }
  return length;
}

/** The octets of the sequence `lead` begins, or 0 where no sequence begins with it. */
function leadLength(lead: number): number {
  if (lead < 0xc2) {
    return 0;
  }
  if (lead < 0xe0) {
    return 2;
  }
  if (lead < 0xf0) {
    return 3;
  }
  return lead < 0xf5 ? 4 : 0;
}

/** The least second octet after `lead`. */
function leastSecond(lead: number): number {
  return lead === 0xe0 ? 0xa0 : lead === 0xf0 ? 0x90 : 0x80;
}

/** The greatest second octet after `lead`. */
function greatestSecond(lead: number): number {
  return lead === 0xed ? 0x9f : lead === 0xf4 ? 0x8f : 0xbf;
}

/** The character of a string or the octet of an array at `i`: a fragment is read through it. */
function unitAt(text: string | Uint8Array, i: number): number {
  return typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
}

function hexValue(unit: number): number {
  if (unit >= 0x30 && unit <= 0x39) {
    return unit - 0x30;
  }
  if (unit >= 0x61 && unit <= 0x66) {
    return unit - 0x57;
  }
  if (unit >= 0x41 && unit <= 0x46) {
    return unit - 0x37;
  }
  return -1;
}

/** The octet the `%` at `i` encodes, or -1 where two hexadecimal digits do not follow it. */
function encodedOctet(text: string | Uint8Array, i: number): number {
  if (i + 2 >= text.length) {
    return -1;
  }
  const high = hexValue(unitAt(text, i + 1));
  const low = hexValue(unitAt(text, i + 2));
  return high < 0 || low < 0 ? -1 : (high << 4) | low;
}

/**
 * Judges the fragment form, in a string or in its ASCII octets, in one pass over its three
 * layers: the fragment's grammar refuses at once, being the lowest; the first refusal of the
 * encoding and the first of the pointer are held, the pointer's judged only while the octets so
 * far are UTF-8. A code point is judged where its first octet is written.
 *
 * Every character the form admits is ASCII, so a string and octets differ only in what they
 * refuse, and both refuse a unit beyond ASCII as a character.
 */
export function scanFragment(text: string | Uint8Array): Fault | undefined {
  const length = text.length;
  let encoding: Fault | undefined;
  let syntax: Fault | undefined;
  let pending = 0;
  let least = 0x80;
  let greatest = 0xbf;
  let leadAt = -1;
  let tildeAt = -1;
  let first = true;
  for (let i = 0; i < length; i++) {
    let at = i;
    const unit = unitAt(text, i);
    let octet: number;
    if (unit === PERCENT) {
      octet = encodedOctet(text, i);
      if (octet < 0) {
        return { reason: 'PERCENT', index: i };
      }
      i += 2;
    } else if (isAdmitted(unit)) {
      octet = unit;
    } else {
      return { reason: 'CHARACTER', index: i };
    }
    if (encoding !== undefined) {
      continue;
    }
    let codePoint: number;
    if (pending === 0) {
      if (octet < 0x80) {
        codePoint = octet;
      } else {
        const sequence = leadLength(octet);
        if (sequence === 0) {
          encoding = { reason: 'ENCODING', index: at };
        } else {
          pending = sequence - 1;
          least = leastSecond(octet);
          greatest = greatestSecond(octet);
          leadAt = at;
        }
        continue;
      }
    } else {
      if (octet < least || octet > greatest) {
        encoding = { reason: 'ENCODING', index: leadAt };
        continue;
      }
      least = 0x80;
      greatest = 0xbf;
      if (--pending > 0) {
        continue;
      }
      // Beyond ASCII, so neither a separator, a tilde nor an escape's digit: only its place is
      // judged.
      codePoint = 0x80;
      at = leadAt;
    }
    if (first) {
      first = false;
      if (codePoint !== SLASH) {
        syntax = { reason: 'START', index: 0 };
      }
    }
    if (tildeAt >= 0) {
      if (syntax === undefined && !isEscapeDigit(codePoint)) {
        syntax = { reason: 'ESCAPE', index: tildeAt };
      }
      tildeAt = -1;
    } else if (codePoint === TILDE) {
      tildeAt = at;
    }
  }
  if (encoding === undefined && pending > 0) {
    encoding = { reason: 'ENCODING', index: leadAt };
  }
  if (encoding !== undefined) {
    return encoding;
  }
  if (syntax === undefined && tildeAt >= 0) {
    syntax = { reason: 'ESCAPE', index: tildeAt };
  }
  return syntax;
}

/**
 * The octets a judged fragment stands for: each admitted character its own octet, and each
 * `%XX` the octet it encodes.
 */
export function fragmentOctets(text: string | Uint8Array): Uint8Array {
  const octets = new Uint8Array(text.length);
  let length = 0;
  for (let i = 0; i < text.length; i++) {
    let unit = unitAt(text, i);
    if (unit === PERCENT) {
      unit = encodedOctet(text, i);
      i += 2;
    }
    octets[length++] = unit;
  }
  return octets.subarray(0, length);
}

/** The string of octets judged to be well-formed UTF-8. */
export function decodeUtf8(octets: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < octets.length) {
    const lead = octets[i] ?? 0;
    if (lead < 0x80) {
      out += String.fromCharCode(lead);
      i++;
    } else if (lead < 0xe0) {
      out += String.fromCharCode(((lead & 0x1f) << 6) | continuation(octets, i + 1));
      i += 2;
    } else if (lead < 0xf0) {
      out += String.fromCharCode(
        ((lead & 0x0f) << 12) | (continuation(octets, i + 1) << 6) | continuation(octets, i + 2),
      );
      i += 3;
    } else {
      out += String.fromCodePoint(
        ((lead & 0x07) << 18) |
          (continuation(octets, i + 1) << 12) |
          (continuation(octets, i + 2) << 6) |
          continuation(octets, i + 3),
      );
      i += 4;
    }
  }
  return out;
}

function continuation(octets: Uint8Array, i: number): number {
  return (octets[i] ?? 0) & 0x3f;
}
