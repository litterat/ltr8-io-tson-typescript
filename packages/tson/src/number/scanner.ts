import type {
  BasedIntegerForm,
  ComplexForm,
  ExponentPart,
  FloatForm,
  HexFloatForm,
  NumberForm,
  NumberSign,
  RationalForm,
} from './forms.js';

/**
 * The scanner: one function per rule of the grammar, each reading at a cursor and moving it past
 * what it read.
 *
 * It is written by hand because a grammar stated as a regular expression is stated in a dialect
 * no other language shares, and a port copies the dialect with the grammar. Each function reads
 * as its rule and ports as one.
 *
 * The cursor backtracks only where a part of the grammar can begin and then fail: an exponent, a
 * radix prefix, a fraction inside a complex number's magnitude, and a complex number's two-part
 * form. Everywhere else the unit at the cursor decides, since a run of digits is taken whole and
 * nothing that may follow one is a digit.
 *
 * A switch that is off removes its alternative and nothing else: its opening character is then
 * one no rule starts with, the same backtracking leaves the same cursor, and so a text two
 * grammars both read is read to one form.
 *
 * The text is addressed by UTF-16 unit. Every character the grammar admits is ASCII, so a unit
 * of any other character, a surrogate among them, is a unit no rule matches.
 */

/** The five switches of a grammar, each decided. */
export interface Switches {
  readonly allowPlusSign: boolean;
  readonly allowLeadingPoint: boolean;
  readonly allowSeparators: boolean;
  readonly allowRadixPrefixes: boolean;
  readonly allowSpecialValues: boolean;
}

interface Cursor {
  readonly text: string;
  readonly switches: Switches;
  at: number;
}

type Radix = 2 | 8 | 10 | 16;

const PLUS = 0x2b;
const MINUS = 0x2d;
const POINT = 0x2e;
const SLASH = 0x2f;
const ZERO = 0x30;
const ONE = 0x31;
const NINE = 0x39;
const SEPARATOR = 0x5f;

// -- The cursor -------------------------------------------------------------------------------

function atEnd(cursor: Cursor): boolean {
  return cursor.at >= cursor.text.length;
}

/** The unit at the cursor, or -1 at the end, which is no character's. */
function peek(cursor: Cursor): number {
  return cursor.at < cursor.text.length ? cursor.text.charCodeAt(cursor.at) : -1;
}

/** Moves past `unit` if it is the one at the cursor. */
function take(cursor: Cursor, unit: number): boolean {
  if (peek(cursor) === unit) {
    cursor.at += 1;
    return true;
  }
  return false;
}

/** Moves past `word` if the cursor is on it. */
function takeWord(cursor: Cursor, word: string): boolean {
  if (cursor.text.startsWith(word, cursor.at)) {
    cursor.at += word.length;
    return true;
  }
  return false;
}

// -- Digits -----------------------------------------------------------------------------------

/** `DIGIT`, `HEXDIG`, `ODIGIT` and `BDIGIT`, by radix. */
function isDigit(unit: number, radix: Radix): boolean {
  switch (radix) {
    case 10:
      return unit >= ZERO && unit <= NINE;
    case 16:
      return (
        (unit >= ZERO && unit <= NINE) ||
        (unit >= 0x41 && unit <= 0x46) ||
        (unit >= 0x61 && unit <= 0x66)
      );
    case 8:
      return unit >= ZERO && unit <= 0x37;
    case 2:
      return unit === ZERO || unit === ONE;
  }
}

/**
 * `digits = DIGIT *( [sep] DIGIT )`, and `hex-digits`, `octal-digits` and `binary-digits`, by
 * radix. A separator stands between two digits, so it is taken only with the digit that follows
 * it. `undefined`, the cursor where it was, when the cursor is not on a digit.
 */
function digits(cursor: Cursor, radix: Radix): string | undefined {
  const { text } = cursor;
  const start = cursor.at;
  if (!isDigit(peek(cursor), radix)) {
    return undefined;
  }
  cursor.at += 1;
  while (cursor.at < text.length) {
    const unit = text.charCodeAt(cursor.at);
    if (isDigit(unit, radix)) {
      cursor.at += 1;
    } else if (
      unit === SEPARATOR &&
      cursor.switches.allowSeparators &&
      cursor.at + 1 < text.length &&
      isDigit(text.charCodeAt(cursor.at + 1), radix)
    ) {
      cursor.at += 2;
    } else {
      break;
    }
  }
  return text.slice(start, cursor.at);
}

