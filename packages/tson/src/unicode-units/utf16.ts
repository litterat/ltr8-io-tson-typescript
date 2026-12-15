import {
  checkOctets,
  checkRange,
  codePointCount,
  decodedCount,
  isHighSurrogate,
  isLowSurrogate,
  isPairAt,
  loneSurrogateAt,
} from './sequences.js';

/**
 * The number of UTF-16 code units of the text that `octets` from `from` to `to` encode in UTF-8:
 * the `length` of the string a replacing decoder such as `TextDecoder` makes, which writes one
 * U+FFFD for each maximal subpart that is not UTF-8. Of well-formed UTF-8 it is the `length` of
 * `decodeUtf8`'s result. A byte order mark counts one. Of a string, the count is its `length`.
 *
 * @throws TypeError if `octets` is not a `Uint8Array`
 * @throws RangeError if `from` and `to` are not a range of the bytes
 */
export function utf16Length(octets: Uint8Array, from = 0, to: number = octets.length): number {
  checkOctets(octets, from, to);
  return decodedCount(octets, from, to, true);
}

/**
 * The index of the first unpaired surrogate in `text` from `from` to `to`, or -1 if there is
 * none. A pair is judged within the range, so a high surrogate at `to - 1` is unpaired. A text
 * with no unpaired surrogate is well formed, and is exactly what UTF-8 can encode without
 * substituting U+FFFD.
 *
 * @throws RangeError if `from` and `to` are not a range of the text
 */
export function loneSurrogateIndex(text: string, from = 0, to: number = text.length): number {
  checkRange(text, from, to);
  return loneSurrogateAt(text, from, to);
}

/**
 * Whether the code unit at `index` is an unpaired surrogate: a high surrogate with no low one
 * after it, or a low surrogate with no high one before it. False for any other unit, and for an
 * index outside the text.
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function isLoneSurrogateAt(text: string, index: number): boolean {
  const unit = text.charCodeAt(index);
  if (isHighSurrogate(unit)) {
    return !isLowSurrogate(text.charCodeAt(index + 1));
  }
  return isLowSurrogate(unit) && !isHighSurrogate(text.charCodeAt(index - 1));
}

/**
 * The index `utf16Index`, counted in UTF-16 code units, as a count of code points: the number
 * of code points before it. An index between the two halves of a surrogate pair counts the high
 * half as a code point of its own, as `codePointLength(text, 0, utf16Index)` does.
 *
 * @throws RangeError if `utf16Index` is not an integer from 0 to the text's length
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function utf16ToCodePointIndex(text: string, utf16Index: number): number {
  checkRange(text, 0, utf16Index);
  return codePointCount(text, 0, utf16Index);
}

/**
 * The index `codePointIndex`, counted in code points, as an index in UTF-16 code units: where
 * that code point starts, or the text's length for the index just past its last code point.
 * Each call reads the text from its start.
 *
 * @throws RangeError if `codePointIndex` is not an integer from 0 to the text's number of code
 *   points
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function codePointToUtf16Index(text: string, codePointIndex: number): number {
  checkRange(text, 0, 0);
  if (!(Number.isInteger(codePointIndex) && codePointIndex >= 0)) {
    throw new RangeError(`${String(codePointIndex)} is not an index`);
  }
  let i = 0;
  for (let n = 0; n < codePointIndex; n++) {
    if (i >= text.length) {
      throw new RangeError(
        `code point ${String(codePointIndex)} is past the end of a text of ${String(n)}`,
      );
    }
    i += isPairAt(text, i, text.length) ? 2 : 1;
  }
  return i;
}
