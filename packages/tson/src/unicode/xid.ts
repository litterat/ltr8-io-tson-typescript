import { hostProperty } from './host.js';

/**
 * UAX #31's `XID_Start` and `XID_Continue`, and the `ID` properties they narrow, over the host's
 * character data.
 *
 * These are the properties themselves, which a host answers exactly. They are not a host's
 * identifier predicate: such a predicate admits the identifier-ignorable characters, so U+00AD,
 * U+2060, U+FEFF and the non-whitespace controls would reach a name.
 *
 * Which characters a property holds is the host's Unicode version's to say: a character a later
 * version assigns is in no property of a host that does not carry it.
 */

const ASCII_LIMIT = 0x80;

const xidStart = hostProperty('XID_Start');
const xidContinue = hostProperty('XID_Continue');
const idStart = hostProperty('ID_Start');
const idContinue = hostProperty('ID_Continue');
const decimalNumber = hostProperty('Nd');

/** Whether `codePoint` is an ASCII code point: a number that is no code point is not. */
function isAscii(codePoint: number): boolean {
  return codePoint >>> 0 === codePoint && codePoint < ASCII_LIMIT;
}

function isAsciiLetter(codePoint: number): boolean {
  const lower = codePoint | 0x20;
  return lower >= 0x61 && lower <= 0x7a;
}

function isAsciiDigit(codePoint: number): boolean {
  return codePoint >= 0x30 && codePoint <= 0x39;
}

/** Whether `codePoint` may start an identifier (UAX #31 `XID_Start`). */
export function isXidStart(codePoint: number): boolean {
  return isAscii(codePoint) ? isAsciiLetter(codePoint) : xidStart(codePoint);
}

/** Whether `codePoint` may continue an identifier (UAX #31 `XID_Continue`). */
export function isXidContinue(codePoint: number): boolean {
  return isAscii(codePoint)
    ? isAsciiLetter(codePoint) || isAsciiDigit(codePoint) || codePoint === 0x5f
    : xidContinue(codePoint);
}

/**
 * Whether `codePoint` has the Unicode property `ID_Start`: `XID_Start` plus the few characters
 * whose NFKC form is not an identifier. The base an identifier profile draws from when it asks for
 * `ID` rather than `XID` ([TSON-SCHEMA] §5.5).
 */
export function isIdStart(codePoint: number): boolean {
  return isAscii(codePoint) ? isAsciiLetter(codePoint) : idStart(codePoint);
}

/** Whether `codePoint` has the Unicode property `ID_Continue`; {@link isIdStart}'s peer. */
export function isIdContinue(codePoint: number): boolean {
  return isAscii(codePoint)
    ? isAsciiLetter(codePoint) || isAsciiDigit(codePoint) || codePoint === 0x5f
    : idContinue(codePoint);
}

/**
 * Whether `codePoint` is in general category `Nd`, decimal number.
 *
 * This is the Unicode category, not the ASCII digits: §7.5's unquoted-token profile admits any
 * `Nd` as an identifier start. The number grammar's digits are ASCII-only and are matched there
 * by code, not by this property.
 */
export function isNd(codePoint: number): boolean {
  return isAscii(codePoint) ? isAsciiDigit(codePoint) : decimalNumber(codePoint);
}