/** `decimal-natural = "0" / ( nonzero-digit *( [sep] DIGIT ) )`: no leading zero. */
function decimalNatural(cursor: Cursor): string | undefined {
  if (take(cursor, ZERO)) {
    return '0';
  }
  return denominator(cursor);
}

/** `denominator = nonzero-digit *( [sep] DIGIT )`: a natural that is not `0` and has no leading zero. */
function denominator(cursor: Cursor): string | undefined {
  const unit = peek(cursor);
  if (unit < ONE || unit > NINE) {
    return undefined;
  }
  return digits(cursor, 10);
}

// -- Signs and exponents ----------------------------------------------------------------------

/** `lead-sign`: the sign a number opens with, which is `+` only where the grammar allows it. */
function leadSign(cursor: Cursor): NumberSign | undefined {
  if (cursor.switches.allowPlusSign && take(cursor, PLUS)) {
    return 'PLUS';
  }
  if (take(cursor, MINUS)) {
    return 'MINUS';
  }
  return undefined;
}

/** `sign = "+" / "-"`: an exponent's, and the one between a complex number's parts. */
function sign(cursor: Cursor): NumberSign | undefined {
  if (take(cursor, PLUS)) {
    return 'PLUS';
  }
  if (take(cursor, MINUS)) {
    return 'MINUS';
  }
  return undefined;
}

function exponentPart(partSign: NumberSign | undefined, partDigits: string): ExponentPart {
  return Object.freeze(
    partSign === undefined ? { digits: partDigits } : { sign: partSign, digits: partDigits },
  );
}

/**
 * `exponent = ( "e" / "E" ) [sign] digits`. Where what follows the letter is no exponent the
 * cursor is put back before the letter: `3e` is the integer `3` and a letter after it, which the
 * whole-text rule then refuses, and `4ei` is no complex number.
 */
function exponent(cursor: Cursor): ExponentPart | undefined {
  return exponentAfter(cursor, 0x65, 0x45);
}

/** `hex-exponent = ( "p" / "P" ) [sign] digits`. */
function hexExponent(cursor: Cursor): ExponentPart | undefined {
  return exponentAfter(cursor, 0x70, 0x50);
}

function exponentAfter(cursor: Cursor, lower: number, upper: number): ExponentPart | undefined {
  const mark = cursor.at;
  if (!take(cursor, lower) && !take(cursor, upper)) {
    return undefined;
  }
  const exponentSign = sign(cursor);
  const exponentDigits = digits(cursor, 10);
  if (exponentDigits === undefined) {
    cursor.at = mark;
    return undefined;
  }
  return exponentPart(exponentSign, exponentDigits);
}

// -- number = special-value / based-integer / float / integer ---------------------------------

function floatForm(
  floatSign: NumberSign | undefined,
  integerPart: string | undefined,
  fractionDigits: string | undefined,
  exponentOf: ExponentPart | undefined,
): FloatForm {
  const form: {
    kind: 'FLOAT';
    sign?: NumberSign;
    integerPart?: string;
    fractionDigits?: string;
    exponent?: ExponentPart;
  } = { kind: 'FLOAT' };
  if (floatSign !== undefined) form.sign = floatSign;
  if (integerPart !== undefined) form.integerPart = integerPart;
  if (fractionDigits !== undefined) form.fractionDigits = fractionDigits;
  if (exponentOf !== undefined) form.exponent = exponentOf;
  return Object.freeze(form);
}

/**
 * One `number`. The four alternatives differ at the unit after the sign, so one is chosen and
 * none is tried in turn: a point opens a special value or a float with no integer part, a radix
 * prefix a based integer, and a decimal digit an integer or a float by what follows it.
 */
function number(cursor: Cursor): NumberForm | undefined {
  const leading = leadSign(cursor);

  if (peek(cursor) === POINT) {
    return pointLeading(cursor, leading);
  }
  const based = basedInteger(cursor, leading);
  if (based !== undefined) {
    return based;
  }

  const integerPart = decimalNatural(cursor);
  if (integerPart === undefined) {
    return undefined;
  }
  if (take(cursor, POINT)) {
    const fraction = digits(cursor, 10);
    if (fraction === undefined) {
      return undefined;
    }
    return floatForm(leading, integerPart, fraction, exponent(cursor));
  }
  const exponentOf = exponent(cursor);
  if (exponentOf !== undefined) {
    return floatForm(leading, integerPart, undefined, exponentOf);
  }
  return Object.freeze(
    leading === undefined
      ? { kind: 'INTEGER', digits: integerPart }
      : { kind: 'INTEGER', sign: leading, digits: integerPart },
  );
}

