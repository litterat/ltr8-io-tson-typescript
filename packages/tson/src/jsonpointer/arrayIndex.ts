/** 2^53 - 1 in decimal digits: the greatest index that has a value. */
const GREATEST = String(Number.MAX_SAFE_INTEGER);

/**
 * Whether `token`, a reference token decoded, is an array index by RFC 6901 section 4's
 * `array-index`: `0`, or one or more of the digits `0` to `9` of ASCII, the first not `0`. Of
 * any length: {@link jsonPointerArrayIndex} answers its value. It throws nothing: a value that
 * is no string is no index.
 */
export function isJsonPointerArrayIndex(token: string): boolean {
  if (typeof token !== 'string' || token.length === 0) {
    return false;
  }
  const first = token.charCodeAt(0);
  if (first === 0x30) {
    return token.length === 1;
  }
  for (let i = 0; i < token.length; i++) {
    const unit = token.charCodeAt(i);
    if (unit < 0x30 || unit > 0x39) {
      return false;
    }
  }
  return true;
}

/**
 * The value of the array index `token` is, from 0 to 2^53 - 1 (`Number.MAX_SAFE_INTEGER`), and
 * `undefined` where the token is not an array index or its value is greater. The bound is the
 * greatest integer every port of this library holds exactly, so an index past it has no value
 * in any of them; no array a JSON document holds reaches it. It throws nothing.
 */
export function jsonPointerArrayIndex(token: string): number | undefined {
  if (!isJsonPointerArrayIndex(token) || token.length > GREATEST.length) {
    return undefined;
  }
  // Of the same length, the digits order as the numbers do, and no number is made past the
  // bound, where it would not be exact.
  return token.length === GREATEST.length && token > GREATEST ? undefined : Number(token);
}

/**
 * Whether `token`, a reference token decoded, is `-`, which RFC 6901 section 4 makes the
 * element after an array's last: an element no array holds, so what it means is for an
 * application of JSON Pointer to say. It throws nothing.
 */
export function isJsonPointerAfterLast(token: string): boolean {
  return token === '-';
}
