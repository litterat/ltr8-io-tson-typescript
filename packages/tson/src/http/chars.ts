/**
 * The character classes of RFC 9110's field grammar and of RFC 6838's names, each judged on one
 * UTF-16 unit. Every class is within US-ASCII, so a unit of a character beyond it, half of a
 * surrogate pair included, is in none.
 */

export const HTAB = 0x09;
export const SPACE = 0x20;
export const DQUOTE = 0x22;
export const PLUS = 0x2b;
export const SEMICOLON = 0x3b;
export const EQUALS = 0x3d;
export const BACKSLASH = 0x5c;

function isAlphaNum(unit: number): boolean {
  return (
    (unit >= 0x61 && unit <= 0x7a) ||
    (unit >= 0x41 && unit <= 0x5a) ||
    (unit >= 0x30 && unit <= 0x39)
  );
}

/** RFC 6838's `restricted-name-first`: a letter or a digit. */
export function isRestrictedNameFirst(unit: number): boolean {
  return isAlphaNum(unit);
}

/** RFC 6838's `restricted-name-chars`: a letter, a digit or one of `! # $ & - ^ _ . +`. */
export function isRestrictedNameChar(unit: number): boolean {
  switch (unit) {
    case 0x21: // !
    case 0x23: // #
    case 0x24: // $
    case 0x26: // &
    case 0x2b: // +
    case 0x2d: // -
    case 0x2e: // .
    case 0x5e: // ^
    case 0x5f: // _
      return true;
    default:
      return isAlphaNum(unit);
  }
}

/**
 * RFC 9110's `tchar`, a character of a token: a letter, a digit or one of
 * `! # $ % & ' * + - . ^ _ ` | ~`, which is every visible ASCII character but the delimiters.
 */
export function isTchar(unit: number): boolean {
  switch (unit) {
    case 0x21: // !
    case 0x23: // #
    case 0x24: // $
    case 0x25: // %
    case 0x26: // &
    case 0x27: // '
    case 0x2a: // *
    case 0x2b: // +
    case 0x2d: // -
    case 0x2e: // .
    case 0x5e: // ^
    case 0x5f: // _
    case 0x60: // `
    case 0x7c: // |
    case 0x7e: // ~
      return true;
    default:
      return isAlphaNum(unit);
  }
}

/**
 * RFC 9110's `qdtext`, what a quoted string holds unescaped, without its `obs-text`: a tab, a
 * space, or a visible ASCII character other than `"` and `\`.
 */
export function isQdtext(unit: number): boolean {
  return (
    unit === HTAB ||
    unit === SPACE ||
    unit === 0x21 ||
    (unit >= 0x23 && unit <= 0x5b) ||
    (unit >= 0x5d && unit <= 0x7e)
  );
}

/**
 * What the `\` of RFC 9110's `quoted-pair` may escape, without its `obs-text`: a tab, a space
 * or a visible ASCII character.
 */
export function isQuotedPairChar(unit: number): boolean {
  return unit === HTAB || (unit >= SPACE && unit <= 0x7e);
}

/** Where the run of token characters beginning at `from` ends. */
export function tokenEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length && isTchar(text.charCodeAt(i))) {
    i++;
  }
  return i;
}

/**
 * The number of code points of the text over `[from, to)`: a character of two UTF-16 units is
 * one, and so is a surrogate that stands alone.
 */
export function codePointCount(text: string, from: number, to: number): number {
  let count = 0;
  for (let i = from; i < to; i++, count++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < to) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
      }
    }
  }
  return count;
}

/**
 * The text with each of `A` to `Z` as its lower-case letter and every other character as it is.
 * The host's `toLowerCase` also maps characters beyond ASCII onto ASCII letters (the Kelvin sign
 * onto `k`), which would make two names equal that no RFC compares as equal.
 */
export function asciiLowerCase(text: string): string {
  let i = 0;
  while (i < text.length && !isUpperCase(text.charCodeAt(i))) {
    i++;
  }
  if (i === text.length) {
    return text;
  }
  let out = text.slice(0, i);
  for (; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out += isUpperCase(unit) ? String.fromCharCode(unit + 0x20) : text.charAt(i);
  }
  return out;
}

function isUpperCase(unit: number): boolean {
  return unit >= 0x41 && unit <= 0x5a;
}
