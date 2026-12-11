import { BytesSyntaxError, type BytesSyntaxRefusal } from './errors.js';
import { BYTES_ENCODINGS, count, LABEL, scan, write, type BytesEncoding } from './rfc4648.js';

/**
 * Reads the octets `text` spells in `encoding`: the whole text, with its padding where the
 * encoding has padding, and nothing before, within or after it that is not of the alphabet.
 *
 * @returns the octets, in a new array over a buffer of its own, which the caller may change
 * @throws BytesSyntaxError if the text is not of the encoding, naming why and where
 * @throws TypeError if `text` is not a string or `encoding` is not one of the four
 */
export function parseBytes(text: string, encoding: BytesEncoding): Uint8Array {
  return decode(checkedText(text), checkedEncoding(encoding), true);
}

/**
 * The octets `text` spells in `encoding`, in a new array as {@link parseBytes} returns them, or
 * `undefined` where it would not return octets. It never throws: a `text` that is not a string
 * and an `encoding` that is not one of the four are answered `undefined` too.
 */
export function tryParseBytes(text: string, encoding: BytesEncoding): Uint8Array | undefined {
  return isText(text) && isEncoding(encoding) ? decode(text, encoding, false) : undefined;
}

/**
 * Whether {@link parseBytes} would return octets. No array is made, and it never throws: a `text`
 * that is not a string and an `encoding` that is not one of the four are answered `false`.
 */
export function isValidBytes(text: string, encoding: BytesEncoding): boolean {
  return isText(text) && isEncoding(encoding) && scan(encoding, text, undefined) === undefined;
}

/**
 * Why and where {@link parseBytes} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return octets. No array is made. The answer is frozen, and is what
 * the `BytesSyntaxError` of {@link parseBytes} states: the same reason, and the same index or
 * none.
 *
 * @throws TypeError if `text` is not a string or `encoding` is not one of the four
 */
export function bytesRefusal(
  text: string,
  encoding: BytesEncoding,
): BytesSyntaxRefusal | undefined {
  checkedText(text);
  const refusal = scan(checkedEncoding(encoding), text, undefined);
  return refusal === undefined ? undefined : Object.freeze(refusal);
}

/**
 * Writes `octets` in `encoding`: padded where the encoding has padding, base32 in upper case and
 * base16 in lower case. {@link parseBytes} reads the text back to the same octets.
 *
 * The array is read and not kept, and a view of a larger buffer is read from where the view
 * starts to where it ends.
 *
 * @throws TypeError if `octets` is not a `Uint8Array` or `encoding` is not one of the four
 */
export function bytesText(octets: Uint8Array, encoding: BytesEncoding): string {
  return write(checkedEncoding(encoding), checkedOctets(octets));
}

/**
 * The octets of `text`, or where it is refused `undefined`, or a `BytesSyntaxError` where
 * `refuse`.
 */
export function decode(text: string, encoding: BytesEncoding, refuse: true): Uint8Array;
export function decode(
  text: string,
  encoding: BytesEncoding,
  refuse: boolean,
): Uint8Array | undefined;
export function decode(
  text: string,
  encoding: BytesEncoding,
  refuse: boolean,
): Uint8Array | undefined {
  const octets = count(encoding, text);
  const decoded = octets < 0 ? undefined : new Uint8Array(octets);
  const refusal = scan(encoding, text, decoded);
  if (refusal === undefined) {
    if (decoded === undefined) {
      throw new Error(`a text whose length refuses it was read as ${LABEL[encoding]}`);
    }
    return decoded;
  }
  if (refuse) {
    throw new BytesSyntaxError(encoding, refusal.reason, refusal.index, text);
  }
  return undefined;
}

/** Whether a value given as a text is one: a caller outside the type checker may give anything. */
export function isText(text: unknown): text is string {
  return typeof text === 'string';
}

function isEncoding(encoding: unknown): encoding is BytesEncoding {
  return (BYTES_ENCODINGS as readonly unknown[]).includes(encoding);
}

export function checkedText(text: string): string {
  if (!isText(text)) {
    throw new TypeError('text must be a string');
  }
  return text;
}

export function checkedOctets(octets: Uint8Array): Uint8Array {
  if (!(octets instanceof Uint8Array)) {
    throw new TypeError('octets must be a Uint8Array');
  }
  return octets;
}

export function checkedEncoding(encoding: BytesEncoding): BytesEncoding {
  if (!isEncoding(encoding)) {
    throw new TypeError(`encoding must be one of ${BYTES_ENCODINGS.join(', ')}`);
  }
  return encoding;
}