/**
 * What a point can open: `special-value = [lead-sign] infinity / ".nan"`, or the float
 * `"." digits [ exponent ]`. `.infinity` is tried before `.inf`, which it begins with. `.nan`
 * is read only where no sign came before it: in the rule the sign belongs to the infinity.
 */
function pointLeading(cursor: Cursor, leading: NumberSign | undefined): NumberForm | undefined {
  if (cursor.switches.allowSpecialValues) {
    if (leading === undefined && takeWord(cursor, '.nan')) {
      return Object.freeze({ kind: 'SPECIAL_VALUE', special: 'NAN' });
    }
    if (takeWord(cursor, '.infinity') || takeWord(cursor, '.inf')) {
      return Object.freeze(
        leading === undefined
          ? { kind: 'SPECIAL_VALUE', special: 'INFINITY' }
          : { kind: 'SPECIAL_VALUE', sign: leading, special: 'INFINITY' },
      );
    }
  }
  if (!cursor.switches.allowLeadingPoint || !take(cursor, POINT)) {
    return undefined;
  }
  const fraction = digits(cursor, 10);
  if (fraction === undefined) {
    return undefined;
  }
  return floatForm(leading, undefined, fraction, exponent(cursor));
}

/**
 * `based-integer = [lead-sign] ( "0x" hex-digits / "0o" octal-digits / "0b" binary-digits )`.
 * A prefix whose digits do not follow is put back, so that the decimal alternative sees the `0`
 * it begins with: `0o9` is then the integer `0` and more after it, and no number.
 */
function basedInteger(
  cursor: Cursor,
  leading: NumberSign | undefined,
): BasedIntegerForm | undefined {
  if (!cursor.switches.allowRadixPrefixes) {
    return undefined;
  }
  const mark = cursor.at;
  const radix = radixPrefix(cursor);
  if (radix === 0) {
    return undefined;
  }
  const radixDigits = digits(cursor, radix);
  if (radixDigits === undefined) {
    cursor.at = mark;
    return undefined;
  }
  const named = radix === 16 ? 'HEX' : radix === 8 ? 'OCTAL' : 'BINARY';
  return Object.freeze(
    leading === undefined
      ? { kind: 'BASED_INTEGER', radix: named, digits: radixDigits }
      : { kind: 'BASED_INTEGER', sign: leading, radix: named, digits: radixDigits },
  );
}

/** The radix of the prefix at the cursor, moved past, or 0 where there is none. Lower case only. */
function radixPrefix(cursor: Cursor): 0 | 2 | 8 | 16 {
  if (takeWord(cursor, '0x')) {
    return 16;
  }
  if (takeWord(cursor, '0o')) {
    return 8;
  }
  if (takeWord(cursor, '0b')) {
    return 2;
  }
  return 0;
}

// -- The forms read only through their own entry points ---------------------------------------

/**
 * `hex-float = [lead-sign] "0x" hex-digits [ "." hex-digits ] hex-exponent
 *            / [lead-sign] "0x" "." hex-digits hex-exponent`.
 */
function hexFloat(cursor: Cursor): HexFloatForm | undefined {
  const leading = leadSign(cursor);
  if (radixPrefix(cursor) !== 16) {
    return undefined;
  }
  let integerDigits: string | undefined;
  let fractionDigits: string | undefined;
  if (take(cursor, POINT)) {
    fractionDigits = digits(cursor, 16);
    if (fractionDigits === undefined) {
      return undefined;
    }
  } else {
    integerDigits = digits(cursor, 16);
    if (integerDigits === undefined) {
      return undefined;
    }
    if (take(cursor, POINT)) {
      fractionDigits = digits(cursor, 16);
      if (fractionDigits === undefined) {
        return undefined;
      }
    }
  }
  const exponentOf = hexExponent(cursor);
  if (exponentOf === undefined) {
    return undefined;
  }
  const form: {
    sign?: NumberSign;
    integerDigits?: string;
    fractionDigits?: string;
    exponent: ExponentPart;
  } = { exponent: exponentOf };
  if (leading !== undefined) form.sign = leading;
  if (integerDigits !== undefined) form.integerDigits = integerDigits;
  if (fractionDigits !== undefined) form.fractionDigits = fractionDigits;
  return Object.freeze(form);
}

/** `rational = [lead-sign] decimal-natural "/" denominator`. */
function rational(cursor: Cursor): RationalForm | undefined {
  const leading = leadSign(cursor);
  const numerator = decimalNatural(cursor);
  if (numerator === undefined || !take(cursor, SLASH)) {
    return undefined;
  }
  const below = denominator(cursor);
  if (below === undefined) {
    return undefined;
  }
  return Object.freeze(
    leading === undefined
      ? { numerator, denominator: below }
      : { sign: leading, numerator, denominator: below },
  );
}

