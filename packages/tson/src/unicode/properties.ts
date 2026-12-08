import { hostProperty } from './host.js';

/**
 * The character properties a rule about names reads beside the identifier properties of
 * `xid.ts`, each the host's where a host answers it.
 */

const defaultIgnorable = hostProperty('Default_Ignorable_Code_Point');

/**
 * Whether `codePoint` is `Default_Ignorable_Code_Point` (`DerivedCoreProperties.txt`) in the
 * host's data: a character that renders as nothing where a font has no glyph for it -- a soft
 * hyphen, a joiner, a variation selector -- so that text holding one can read as the text
 * without it. No ASCII character is one.
 */
export function isDefaultIgnorable(codePoint: number): boolean {
  return codePoint >= 0x80 && defaultIgnorable(codePoint);
}

const whiteSpace = hostProperty('White_Space');

/**
 * Whether `codePoint` is `White_Space` (`PropList.txt`) in the host's data: the characters
 * Unicode counts as space, the no-break spaces among them.
 */
export function isWhitespace(codePoint: number): boolean {
  if (codePoint >>> 0 === codePoint && codePoint < 0x80) {
    return (codePoint >= 0x09 && codePoint <= 0x0d) || codePoint === 0x20;
  }
  return whiteSpace(codePoint);
}

/**
 * Whether `codePoint` is `Pattern_White_Space` (`PropList.txt`), the eleven characters a syntax
 * following UAX #31 R3 reads as space between tokens: U+0009..000D, U+0020, U+0085, U+200E
 * LEFT-TO-RIGHT MARK, U+200F RIGHT-TO-LEFT MARK, U+2028 and U+2029. Unicode's stability policy
 * makes the set immutable, so it is stated here and every host and version answers alike.
 */
export function isPatternWhitespace(codePoint: number): boolean {
  return (
    (codePoint >>> 0 === codePoint && codePoint >= 0x09 && codePoint <= 0x0d) ||
    codePoint === 0x20 ||
    codePoint === 0x85 ||
    codePoint === 0x200e ||
    codePoint === 0x200f ||
    codePoint === 0x2028 ||
    codePoint === 0x2029
  );
}
