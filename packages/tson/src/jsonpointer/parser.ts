import { JsonPointerSyntaxError, type JsonPointerSyntaxRefusal } from './errors.js';
import { minted, type JsonPointer } from './pointer.js';
import { decodeUtf8, fragmentOctets, scanFragment, scanOctets, scanText } from './scan.js';

/**
 * Reads a pointer from its text, RFC 6901 section 3's: empty, or each token after a `/`, a `~`
 * in a token written `~0` and a `/` written `~1`. Every other code point stands for itself, a
 * control character, a space, `%` and `#` among them.
 *
 * The text is a string, or its UTF-8 octets in a `Uint8Array`, which is read and not kept. What
 * is no text is refused as `ENCODING`: a lone surrogate in a string, and octets that are not
 * well-formed UTF-8.
 *
 * @returns the pointer, which is the text
 * @throws JsonPointerSyntaxError if the text is not a pointer's: `START`, `ESCAPE` or
 *   `ENCODING`, at the index of the first refused, which counts UTF-16 units of a string and
 *   octets of a `Uint8Array`
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseJsonPointer(text: string | Uint8Array): JsonPointer {
  const refusal = scanPointer(checked(text));
  if (refusal !== undefined) {
    throw new JsonPointerSyntaxError(refusal.reason, refusal.index, text);
  }
  return pointerOfText(text);
}

/**
 * The pointer `text` holds, or `undefined` where {@link parseJsonPointer} would refuse it. It
 * throws nothing: a value that is neither a string nor a `Uint8Array` is no pointer's text.
 */
export function tryParseJsonPointer(text: string | Uint8Array): JsonPointer | undefined {
  return isValidJsonPointer(text) ? pointerOfText(text) : undefined;
}

/** Whether {@link parseJsonPointer} would return a pointer. It throws nothing. */
export function isValidJsonPointer(text: string | Uint8Array): boolean {
  return isText(text) && scanPointer(text) === undefined;
}

/**
 * Why and where {@link parseJsonPointer} would refuse `text`, as data and without an error
 * made, or `undefined` where it would return a pointer. No pointer is made. The answer is
 * frozen, and is what the `JsonPointerSyntaxError` of {@link parseJsonPointer} states: the same
 * reason, and the same index, which counts UTF-16 units of a string and octets of a
 * `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function jsonPointerRefusal(
  text: string | Uint8Array,
): JsonPointerSyntaxRefusal | undefined {
  const refusal = scanPointer(checked(text));
  return refusal === undefined ? undefined : Object.freeze(refusal);
}

/**
 * Reads a pointer from a URI fragment identifier, RFC 6901 section 6: RFC 3986's `fragment`,
 * without the `#` before it, which is what a URI parser hands back as the fragment. The
 * fragment is a URI's and not an IRI's: a character beyond ASCII is refused, as a `#` and a
 * space are, and is read percent-encoded.
 *
 * The octets the fragment stands for, each admitted character its own octet and each `%XX` the
 * octet it encodes, are the pointer's text in UTF-8. Percent-encoding is read in either case,
 * and any octet may be percent-encoded: `%2F` is a `/` and separates tokens, and `%7E30` is the
 * escape `~0`.
 *
 * The fragment is a string, or its ASCII octets in a `Uint8Array`, which is read and not kept.
 *
 * @returns the pointer, whose text is what the fragment's octets spell
 * @throws JsonPointerSyntaxError if the text is not a fragment (`CHARACTER`, `PERCENT`), its
 *   octets are not UTF-8 (`ENCODING`) or they are not a pointer's text (`START`, `ESCAPE`), at
 *   the index of the first refused in the lowest of those layers, which counts UTF-16 units of
 *   a string and octets of a `Uint8Array`
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseJsonPointerFragment(text: string | Uint8Array): JsonPointer {
  const refusal = scanFragment(checked(text));
  if (refusal !== undefined) {
    throw new JsonPointerSyntaxError(refusal.reason, refusal.index, text);
  }
  return pointerOfFragment(text);
}

/**
 * The pointer the fragment `text` holds, or `undefined` where
 * {@link parseJsonPointerFragment} would refuse it. It throws nothing: a value that is neither
 * a string nor a `Uint8Array` is no fragment.
 */
export function tryParseJsonPointerFragment(text: string | Uint8Array): JsonPointer | undefined {
  return isValidJsonPointerFragment(text) ? pointerOfFragment(text) : undefined;
}

/** Whether {@link parseJsonPointerFragment} would return a pointer. It throws nothing. */
export function isValidJsonPointerFragment(text: string | Uint8Array): boolean {
  return isText(text) && scanFragment(text) === undefined;
}

/**
 * Why and where {@link parseJsonPointerFragment} would refuse `text`, as data and without an
 * error made, or `undefined` where it would return a pointer. No pointer is made. The answer is
 * frozen, and is what the `JsonPointerSyntaxError` of {@link parseJsonPointerFragment} states:
 * the same reason, and the same index, which counts UTF-16 units of a string and octets of a
 * `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function jsonPointerFragmentRefusal(
  text: string | Uint8Array,
): JsonPointerSyntaxRefusal | undefined {
  const refusal = scanFragment(checked(text));
  return refusal === undefined ? undefined : Object.freeze(refusal);
}

/** Judges a pointer's text, a string or its UTF-8 octets. */
function scanPointer(text: string | Uint8Array): JsonPointerSyntaxRefusal | undefined {
  return typeof text === 'string' ? scanText(text) : scanOctets(text);
}

/** The pointer of a text judged to be one. */
function pointerOfText(text: string | Uint8Array): JsonPointer {
  return minted(typeof text === 'string' ? text : decodeUtf8(text));
}

/** The pointer of a fragment judged to be one. */
function pointerOfFragment(text: string | Uint8Array): JsonPointer {
  // A fragment with no `%` is its own octets, each a character of ASCII, and so the text.
  if (typeof text === 'string' && !text.includes('%')) {
    return minted(text);
  }
  return minted(decodeUtf8(fragmentOctets(text)));
}

/** Whether a value given as a text is one: a caller outside the type checker may give anything. */
function isText(text: unknown): text is string | Uint8Array {
  return typeof text === 'string' || text instanceof Uint8Array;
}

function checked(text: string | Uint8Array): string | Uint8Array {
  if (!isText(text)) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  return text;
}
