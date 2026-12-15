/**
 * Unicode text helpers for JavaScript strings, which are sequences of UTF-16 code units, and
 * for UTF-8 bytes. Every index is a UTF-16 code unit's, or a byte's where the input is a
 * `Uint8Array`, and every range is `from` (included) to `to` (excluded), defaulting to the
 * whole input. The surface is the questions every port of the library answers alike, each held
 * to the library's shared conformance cases, grouped by the unit they count in:
 *
 * - **Code points**: a text's length in code points, of a string or of UTF-8 bytes, and whether
 *   it is longer or shorter than a limit, reading no more than the answer needs; the code point at
 *   an index; and the code-point index of an index a string or bytes take, the position a person
 *   is told.
 * - **UTF-8**: a string's length in UTF-8 bytes and its bounds; bytes judged and decoded strictly,
 *   refused with a reason and never replaced; and where a code point starts in UTF-8 bytes.
 * - **UTF-16**: the length in UTF-16 units of the text UTF-8 bytes encode, and where a string's
 *   first unpaired surrogate is; and where a code point starts in a string.
 * - **Quoting**: untrusted text, or bytes, made safe and short for an error message.
 *
 * Bytes are counted as a replacing decoder such as `TextDecoder` counts them, each maximal
 * subpart that is not UTF-8 one U+FFFD. Nothing reads a Unicode property of the host, so every
 * function answers alike on every runtime: `quote`'s escape set is a frozen list of code points.
 */
export {
  codePointAt,
  codePointIndex,
  codePointLength,
  isLongerThanCodePoints,
  isShorterThanCodePoints,
} from './codePoints.js';
export { quote } from './quote.js';
export { loneSurrogateIndex, utf16Index, utf16Length } from './utf16.js';
export {
  Utf8SyntaxError,
  checkUtf8,
  decodeUtf8,
  isLongerThanUtf8Bytes,
  isShorterThanUtf8Bytes,
  isValidUtf8,
  utf8Index,
  utf8Length,
  utf8Refusal,
  type Utf8Reason,
  type Utf8Refusal,
} from './utf8.js';
