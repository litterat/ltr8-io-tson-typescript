import type {
  ComplexForm,
  ExponentPart,
  HexFloatForm,
  NumberForm,
  NumberRadix,
  NumberSign,
  RationalForm,
} from './forms.js';

/**
 * The scanner every entry point reads through: one function per rule of the grammar, each
 * reading the text from a position and answering the position after its rule, or `~i` where no
 * text of the rule continues with what stands at `i`, the end of the text included.
 *
 * It is written by hand because a grammar stated as a regular expression is stated in a dialect
 * no other language shares, and a port copies the dialect with the grammar. Each function reads
 * as its rule and ports as one.
 *
 * Each rule commits on the character that opens an optional part (a point, an exponent's `e`, a
 * radix prefix, a separator, the middle sign of a complex number) and does not go back past it.
 * An entry point that reads the whole text would refuse a text that needs going back either
 * way, since none of those characters can follow a complete rule; committing is what makes the
 * index of a refusal the first character no text of the rule continues with, so that every
 * character before it is as the grammar requires. A grammar's `scan`, which reads a number out
 * of a larger text, answers the commit as it stands: `1.x` is refused at its `x`, not read as
 * `1`.
 *
 * A switch that is off removes its alternative and nothing else: its character is then one no
 * rule continues with, so a text two grammars both read is read to one form.
 *
 * The text is addressed by UTF-16 unit. Every character the grammar admits is ASCII, so a unit
 * of any other character, a surrogate among them, is one no rule continues with, and an index
 * of a refusal counts the same in units, in code points and in UTF-8 octets.
 *
 * The `*Form` functions decompose a text a rule has read in full, by the same rules.
 */

/** The five switches of a grammar, each decided. */
export interface Switches {
  readonly allowPlusSign: boolean;
  readonly allowLeadingPoint: boolean;
  readonly allowSeparators: boolean;
  readonly allowRadixPrefixes: boolean;
  readonly allowSpecialValues: boolean;
}

type Radix = 2 | 8 | 10 | 16;

/** What {@link refusal} answers where the rule read the whole text. */
export const MATCH = -1;

const PLUS = 0x2b;
const MINUS = 0x2d;
const POINT = 0x2e;
const SLASH = 0x2f;
const ZERO = 0x30;
const ONE = 0x31;
const NINE = 0x39;
const SEPARATOR = 0x5f;
const UPPER_E = 0x45;
const UPPER_P = 0x50;
const LOWER_E = 0x65;
const LOWER_I = 0x69;
const LOWER_J = 0x6a;
const LOWER_N = 0x6e;
const LOWER_P = 0x70;

/** The index the result of a rule refuses `text` at, or {@link MATCH} where it read all of it. */
export function refusal(result: number, text: string): number {
  if (result < 0) {
    return ~result;
  }
  return result === text.length ? MATCH : result;
}

// -- Characters -------------------------------------------------------------------------------

/** `DIGIT`, `HEXDIG`, `ODIGIT` and `BDIGIT`, by radix. The end of a text is the unit `NaN`. */
export function isDigit(unit: number, radix: Radix): boolean {
  switch (radix) {
    case 10:
      return unit >= ZERO && unit <= NINE;
    case 16:
      return (
        (unit >= ZERO && unit <= NINE) ||
        (unit >= 0x61 && unit <= 0x66) ||
        (unit >= 0x41 && unit <= 0x46)
      );
    case 8:
      return unit >= ZERO && unit <= 0x37;
    case 2:
      return unit === ZERO || unit === ONE;
  }
}

/** Whether `unit` stands at `at`: never at the end, where `charCodeAt` answers `NaN`. */
function is(t: string, at: number, unit: number): boolean {
  return t.charCodeAt(at) === unit;
}

/** `word` at `at`, or `~i` at its first character not there. */
function word(t: string, at: number, expected: string): number {
  for (let k = 0; k < expected.length; k++) {
    if (!is(t, at + k, expected.charCodeAt(k))) {
      return ~(at + k);
    }
  }
  return at + expected.length;
}