/**
 * `magnitude = decimal-natural [ "." digits ] [ exponent ] / "." digits [ exponent ]`, as the
 * text it spans. A point that no digit follows is put back and ends the magnitude before it.
 */
function magnitude(cursor: Cursor): string | undefined {
  const start = cursor.at;
  if (cursor.switches.allowLeadingPoint && take(cursor, POINT)) {
    if (digits(cursor, 10) === undefined) {
      cursor.at = start;
      return undefined;
    }
    exponent(cursor);
    return cursor.text.slice(start, cursor.at);
  }
  if (decimalNatural(cursor) === undefined) {
    return undefined;
  }
  const beforeFraction = cursor.at;
  if (take(cursor, POINT) && digits(cursor, 10) === undefined) {
    cursor.at = beforeFraction;
  }
  exponent(cursor);
  return cursor.text.slice(start, cursor.at);
}

/** `imag-unit = "i" / "j"`. */
function imaginaryUnit(cursor: Cursor): boolean {
  return take(cursor, 0x69) || take(cursor, 0x6a);
}

function complexForm(
  realSign: NumberSign | undefined,
  realMagnitude: string | undefined,
  imaginarySign: NumberSign | undefined,
  imaginaryMagnitude: string,
): ComplexForm {
  const form: {
    realSign?: NumberSign;
    realMagnitude?: string;
    imaginarySign?: NumberSign;
    imaginaryMagnitude: string;
  } = { imaginaryMagnitude };
  if (realSign !== undefined) form.realSign = realSign;
  if (realMagnitude !== undefined) form.realMagnitude = realMagnitude;
  if (imaginarySign !== undefined) form.imaginarySign = imaginarySign;
  return Object.freeze(form);
}

/**
 * `complex = [lead-sign] magnitude sign magnitude imag-unit / [lead-sign] magnitude imag-unit`,
 * to the end of the text. The two-part form is tried first: `1e+5i` is the second form, and is
 * seen to be only once the first has failed at the sign its exponent took.
 */
function complex(cursor: Cursor): ComplexForm | undefined {
  const start = cursor.at;
  const twoPart = complexTwoPart(cursor);
  if (twoPart !== undefined) {
    return twoPart;
  }
  cursor.at = start;

  const leading = leadSign(cursor);
  const imaginary = magnitude(cursor);
  if (imaginary === undefined || !imaginaryUnit(cursor) || !atEnd(cursor)) {
    return undefined;
  }
  return complexForm(undefined, undefined, leading, imaginary);
}

function complexTwoPart(cursor: Cursor): ComplexForm | undefined {
  const realSign = leadSign(cursor);
  const real = magnitude(cursor);
  if (real === undefined) {
    return undefined;
  }
  // The one sign of the grammar that is required: it is the operator between the parts.
  const imaginarySign = sign(cursor);
  if (imaginarySign === undefined) {
    return undefined;
  }
  const imaginary = magnitude(cursor);
  if (imaginary === undefined || !imaginaryUnit(cursor) || !atEnd(cursor)) {
    return undefined;
  }
  return complexForm(realSign, real, imaginarySign, imaginary);
}

// -- The whole text ---------------------------------------------------------------------------

/**
 * Reads `text` as `rule` in full: a scan that stops before the end is no match, and never a
 * match of the part read.
 */
function whole<T>(
  text: string,
  switches: Switches,
  rule: (cursor: Cursor) => T | undefined,
): T | undefined {
  const cursor: Cursor = { text, switches, at: 0 };
  const form = rule(cursor);
  return form !== undefined && atEnd(cursor) ? form : undefined;
}

/** The `number` that `text` is in full, under `switches`. */
export function scanNumber(text: string, switches: Switches): NumberForm | undefined {
  return whole(text, switches, number);
}

/** The `hex-float` that `text` is in full, under `switches`. */
export function scanHexFloat(text: string, switches: Switches): HexFloatForm | undefined {
  return whole(text, switches, hexFloat);
}

/** The `rational` that `text` is in full, under `switches`. */
export function scanRational(text: string, switches: Switches): RationalForm | undefined {
  return whole(text, switches, rational);
}

/** The `complex` that `text` is in full, under `switches`. */
export function scanComplex(text: string, switches: Switches): ComplexForm | undefined {
  return whole(text, switches, complex);
}
