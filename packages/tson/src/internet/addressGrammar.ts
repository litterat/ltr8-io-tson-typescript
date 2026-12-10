/**
 * The address and network grammars as scanners over a range `[from, to)` of a text. A scan reads
 * left to right and refuses at the first character that cannot continue a valid value: it answers
 * `undefined` where the range is one, and the refusal as plain data where it is not, so that a
 * caller that only asks builds no error. It writes octets into `out` as it goes, or nothing
 * where `out` is `undefined`.
 */

import type { AddressFamily, CidrSyntaxReason, InternetAddressSyntaxReason } from './errors.js';

/** Why and where a range was refused as an address. */
export interface AddressRefusal {
  readonly reason: InternetAddressSyntaxReason;
  readonly index: number;
}

/** Why and where a range was refused as a network, with the address's own refusal where it is that. */
export interface CidrRefusal {
  readonly reason: CidrSyntaxReason;
  readonly index: number;
  readonly address?: AddressRefusal;
}

const DOT = 0x2e;
const COLON = 0x3a;
const SLASH = 0x2f;
const PREFIX_DIGITS = 3;

function refusal(reason: InternetAddressSyntaxReason, index: number): AddressRefusal {
  return { reason, index };
}

/** ASCII alone: a digit of another script is no digit of an address. */
function digit(unit: number): number {
  return unit >= 0x30 && unit <= 0x39 ? unit - 0x30 : -1;
}

function hex(unit: number): number {
  if (unit >= 0x30 && unit <= 0x39) return unit - 0x30;
  if (unit >= 0x61 && unit <= 0x66) return unit - 0x61 + 10;
  if (unit >= 0x41 && unit <= 0x46) return unit - 0x41 + 10;
  return -1;
}

/** The octets of a family's address. */
export function familyOctets(family: AddressFamily): 4 | 16 {
  return family === 'IPV4' ? 4 : 16;
}

/** RFC 3986's `IPv4address` over `[from, to)`, into `out[offset..offset + 4)`. */
export function scanIpv4(
  text: string,
  from: number,
  to: number,
  out: Uint8Array | undefined,
  offset: number,
): AddressRefusal | undefined {
  return decOctets(text, from, to, 0, out, offset);
}

/**
 * The dec-octets from number `first` (from 0) to the fourth, which must end the range. Past the
 * first, `start` is at the `.` before the octet.
 */
function decOctets(
  text: string,
  start: number,
  to: number,
  first: number,
  out: Uint8Array | undefined,
  offset: number,
): AddressRefusal | undefined {
  let pos = start;
  for (let octet = first; octet < 4; octet++) {
    if (octet > 0) {
      if (pos === to) return refusal('UNEXPECTED_END', to);
      if (text.charCodeAt(pos) !== DOT) return refusal('UNEXPECTED_CHARACTER', pos);
      pos++;
    }
    if (pos === to) return refusal('UNEXPECTED_END', to);
    let value = digit(text.charCodeAt(pos));
    if (value < 0) return refusal('UNEXPECTED_CHARACTER', pos);
    pos++;
    for (let d: number; pos < to && (d = digit(text.charCodeAt(pos))) >= 0; pos++) {
      if (value === 0) return refusal('LEADING_ZERO', pos);
      value = value * 10 + d;
      if (value > 255) return refusal('OCTET_ABOVE_255', pos);
    }
    if (out !== undefined) out[offset + octet] = value;
  }
  if (pos < to) {
    return refusal(text.charCodeAt(pos) === DOT ? 'OCTET_COUNT' : 'UNEXPECTED_CHARACTER', pos);
  }
  return undefined;
}