// -- Digits and signs -------------------------------------------------------------------------

/** `digits = digit *( [sep] digit )` in `radix`: a separator is a promise of the digit after it. */
function digits(t: string, at: number, radix: Radix, g: Switches): number {
  if (!isDigit(t.charCodeAt(at), radix)) {
    return ~at;
  }
  at += 1;
  for (;;) {
    const unit = t.charCodeAt(at);
    if (isDigit(unit, radix)) {
      at += 1;
    } else if (unit === SEPARATOR && g.allowSeparators) {
      if (!isDigit(t.charCodeAt(at + 1), radix)) {
        return ~(at + 1);
      }
      at += 2;
    } else {
      return at;
    }
  }
}

/** `decimal-natural = "0" / nonzero-digit *( [sep] DIGIT )`: nothing continues a leading `0`. */
function decimalNatural(t: string, at: number, g: Switches): number {
  if (is(t, at, ZERO)) {
    return at + 1;
  }
  return denominator(t, at, g);
}

/** `denominator = nonzero-digit *( [sep] DIGIT )`. */
function denominator(t: string, at: number, g: Switches): number {
  const unit = t.charCodeAt(at);
  if (!(unit >= ONE && unit <= NINE)) {
    return ~at;
  }
  return digits(t, at, 10, g);
}

/** `lead-sign`: past a `-`, or a `+` where the grammar allows it. */
function leadSign(t: string, at: number, g: Switches): number {
  return is(t, at, MINUS) || (g.allowPlusSign && is(t, at, PLUS)) ? at + 1 : at;
}

/** `sign = "+" / "-"`: an exponent's, and the one between the parts of a complex number. */
function sign(t: string, at: number): number {
  return is(t, at, PLUS) || is(t, at, MINUS) ? at + 1 : at;
}

/** `[exponent]`, `exponent = ( "e" / "E" ) [sign] digits`. */
function optionalExponent(t: string, at: number, g: Switches): number {
  if (!is(t, at, LOWER_E) && !is(t, at, UPPER_E)) {
    return at;
  }
  return digits(t, sign(t, at + 1), 10, g);
}

/** The radix a `0x`, `0o` or `0b` at `at` names, or 0. The letters are lower case only. */
export function radixPrefix(t: string, at: number): 0 | 2 | 8 | 16 {
  if (!is(t, at, ZERO)) {
    return 0;
  }
  switch (t.charCodeAt(at + 1)) {
    case 0x78:
      return 16;
    case 0x6f:
      return 8;
    case 0x62:
      return 2;
    default:
      return 0;
  }
}

// -- number = special-value / based-integer / float / integer ---------------------------------

/**
 * `number`. Its four alternatives are told apart by the character after the sign: a point opens
 * a special value or a float with no integer part, a radix prefix a based integer, and a decimal
 * digit an integer or a float.
 */
export function number(t: string, at: number, g: Switches): number {
  const s = leadSign(t, at, g);
  if (is(t, s, POINT)) {
    return pointLeading(t, s, g, s > at);
  }
  if (g.allowRadixPrefixes) {
    const radix = radixPrefix(t, s);
    if (radix !== 0) {
      return digits(t, s + 2, radix, g);
    }
  }
  let i = decimalNatural(t, s, g);
  if (i >= 0 && is(t, i, POINT)) {
    i = digits(t, i + 1, 10, g);
  }
  return i < 0 ? i : optionalExponent(t, i, g);
}

/**
 * What a leading point opens: `.nan`, `.inf`, `.infinity`, or `"." digits [ exponent ]`. `.nan`
 * is never signed: `special-value = [lead-sign] infinity / ".nan"`.
 */
