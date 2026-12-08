/**
 * The encoding the generated tables are written in, and what reads them.
 *
 * A set of code points is its ranges in order, each a varint gap from the end of the one before
 * and a varint width. A map of code points to text is its entries in order of source, each a
 * varint gap from the source before, a varint count, and that many code points. Either is
 * base64, which is decoded here rather than by `atob` or `Buffer`, neither of which every host
 * this runs on declares.
 */

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The varints `encoded` holds. */
export function varints(encoded: string): number[] {
  const lookup = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) lookup[BASE64_ALPHABET.charCodeAt(i)] = i;

  const values: number[] = [];
  let value = 0;
  let shift = 0;
  let bits = 0;
  let held = 0;
  for (let i = 0; i < encoded.length; i++) {
    const sextet = lookup[encoded.charCodeAt(i)] ?? -1;
    if (sextet < 0) break; // padding, which ends the text
    bits = (bits << 6) | sextet;
    held += 6;
    if (held < 8) continue;
    held -= 8;
    const byte = (bits >> held) & 0xff;
    bits &= (1 << held) - 1;
    value |= (byte & 0x7f) << shift;
    if (byte < 0x80) {
      values.push(value);
      value = 0;
      shift = 0;
    } else {
      shift += 7;
    }
  }
  return values;
}

/** The ranges `encoded` holds, as pairs: the first and last code point of each, in order. */
export function ranges(encoded: string): Uint32Array {
  const values = varints(encoded);
  const pairs = new Uint32Array(values.length);
  let next = 0;
  for (let i = 0; i + 1 < values.length; i += 2) {
    const low = next + (values[i] ?? 0);
    const high = low + (values[i + 1] ?? 0);
    pairs[i] = low;
    pairs[i + 1] = high;
    next = high + 1;
  }
  return pairs;
}

/**
 * Whether `pairs`, as {@link ranges} gives them, holds `codePoint`. A number that is no code
 * point is in no range.
 */
export function inRanges(pairs: Uint32Array, codePoint: number): boolean {
  if (codePoint >>> 0 !== codePoint) return false;
  let low = 0;
  let high = (pairs.length >> 1) - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (codePoint < (pairs[mid * 2] ?? 0)) high = mid - 1;
    else if (codePoint > (pairs[mid * 2 + 1] ?? 0)) low = mid + 1;
    else return true;
  }
  return false;
}

/** Sets in `map` the entries `encoded` holds. */
export function setEntries(map: Map<number, string>, encoded: string): void {
  const values = varints(encoded);
  let source = 0;
  for (let i = 0; i < values.length;) {
    source += values[i++] ?? 0;
    const count = values[i++] ?? 0;
    let replacement = '';
    for (let k = 0; k < count; k++) replacement += String.fromCodePoint(values[i++] ?? 0);
    map.set(source, replacement);
  }
}

/** Removes from `map` the sources `encoded` holds, each a varint gap from the one before. */
export function removeSources(map: Map<number, string>, encoded: string): void {
  let source = 0;
  for (const gap of varints(encoded)) {
    source += gap;
    map.delete(source);
  }
}
