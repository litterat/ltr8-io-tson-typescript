/** `U+XXXX` for a code point, in at least four hexadecimal digits. */
export function codePointName(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** Refuses an argument that is not a string, as every function that reads text does at entry. */
export function requireString(text: unknown, name = 'text'): asserts text is string {
  if (typeof text !== 'string') {
    throw new TypeError(`${name} must be a string`);
  }
}