function pointLeading(t: string, at: number, g: Switches, signed: boolean): number {
  if (!g.allowLeadingPoint && !g.allowSpecialValues) {
    return ~at;
  }
  let i = at + 1;
  if (g.allowSpecialValues && is(t, i, LOWER_I)) {
    i = word(t, i, 'inf');
    return i >= 0 && is(t, i, LOWER_I) ? word(t, i, 'inity') : i;
  }
  if (g.allowSpecialValues && !signed && is(t, i, LOWER_N)) {
    return word(t, i, 'nan');
  }
  if (!g.allowLeadingPoint) {
    return ~i;
  }
  i = digits(t, i, 10, g);
  return i < 0 ? i : optionalExponent(t, i, g);
}

// -- The forms read only through their own entry points ---------------------------------------

/**
 * `hex-float`. Its `0x` and its leading point are the form's own, and no switch governs either.
 */
export function hexFloat(t: string, at: number, g: Switches): number {
  let i = word(t, leadSign(t, at, g), '0x');
  if (i < 0) {
    return i;
  }
  if (is(t, i, POINT)) {
    i = digits(t, i + 1, 16, g);
  } else {
    i = digits(t, i, 16, g);
    if (i >= 0 && is(t, i, POINT)) {
      i = digits(t, i + 1, 16, g);
    }
  }
  if (i < 0) {
    return i;
  }
  if (!is(t, i, LOWER_P) && !is(t, i, UPPER_P)) {
    return ~i;
  }
  return digits(t, sign(t, i + 1), 10, g);
}

/**
 * `binary32 = number / hex-float`, of the whole text from `at`: its end where either rule reads
 * all of it, and otherwise `~i` at the end of the longer prefix either rule begins with. The two
 * read no text in common, since a hex float's `p` is no digit of a based integer.
 */
export function binary32(t: string, at: number, g: Switches): number {
  const asNumber = number(t, at, g);
  if (asNumber === t.length) {
    return asNumber;
  }
  const asHexFloat = hexFloat(t, at, g);
  if (asHexFloat === t.length) {
    return asHexFloat;
  }
  return ~Math.max(stopped(asNumber), stopped(asHexFloat));
}

/** The index a rule that read part of a text stopped at: its end, or where it refused. */
function stopped(result: number): number {
  return result < 0 ? ~result : result;
}

/** `rational = [lead-sign] decimal-natural "/" denominator`. */
export function rational(t: string, at: number, g: Switches): number {
  const i = decimalNatural(t, leadSign(t, at, g), g);
  if (i < 0) {
    return i;
  }
  return is(t, i, SLASH) ? denominator(t, i + 1, g) : ~i;
}

/** `magnitude = decimal-natural [ "." digits ] [ exponent ] / "." digits [ exponent ]`. */
function magnitude(t: string, at: number, g: Switches): number {
  let i: number;
  if (is(t, at, POINT)) {
    if (!g.allowLeadingPoint) {
      return ~at;
    }
    i = digits(t, at + 1, 10, g);
  } else {
    i = decimalNatural(t, at, g);
    if (i >= 0 && is(t, i, POINT)) {
      i = digits(t, i + 1, 10, g);
    }
  }
  return i < 0 ? i : optionalExponent(t, i, g);
}

/** `complex = [lead-sign] magnitude sign magnitude imag-unit / [lead-sign] magnitude imag-unit`. */
export function complex(t: string, at: number, g: Switches): number {
  let i = magnitude(t, leadSign(t, at, g), g);
  if (i >= 0 && (is(t, i, PLUS) || is(t, i, MINUS))) {
    i = magnitude(t, i + 1, g);
  }
  if (i < 0) {
    return i;
  }
  return is(t, i, LOWER_I) || is(t, i, LOWER_J) ? i + 1 : ~i;
}

// -- The forms of a text read in full ---------------------------------------------------------

function signAt(t: string, at: number): { readonly sign?: NumberSign } {
  if (is(t, at, PLUS)) {
    return { sign: 'PLUS' };
  }
  return is(t, at, MINUS) ? { sign: 'MINUS' } : {};
}

const RADIX_NAMES: Readonly<Record<2 | 8 | 16, NumberRadix>> = {
  16: 'HEX',
  8: 'OCTAL',
  2: 'BINARY',
};

