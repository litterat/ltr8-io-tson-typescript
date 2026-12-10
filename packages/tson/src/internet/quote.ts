/** The UTF-16 units of a text a message quotes at most; past that, the fault is not in the rest. */
const QUOTED = 40;

/**
 * `text` in double quotes for a message: at most its first 40 UTF-16 units, each one outside
 * printable ASCII, and `"` and `\`, written as `\uXXXX`, so that no text can break, forge or
 * reorder a line of a log the message is written to.
 *
 * It escapes by UTF-16 unit and not by code point, so that a lone surrogate, and the half of a
 * pair the 40th unit cuts, are written as what they are.
 */
export function quote(text: string): string {
  const end = Math.min(text.length, QUOTED);
  let out = '"';
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c) {
      out += text.charAt(i);
    } else {
      out += `\\u${unit.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return end < text.length ? `${out}..."` : `${out}"`;
}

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