/** RFC 4291 section 2.2's text forms over `[from, to)`, into `out[0..16)`. */
export function scanIpv6(
  text: string,
  from: number,
  to: number,
  out: Uint8Array | undefined,
): AddressRefusal | undefined {
  // The groups read, a dotted quad counting two.
  let groups = 0;
  // The groups before the `::`.
  let compressedAt = -1;
  let pos = from;
  if (pos < to && text.charCodeAt(pos) === COLON) {
    if (pos + 1 === to) return refusal('UNEXPECTED_END', to);
    if (text.charCodeAt(pos + 1) !== COLON) return refusal('UNEXPECTED_CHARACTER', pos + 1);
    compressedAt = 0;
    pos += 2;
  }
  while (pos < to || compressedAt < 0) {
    // `::` stands for at least one group, so with it there is room for seven.
    const room = compressedAt < 0 ? 8 : 7;
    if (pos === to) return refusal('UNEXPECTED_END', to);
    if (groups === room) return refusal('GROUP_COUNT', pos);
    const start = pos;
    let value = hex(text.charCodeAt(pos));
    if (value < 0) return refusal('UNEXPECTED_CHARACTER', pos);
    pos++;
    for (let h: number; pos < to && (h = hex(text.charCodeAt(pos))) >= 0; pos++) {
      if (pos - start === 4) return refusal('GROUP_TOO_LONG', pos);
      value = (value << 4) | h;
    }
    if (pos < to && text.charCodeAt(pos) === DOT) {
      const tail = dottedTail(text, start, pos, to, groups, compressedAt, out);
      if (tail !== undefined) return tail;
      groups += 2;
      break;
    }
    if (out !== undefined) {
      out[groups * 2] = value >> 8;
      out[groups * 2 + 1] = value & 0xff;
    }
    groups++;
    if (pos === to) break;
    if (text.charCodeAt(pos) !== COLON) return refusal('UNEXPECTED_CHARACTER', pos);
    if (pos + 1 < to && text.charCodeAt(pos + 1) === COLON) {
      if (compressedAt >= 0) return refusal('SECOND_COMPRESSION', pos + 1);
      if (groups === 8) return refusal('GROUP_COUNT', pos);
      compressedAt = groups;
      pos += 2;
    } else {
      if (groups === room) return refusal('GROUP_COUNT', pos);
      pos++;
      if (pos === to) return refusal('UNEXPECTED_END', to);
    }
  }
  if (compressedAt < 0 && groups < 8) return refusal('UNEXPECTED_END', to);
  if (out !== undefined && compressedAt >= 0) {
    const after = (groups - compressedAt) * 2;
    out.copyWithin(16 - after, compressedAt * 2, compressedAt * 2 + after);
    out.fill(0, compressedAt * 2, 16 - after);
  }
  return undefined;
}

/**
 * A dotted quad ending an IPv6 address, whose first dec-octet `[start, dot)` was read as a hex
 * group until the `.` showed what it is: so every refusal of that first octet is at the `.`.
 */
function dottedTail(
  text: string,
  start: number,
  dot: number,
  to: number,
  groups: number,
  compressedAt: number,
  out: Uint8Array | undefined,
): AddressRefusal | undefined {
  if (compressedAt < 0 ? groups !== 6 : groups > 5) return refusal('GROUP_COUNT', dot);
  let value = 0;
  for (let i = start; i < dot; i++) {
    const d = digit(text.charCodeAt(i));
    if (d < 0) return refusal('UNEXPECTED_CHARACTER', dot);
    value = value * 10 + d;
  }
  if (dot - start > 1 && text.charCodeAt(start) === 0x30) return refusal('LEADING_ZERO', dot);
  if (value > 255) return refusal('OCTET_ABOVE_255', dot);
  if (out !== undefined) out[groups * 2] = value;
  return decOctets(text, dot, to, 1, out, groups * 2);
}

/** A family's scan of `[from, to)` into `out[0..)`. */
export function scanAddress(
  family: AddressFamily,
  text: string,
  from: number,
  to: number,
  out: Uint8Array | undefined,
): AddressRefusal | undefined {
  return family === 'IPV4' ? scanIpv4(text, from, to, out, 0) : scanIpv6(text, from, to, out);
}

/** The index of the first `/` in `[from, to)`, or `to`. */
export function slashIndex(text: string, from: number, to: number): number {
  let i = from;
  while (i < to && text.charCodeAt(i) !== SLASH) i++;
  return i;
}

/**
 * A network's text over `[from, to)`: exactly one `/`, then the prefix length after it, then the
 * address before it. The prefix length is judged before the address so that a prefix longer than
 * the family's width is reported as that whatever the address holds. The prefix length where the
 * range is a network, and the refusal where it is not.
 */
export function scanCidr(
  family: AddressFamily,
  text: string,
  from: number,
  to: number,
  out: Uint8Array | undefined,
): number | CidrRefusal {
  const slash = slashIndex(text, from, to);
  if (slash === to) return { reason: 'SLASH', index: to };
  const second = slashIndex(text, slash + 1, to);
  if (second < to) return { reason: 'SLASH', index: second };
  const start = slash + 1;
  if (start === to) return { reason: 'PREFIX_LENGTH', index: to };
  let prefixLength = 0;
  for (let i = start; i < to; i++) {
    const d = digit(text.charCodeAt(i));
    if (d < 0 || i - start === PREFIX_DIGITS || (i > start && prefixLength === 0)) {
      return { reason: 'PREFIX_LENGTH', index: i };
    }
    prefixLength = prefixLength * 10 + d;
  }
  if (prefixLength > familyOctets(family) * 8)
    return { reason: 'PREFIX_ABOVE_WIDTH', index: start };
  const address = scanAddress(family, text, from, slash, out);
  if (address !== undefined) return { reason: 'ADDRESS', index: address.index, address };
  return prefixLength;
}
