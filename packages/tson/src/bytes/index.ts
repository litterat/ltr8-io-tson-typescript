/**
 * The base encodings of RFC 4648: base64, base64url, base32 and base16, each read from text to
 * octets and written back.
 *
 * The value is the octets, the host's `Uint8Array`, and no type is defined for it. Every array
 * returned is new and the caller's, and every array given is read and not kept, so neither side
 * changes the other's later.
 *
 * The text is the RFC's alphabet, padded, and nothing else: no space, no line break, no
 * character of another alphabet, and no text whose padding is left off. Base32 is read in upper
 * case only; base16 is read in either case and written in lower case. The bits of a final
 * character beyond the last whole octet are ignored, which the RFC lets a reader do.
 *
 * This is the whole surface, an explicit list.
 */

// The four encodings.
export { BYTES_ENCODINGS, type BytesEncoding } from './rfc4648.js';

// Octets from their text and to it.
export { bytesRefusal, bytesText, isValidBytes, parseBytes, tryParseBytes } from './bytes.js';

// A parser that also judges how many octets there are.
export {
  bytesOptionViolations,
  bytesParser,
  type BytesOptionRule,
  type BytesOptionViolation,
  type BytesParser,
  type BytesParserOptions,
} from './parser.js';

// Why a text, or a number of octets, was refused: thrown, and as data.
export {
  BytesConstraintError,
  BytesSyntaxError,
  type BytesConstraint,
  type BytesConstraintRefusal,
  type BytesRefusal,
  type BytesSyntaxReason,
  type BytesSyntaxRefusal,
} from './errors.js';
