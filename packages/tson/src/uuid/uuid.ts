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
 * Only a parse of text (`parseUuid`, `tryParseUuid`, and those of a `uuidParser`) and
 * {@link uuidFromBytes} make one, and the type says so: a string that came from none of them is
 * not assignable to it. Any 128 bits make a `Uuid`, whatever their variant and version;
 * `uuidVariant`, `uuidVersion` and `uuidTimestamp` say what they mean. Nothing here makes a UUID
 * of any version: there is no clock, no randomness and no hashing.
 */
export type Uuid = string & { readonly [brand]: true };

/** The UUID whose 128 bits are all 0, which says "no UUID here". */
export const NIL_UUID: Uuid = minted('00000000-0000-0000-0000-000000000000');

/** The UUID whose 128 bits are all 1, the greatest in the order: a marker such as an end. */
export const MAX_UUID: Uuid = minted('ffffffff-ffff-ffff-ffff-ffffffffffff');

const DIGITS = '0123456789abcdef';

/** The one place a string becomes a `Uuid`: its callers have made it the lower-case form. */
export function minted(text: string): Uuid {
  return text as Uuid;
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