/** The exponent whose `e` or `p` is at `at`, and which ends the text. */
function exponentAt(t: string, at: number): ExponentPart {
  const from = sign(t, at + 1);
  return Object.freeze({ ...(from > at + 1 ? signAt(t, at + 1) : {}), digits: t.slice(from) });
}

/** The form of `t`, which {@link number} has read in full. */
export function numberForm(t: string, g: Switches): NumberForm {
  const signed = signAt(t, 0);
  const s = signed.sign === undefined ? 0 : 1;
  if (is(t, s, POINT) && !isDigit(t.charCodeAt(s + 1), 10)) {
    return Object.freeze({
      kind: 'SPECIAL_VALUE',
      ...signed,
      special: is(t, s + 1, LOWER_N) ? 'NAN' : 'INFINITY',
    });
  }
  const radix = g.allowRadixPrefixes ? radixPrefix(t, s) : 0;
  if (radix !== 0) {
    return Object.freeze({
      kind: 'BASED_INTEGER',
      ...signed,
      radix: RADIX_NAMES[radix],
      digits: t.slice(s + 2),
    });
  }
  let i = is(t, s, POINT) ? s : decimalNatural(t, s, g);
  if (i === t.length) {
    return Object.freeze({ kind: 'INTEGER', ...signed, digits: t.slice(s) });
  }
  const integerPart = i > s ? { integerPart: t.slice(s, i) } : {};
  let fraction: { readonly fractionDigits?: string } = {};
  if (is(t, i, POINT)) {
    const end = digits(t, i + 1, 10, g);
    fraction = { fractionDigits: t.slice(i + 1, end) };
    i = end;
  }
  const exponent = i < t.length ? { exponent: exponentAt(t, i) } : {};
  return Object.freeze({ kind: 'FLOAT', ...signed, ...integerPart, ...fraction, ...exponent });
}

/** The form of `t`, which {@link hexFloat} has read in full. */
export function hexFloatForm(t: string, g: Switches): HexFloatForm {
  const signed = signAt(t, 0);
  let i = (signed.sign === undefined ? 0 : 1) + 2;
  let integer: { readonly integerDigits?: string } = {};
  if (!is(t, i, POINT)) {
    const end = digits(t, i, 16, g);
    integer = { integerDigits: t.slice(i, end) };
    i = end;
  }
  let fraction: { readonly fractionDigits?: string } = {};
  if (is(t, i, POINT)) {
    const end = digits(t, i + 1, 16, g);
    fraction = { fractionDigits: t.slice(i + 1, end) };
    i = end;
  }
  return Object.freeze({ ...signed, ...integer, ...fraction, exponent: exponentAt(t, i) });
}

/** The form of `t`, which {@link rational} has read in full. */
export function rationalForm(t: string, g: Switches): RationalForm {
  const signed = signAt(t, 0);
  const s = signed.sign === undefined ? 0 : 1;
  const slash = decimalNatural(t, s, g);
  return Object.freeze({
    ...signed,
    numerator: t.slice(s, slash),
    denominator: t.slice(slash + 1),
  });
}

/** The form of `t`, which {@link complex} has read in full. */
export function complexForm(t: string, g: Switches): ComplexForm {
  const signed = signAt(t, 0);
  const s = signed.sign === undefined ? 0 : 1;
  const unit = t.length - 1;
  const i = magnitude(t, s, g);
  if (i === unit) {
    return Object.freeze({
      ...(signed.sign === undefined ? {} : { imaginarySign: signed.sign }),
      imaginaryMagnitude: t.slice(s, i),
    });
  }
  const middle = signAt(t, i);
  return Object.freeze({
    ...(signed.sign === undefined ? {} : { realSign: signed.sign }),
    realMagnitude: t.slice(s, i),
    ...(middle.sign === undefined ? {} : { imaginarySign: middle.sign }),
    imaginaryMagnitude: t.slice(i + 1, unit),
  });
}
