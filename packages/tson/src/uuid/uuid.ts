import { UuidSyntaxError } from './errors.js';

declare const brand: unique symbol;

/**
 * A UUID: 128 bits, held as its text in lower case, 32 hexadecimal digits in groups of 8, 4, 4,
 * 4 and 12 separated by hyphens, as in `f81d4fae-7dec-11d0-a765-00a0c91e6bf6`.
 *
 * It is a string, so it is immutable, two are the same UUID exactly when they are `===`, it is a
 * key of a `Map` and a member of a `Set` as it stands, and it is written wherever text is. Their
 * order as strings is the order of their 16 octets as unsigned numbers, the first most
 * significant ({@link compareUuids}).
 *
 * Only {@link parseUuid} and {@link uuidFromBytes} make one, and the type says so: a string that
 * came from neither is not assignable to it. Any 128 bits make a `Uuid`, whatever their variant
 * and version; `uuidVariant`, `uuidVersion` and `uuidTimestamp` say what they mean. Nothing here
 * makes a UUID of any version: there is no clock, no randomness and no hashing.
 */
export type Uuid = string & { readonly [brand]: true };

/** The UUID whose 128 bits are all 0, which says "no UUID here". */
export const NIL_UUID: Uuid = minted('00000000-0000-0000-0000-000000000000');

/** The UUID whose 128 bits are all 1, the greatest in the order: a marker such as an end. */
export const MAX_UUID: Uuid = minted('ffffffff-ffff-ffff-ffff-ffffffffffff');

const LENGTH = 36;
const HYPHEN = 0x2d;
const DIGITS = '0123456789abcdef';

/** The one place a string becomes a `Uuid`: its callers have made it the lower-case form. */
function minted(text: string): Uuid {
  return text as Uuid;
}

/**
 * Reads a UUID from its text: exactly 36 characters, groups of 8, 4, 4, 4 and 12 hexadecimal
 * digits separated by single hyphens. A digit is `0` to `9`, `a` to `f` or `A` to `F`, and the
 * cases may be mixed. Nothing else is accepted: no braces, no `urn:uuid:` prefix, no form
 * without hyphens, no space before or after, and no digit of another script.
 *
 * @returns the UUID the text names, which is the text in lower case
 * @throws UuidSyntaxError if the text is not in that form, naming the first character that is
 *   out of place, or the length where every character up to the 36th is as the form requires
 * @throws TypeError if `text` is not a string
 */
export function parseUuid(text: string): Uuid {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  const end = Math.min(text.length, LENGTH);
  let upperCase = false;
  // Each character is judged before the length, so that the refusal names the same index in
  // every port, whose strings count a character outside ASCII in units of their own.
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      if (unit !== HYPHEN) {
        throw new UuidSyntaxError('SEPARATOR', i, text);
      }
    } else if (unit >= 0x41 && unit <= 0x46) {
      upperCase = true;
    } else if (!((unit >= 0x30 && unit <= 0x39) || (unit >= 0x61 && unit <= 0x66))) {
      throw new UuidSyntaxError('DIGIT', i, text);
    }
  }
  if (text.length !== LENGTH) {
    throw new UuidSyntaxError('LENGTH', -1, text);
  }
  return minted(upperCase ? text.toLowerCase() : text);
}

/**
 * Makes a UUID from its 16 octets, the first the most significant: the first octet is the first
 * two digits of the text. The array is read and not kept.
 *
 * @throws RangeError if `octets` does not hold exactly 16
 * @throws TypeError if `octets` is not a `Uint8Array`
 */
export function uuidFromBytes(octets: Uint8Array): Uuid {
  if (!(octets instanceof Uint8Array)) {
    throw new TypeError('octets must be a Uint8Array');
  }
  if (octets.length !== 16) {
    throw new RangeError(`expected 16 octets, found ${String(octets.length)}`);
  }
  let text = '';
  for (let i = 0; i < 16; i++) {
    if (i === 4 || i === 6 || i === 8 || i === 10) {
      text += '-';
    }
    const octet = octets[i] ?? 0;
    text += DIGITS.charAt(octet >> 4) + DIGITS.charAt(octet & 0xf);
  }
  return minted(text);
}

/** The 16 octets, the first the most significant, in a new array the caller may change. */
export function uuidToBytes(uuid: Uuid): Uint8Array {
  const octets = new Uint8Array(16);
  let at = 0;
  for (let i = 0; i < 16; i++) {
    if (i === 4 || i === 6 || i === 8 || i === 10) {
      at += 1;
    }
    octets[i] = (digitAt(uuid, at) << 4) | digitAt(uuid, at + 1);
    at += 2;
  }
  return octets;
}

/** The value of the lower-case hexadecimal digit at `index` of a UUID's text. */
export function digitAt(uuid: Uuid, index: number): number {
  const unit = uuid.charCodeAt(index);
  return unit <= 0x39 ? unit - 0x30 : unit - 0x57;
}

/**
 * Orders two UUIDs by their 16 octets as unsigned numbers, the first most significant: negative
 * where `a` is before `b`, positive where it is after, and 0 where they are the same UUID. It is
 * the order of their text, so the comparison operators and a sort with no comparator give it
 * too, and it is the order RFC 9562 designs versions 6 and 7 to sort in by time.
 */
export function compareUuids(a: Uuid, b: Uuid): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
