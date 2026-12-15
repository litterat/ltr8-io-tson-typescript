import {
  checkIndex,
  checkOctets,
  checkRange,
  checkString,
  codePointCount,
  decodedCount,
  isHighSurrogate,
  isLowSurrogate,
  loneSurrogateAt,
  rangeAndIndex,
  unitOfCodePoint,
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
 * Where the code point at `codePointIndex` of `text`, or of its range from `from` to `to`, starts,
 * as an index into `text` in UTF-16 code units, or `to` for the index just past the range's last
 * code point. It is the index a string takes for a position stated in code points.
 * `codePointIndex` counts from `from`, and a lone surrogate is a code point of its own. Each call
 * reads the range from `from`.
 *
 * @throws TypeError if `text` is not a string
 * @throws RangeError if `codePointIndex` is not an integer from 0 to the range's number of code
 *   points, or `from` and `to` are not a range of the text
 */
export function utf16Index(text: string, codePointIndex: number): number;
export function utf16Index(text: string, from: number, to: number, codePointIndex: number): number;
export function utf16Index(text: string, ...args: readonly number[]): number {
  checkString(text, 0, 0);
  const [from, to, codePointIndex] = rangeAndIndex(text, args);
  checkIndex(codePointIndex, 0, Number.MAX_SAFE_INTEGER, 'code-point');
  const index = unitOfCodePoint(text, from, to, codePointIndex);
  if (index < 0) {
    throw new RangeError(
      `the code-point index ${String(codePointIndex)} is past the ` +
        `${String(codePointCount(text, from, to))} code points ` +
        `from ${String(from)} to ${String(to)}`,
    );
  }
  return index;
}
