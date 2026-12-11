import {
  constraintsOf,
  judge,
  judgeSpecial,
  numberOptionViolations,
  settledBounds,
  type Constraints,
  type NumberConstraintOptions,
} from './constraints.js';
import type { Decimal } from './decimal.js';
import {
  NumberConstraintError,
  NumberSyntaxError,
  type NumberConstraint,
  type NumberConstraintRefusal,
  type NumberRefusal,
  type NumberSyntaxReason,
  type NumberSyntaxRefusal,
} from './errors.js';
import { exactOf, type Exact } from './exact.js';
import type { ExponentPart, FloatForm, NumberForm } from './forms.js';
import { switchesOf, type NumberGrammar } from './grammar.js';
import { decimalFromNumber } from './narrowing.js';
import { MATCH, number, numberForm, refusal, type Switches } from './scanner.js';
import { floatFormExact, numberFormToBigInt, numberFormToNumber, plainDigits } from './values.js';

/**
 * The options of a number parser:
 *
 * - `grammar`: the grammar whose `number` the parser reads, one `numberGrammar` made.
 * - `allowIntegralDecimals`: whether a read of an integer takes a decimal whose value is an
 *   integer, `1.0` or `1e3`, refusing `1.5` still. Off unless given as `true`, and then every
 *   decimal is refused as an integer, whatever its value.
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax` and `multipleOf`: the values admitted, each an
 *   exact decimal ({@link NumberConstraintOptions}).
 */
export interface NumberParserOptions extends NumberConstraintOptions {
  readonly grammar: NumberGrammar;
  readonly allowIntegralDecimals?: boolean;
}

/**
 * Reads a `number` of its grammar straight to a value: a `number` that is an integer exactly, a
 * `bigint` of 64 bits, a `number` that is the nearest binary64, a `bigint` of any length, or a
 * {@link Decimal}. A radix prefix and separators read to the value they spell. Nothing is lost
 * silently: a read refuses what its target does not hold.
 *
 * | Read | Answers | Refuses |
 * |---|---|---|
 * | `parseSafeInteger` | the integer, a radix's included, as a `number` that is it exactly | `RANGE` outside -(2^53 - 1) to 2^53 - 1; `SPECIAL_VALUE`; `DECIMAL` for any decimal, or, with `allowIntegralDecimals`, one whose value is not an integer |
 * | `parseInt64` | the integer, a radix's included, as a `bigint` | `RANGE` outside -2^63 to 2^63 - 1; `SPECIAL_VALUE`; `DECIMAL` as `parseSafeInteger` |
 * | `parseNumber` | the binary64 nearest the value; a special value as what it says; `-0` and `-0.0` as `-0` | `RANGE` where the value rounds to an infinity |
 * | `parseBigInt` | the integer, a radix's included, exactly | `SPECIAL_VALUE`; `DECIMAL` as `parseSafeInteger`; `RANGE` past what a `bigint` is made to hold here |
 * | `parseDecimal` | the value exactly, with its digits as written (`1.50` is 150 and -2, `1e3` is 1 and 3); an integer, of any radix, with exponent 0 | `SPECIAL_VALUE`; `RANGE` where the exponent is outside -(2^31 - 1) to 2^31, a zero's included |
 *
 * Rounding to the nearest binary64 is accepted, to zero included: `1e-400` reads as `0` and
 * `-1e-400` as `-0`. With `allowIntegralDecimals`, `1.0`, `1e3` and `100e-2` read as integers;
 * the value is judged on its digits with the point moved by the exponent, so a zero with any
 * exponent is 0. A decimal's exponent is held to the scale every port of this library holds one
 * to, the count of its fraction digits less its exponent in 32 bits, so that the ports refuse
 * the same texts.
 *
 * **The constraints.** A value its target holds is then judged against the lower bound, `min` or
 * `exclusiveMin`, the upper, `max` or `exclusiveMax`, and then `multipleOf`, and is refused for
 * the first it breaks. Each judges the exact value the text writes, whatever the target, so the
 * five reads of one text agree on every verdict, and a value is a multiple where the division is
 * exact: `0.3` of `0.1`, `-7.5` of `2.5`. A `parseNumber` is so judged on its text and not on
 * the binary64 it answers: `0.1` is admitted under a `max` of 0.1 and is a multiple of 0.1,
 * though the binary64 nearest it is above 0.1 and no multiple of it, and `0.10000000000000001`,
 * which rounds to the same binary64, is refused. A value admitted under an exclusive bound may
 * so round onto it: `1e-400` under an `exclusiveMin` of 0 reads as `0`. `.nan` breaks every
 * bound, `.inf` every upper bound and `-.inf` every lower, and none is a multiple. A text the
 * read cannot take is refused for that first, with its reason: `1.5` read as an integer is
 * `DECIMAL` whatever the bounds.
 *
 * **A reader of text it does not trust.** No read multiplies out an exponent it has not judged.
 * `parseSafeInteger` and `parseInt64` build no more than 16 and 19 digits. `parseNumber` and
 * `parseDecimal` never write an exponent out, and their constraints are judged on the place of
 * the leading digit before any digit is, so `1e100000000` costs what `1e1` does. `parseBigInt`
 * with `allowIntegralDecimals` writes out every digit of the integer, so its cost grows with the
 * exponent, and it is protected by a bound on the side of the value, judged before the integer
 * is built: an upper bound refuses `1e100000000` and a lower bound `-1e100000000`. A
 * `multipleOf` alone does not protect it, nor does a bound on the other side; such a reader sets
 * both bounds, or reads to 64 bits.
 *
 * Each `parse...` answers the value, or throws a {@link NumberSyntaxError} with the reason and
 * the index, a {@link NumberConstraintError} naming the option that refuses the value, and a
 * `TypeError` for an argument that is not a string. Each `tryParse...` answers the value or
 * `undefined`, and throws nothing: an argument that is not a string is refused as any other.
 *
 * Each `...Refusal` answers why and where its `parse...` would refuse the text, as data and
 * without an error made, or `undefined` where the `parse...` would answer a value: the reason
 * and the index of the {@link NumberSyntaxError}, whether the grammar refuses the text
 * (`CHARACTER`, `END`) or the target its value (`DECIMAL`, `SPECIAL_VALUE`, `RANGE`), or the
 * constraint of the {@link NumberConstraintError}. `'reason' in refusal` tells the two apart.
 * It is named as its `parse...` is, less the `parse`: `int64Refusal` beside `parseInt64`. The
 * answer is frozen. It is the one read its `parse...` makes, so it costs what that costs, and
 * it throws a `TypeError` for an argument that is not a string.
 *
 * It is frozen, holds no state, and its reads may be called apart from it.
 */
export interface NumberParser {
  /**
   * The grammar read by, `allowIntegralDecimals` as decided, and each bound present only where
   * it was set, as a frozen copy; frozen.
   */
  readonly options: Readonly<NumberParserOptions & { readonly allowIntegralDecimals: boolean }>;

  /** The integer `text` names, as a `number` that is it exactly. */
  readonly parseSafeInteger: (text: string) => number;
  /** The integer `text` names, as a `number` that is it exactly, or `undefined`. */
  readonly tryParseSafeInteger: (text: string) => number | undefined;
  /** Why and where {@link parseSafeInteger} would refuse `text`, or `undefined` where it would not. */
  readonly safeIntegerRefusal: (text: string) => NumberRefusal | undefined;

  /** The integer `text` names, of -2^63 to 2^63 - 1. */
  readonly parseInt64: (text: string) => bigint;
  /** The integer `text` names, of -2^63 to 2^63 - 1, or `undefined`. */
  readonly tryParseInt64: (text: string) => bigint | undefined;
  /** Why and where {@link parseInt64} would refuse `text`, or `undefined` where it would not. */
  readonly int64Refusal: (text: string) => NumberRefusal | undefined;

  /** The binary64 nearest the value `text` names. */
  readonly parseNumber: (text: string) => number;
  /** The binary64 nearest the value `text` names, or `undefined`. */
  readonly tryParseNumber: (text: string) => number | undefined;
  /** Why and where {@link parseNumber} would refuse `text`, or `undefined` where it would not. */
  readonly numberRefusal: (text: string) => NumberRefusal | undefined;

  /** The integer `text` names, exactly. */
  readonly parseBigInt: (text: string) => bigint;
  /** The integer `text` names, exactly, or `undefined`. */
  readonly tryParseBigInt: (text: string) => bigint | undefined;
  /** Why and where {@link parseBigInt} would refuse `text`, or `undefined` where it would not. */
  readonly bigIntRefusal: (text: string) => NumberRefusal | undefined;

  /** The decimal `text` names, exactly, with its digits as written. */
  readonly parseDecimal: (text: string) => Decimal;
  /** The decimal `text` names, exactly, with its digits as written, or `undefined`. */
  readonly tryParseDecimal: (text: string) => Decimal | undefined;
  /** Why and where {@link parseDecimal} would refuse `text`, or `undefined` where it would not. */
  readonly decimalRefusal: (text: string) => NumberRefusal | undefined;

  /**
   * The first option `value` breaks, or `undefined` where every one admits it: the question a
   * read asks of the value its text writes, asked of a value already held.
   *
   * A `bigint` and a decimal are judged as the numbers they are. A `number` is judged as the
   * value its bits hold exactly, which is not the decimal it was written as: `0.1` is above a
   * `max` of 0.1. `NaN` and the infinities are judged as `.nan` and `.inf` are.
   *
   * @throws TypeError if `value` is not a `number`, a `bigint` or a decimal
   */
  readonly violation: (value: number | bigint | Decimal) => NumberConstraint | undefined;
}

/**
 * A read's refusal, held as a value so that a `tryParse...` builds no error: the data a
 * `...Refusal` answers, and what the error of a `parse...` is made from.
 */
type Refused = NumberRefusal;

/** What a parser reads by. */
interface Reading {
  readonly switches: Switches;
  readonly integralDecimals: boolean;
  readonly constraints: Constraints | undefined;
}

function refuse(reason: NumberSyntaxReason, index: number): NumberSyntaxRefusal {
  return { reason, index };
}

function breaks(constraint: NumberConstraint): NumberConstraintRefusal {
  return { constraint };
}

/** No value a read answers has a `reason` or a `constraint`: a decimal is its two fields. */
function isRefused(read: unknown): read is Refused {
  return typeof read === 'object' && read !== null && ('reason' in read || 'constraint' in read);
}

const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** The digits of the largest safe integer, 9007199254740991. */
const SAFE_DIGITS = 16;

const MIN_INT64 = -(2n ** 63n);
const MAX_INT64 = 2n ** 63n - 1n;

/** The digits of the largest integer of 64 bits, 9223372036854775807. */
const INT64_DIGITS = 19;

/** The most zeros an integral decimal's exponent may add to its digits. */
const MOST_ZEROS = 2147483647;

/** The least and the greatest exponent of a decimal read: a scale of 2^31 - 1 to -2^31. */
const MIN_EXPONENT = -2147483647n;
const MAX_EXPONENT = 2147483648n;

/** Past this an exponent is no longer accumulated: it is already past every bound it is held to. */
const EXPONENT_HELD = 1_000_000_000_000;

/** The form of `text`, or the refusal of the grammar's `number`. */
function scanned(text: string, switches: Switches): NumberForm | Refused {
  const index = refusal(number(text, 0, switches), text);
  if (index !== MATCH) {
    return refuse(index === text.length ? 'END' : 'CHARACTER', index);
  }
  return numberForm(text, switches);
}

/** The point of a decimal, or the `e` of its exponent where it has no point. */
function marker(text: string): number {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit === 0x2e || unit === 0x65 || unit === 0x45) {
      return i;
    }
  }
  return text.length;
}

/** The exponent a part states, or 0 where there is none: held within {@link EXPONENT_HELD}. */
function heldExponent(part: ExponentPart | undefined): number {
  if (part === undefined) {
    return 0;
  }
  let value = 0;
  for (const digit of plainDigits(part.digits, 10)) {
    if (value < EXPONENT_HELD) {
      value = value * 10 + Number(digit);
    }
  }
  return part.sign === 'MINUS' ? -value : value;
}

/**
 * The integer a decimal names, signed, or what it is refused for: `DECIMAL` where its value has
 * a fraction, `RANGE` where it has more than `mostDigits` digits or more zeros to write than a
 * `bigint` is made to hold. It is judged on the digits with the point moved by the exponent, so
 * that a zero, or a fraction, is told apart whatever the exponent.
 *
 * Where `constraints` are given, the value is judged by them before its zeros are written, so
 * that a bound refuses a hostile exponent in place of multiplying it out.
 */
function integral(
  form: FloatForm,
  mostDigits: number,
  constraints: Constraints | undefined,
): bigint | 'DECIMAL' | 'RANGE' | NumberConstraintRefusal {
  const whole = form.integerPart === undefined ? '' : plainDigits(form.integerPart, 10);
  const fraction = form.fractionDigits === undefined ? '' : plainDigits(form.fractionDigits, 10);
  const digits = whole + fraction;
  const point = whole.length + heldExponent(form.exponent);
  let first = 0;
  while (first < digits.length && digits.charCodeAt(first) === 0x30) {
    first += 1;
  }
  if (first === digits.length) {
    const broken = judge(constraints, { unscaled: 0n, exponent: 0n });
    return broken === undefined ? 0n : breaks(broken);
  }
  let last = digits.length - 1;
  while (digits.charCodeAt(last) === 0x30) {
    last -= 1;
  }
  if (last >= point) {
    return 'DECIMAL';
  }
  if (point - first > mostDigits) {
    return 'RANGE';
  }
  const magnitude = BigInt(digits.slice(first, last + 1));
  const significant = form.sign === 'MINUS' ? -magnitude : magnitude;
  const zeros = point - last - 1;
  const broken = judge(constraints, { unscaled: significant, exponent: BigInt(zeros) });
  if (broken !== undefined) {
    return breaks(broken);
  }
  if (zeros === 0) {
    return significant;
  }
  if (zeros > MOST_ZEROS) {
    return 'RANGE';
  }
  try {
    return significant * 10n ** BigInt(zeros);
  } catch (error) {
    // The host's own refusal of a `bigint` longer than it holds.
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return 'RANGE';
  }
}

/** An integer judged by the constraints: itself, or the one it breaks. */
function judged(value: bigint, by: Reading): bigint | Refused {
  const broken = judge(by.constraints, { unscaled: value, exponent: 0n });
  return broken === undefined ? value : breaks(broken);
}

/** The decimal a refused integral read is refused at, or the number's first character. */
function integralRefusal(reason: 'DECIMAL' | 'RANGE', text: string): NumberSyntaxRefusal {
  return refuse(reason, reason === 'DECIMAL' ? marker(text) : 0);
}

/**
 * An integer of `least` to `greatest`, which has at most `mostDigits` decimal digits. No more
 * digits than that are built, whatever the text's length.
 */
function readBounded(
  text: string,
  by: Reading,
  mostDigits: number,
  least: bigint,
  greatest: bigint,
): bigint | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  let value: bigint;
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      return refuse('SPECIAL_VALUE', 0);
    case 'INTEGER':
      // A decimal integer has no leading zero, so its length is its magnitude's.
      if (form.digits.length > mostDigits && plainDigits(form.digits, 10).length > mostDigits) {
        return refuse('RANGE', 0);
      }
      value = numberFormToBigInt(form);
      break;
    case 'BASED_INTEGER':
      value = numberFormToBigInt(form);
      break;
    case 'FLOAT': {
      const read = by.integralDecimals ? integral(form, mostDigits, undefined) : 'DECIMAL';
      if (typeof read !== 'bigint') {
        return typeof read === 'string' ? integralRefusal(read, text) : read;
      }
      value = read;
    }
  }
  return value < least || value > greatest ? refuse('RANGE', 0) : judged(value, by);
}

function readSafeInteger(text: string, by: Reading): number | Refused {
  const value = readBounded(text, by, SAFE_DIGITS, MIN_SAFE, MAX_SAFE);
  return typeof value === 'bigint' ? Number(value) : value;
}

function readInt64(text: string, by: Reading): bigint | Refused {
  return readBounded(text, by, INT64_DIGITS, MIN_INT64, MAX_INT64);
}

function readBigInt(text: string, by: Reading): bigint | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      return refuse('SPECIAL_VALUE', 0);
    case 'INTEGER':
    case 'BASED_INTEGER':
      return judged(numberFormToBigInt(form), by);
    case 'FLOAT': {
      const read = by.integralDecimals
        ? integral(form, Number.POSITIVE_INFINITY, by.constraints)
        : 'DECIMAL';
      return typeof read === 'string' ? integralRefusal(read, text) : read;
    }
  }
}

/** The exact value an integer form or a float form writes. */
function exactValue(form: Exclude<NumberForm, { readonly kind: 'SPECIAL_VALUE' }>): Exact {
  return form.kind === 'FLOAT'
    ? floatFormExact(form)
    : { unscaled: numberFormToBigInt(form), exponent: 0n };
}

function readNumber(text: string, by: Reading): number | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  const value = numberFormToNumber(form);
  let broken: NumberConstraint | undefined;
  if (form.kind === 'SPECIAL_VALUE') {
    broken = judgeSpecial(by.constraints, value);
  } else {
    // An infinity is the answer only where the text says one.
    if (!Number.isFinite(value)) {
      return refuse('RANGE', 0);
    }
    // The text's value is judged, never the binary64 it rounds to.
    broken = by.constraints === undefined ? undefined : judge(by.constraints, exactValue(form));
  }
  return broken === undefined ? value : breaks(broken);
}

function readDecimal(text: string, by: Reading): Decimal | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  if (form.kind === 'SPECIAL_VALUE') {
    return refuse('SPECIAL_VALUE', 0);
  }
  const exact = exactValue(form);
  if (exact.exponent < MIN_EXPONENT || exact.exponent > MAX_EXPONENT) {
    return refuse('RANGE', 0);
  }
  const broken = judge(by.constraints, exact);
  return broken === undefined
    ? Object.freeze({ unscaled: exact.unscaled, exponent: Number(exact.exponent) })
    : breaks(broken);
}

/** The first constraint a value already held breaks. */
function violationOf(
  value: number | bigint | Decimal,
  constraints: Constraints | undefined,
): NumberConstraint | undefined {
  const given: unknown = value;
  if (typeof given === 'bigint') {
    return judge(constraints, { unscaled: given, exponent: 0n });
  }
  if (typeof given === 'number') {
    return Number.isFinite(given)
      ? judge(constraints, exactOf(decimalFromNumber(given)))
      : judgeSpecial(constraints, given);
  }
  if (typeof given === 'object' && given !== null) {
    const { unscaled, exponent } = given as { unscaled?: unknown; exponent?: unknown };
    if (typeof unscaled === 'bigint' && typeof exponent === 'number') {
      if (!Number.isSafeInteger(exponent)) {
        throw new TypeError('the exponent of a decimal must be a safe integer');
      }
      return judge(constraints, { unscaled, exponent: BigInt(exponent) });
    }
  }
  throw new TypeError('value must be a number, a bigint or a decimal');
}

/** The three entry points of one read. */
function entryPoints<T>(
  read: (text: string, by: Reading) => T | Refused,
  by: Reading,
): {
  readonly parse: (text: string) => T;
  readonly tryParse: (text: string) => T | undefined;
  readonly refusal: (text: string) => NumberRefusal | undefined;
} {
  return {
    parse: (text) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const value = read(text, by);
      if (isRefused(value)) {
        throw 'constraint' in value
          ? new NumberConstraintError(value.constraint, text)
          : new NumberSyntaxError(value.reason, value.index, text);
      }
      return value;
    },
    tryParse: (text) => {
      if (typeof text !== 'string') {
        return undefined;
      }
      const value = read(text, by);
      return isRefused(value) ? undefined : value;
    },
    refusal: (text) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const value = read(text, by);
      return isRefused(value) ? Object.freeze(value) : undefined;
    },
  };
}

/**
 * Makes the parser of a grammar's `number`, with `allowIntegralDecimals` off and every bound
 * unset unless given. The options are copied: changing the object given, or a decimal in it,
 * changes no parser made from it.
 *
 * @throws RangeError if the bounds and `multipleOf` cannot hold together, in the words of the
 *   first of `numberOptionViolations`
 * @throws TypeError if `options` is not an object, if `grammar` is not a grammar `numberGrammar`
 *   made, if `allowIntegralDecimals` is given and is not a boolean, or if a bound is given and
 *   is not a decimal
 */
export function numberParser(options: NumberParserOptions): NumberParser {
  const given: unknown = options;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError('options must be an object');
  }
  const switches = switchesOf(options.grammar);
  if (switches === undefined) {
    throw new TypeError('grammar must be a grammar that numberGrammar made');
  }
  const allow: unknown = options.allowIntegralDecimals;
  if (allow !== undefined && typeof allow !== 'boolean') {
    throw new TypeError('allowIntegralDecimals must be a boolean');
  }
  const bounds = settledBounds(options);
  const first = numberOptionViolations(bounds)[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const constraints = constraintsOf(bounds);
  const by: Reading = { switches, integralDecimals: allow === true, constraints };
  const safeIntegers = entryPoints(readSafeInteger, by);
  const int64s = entryPoints(readInt64, by);
  const numbers = entryPoints(readNumber, by);
  const bigints = entryPoints(readBigInt, by);
  const decimals = entryPoints(readDecimal, by);
  return Object.freeze({
    options: Object.freeze({
      grammar: options.grammar,
      allowIntegralDecimals: allow === true,
      ...bounds,
    }),
    parseSafeInteger: safeIntegers.parse,
    tryParseSafeInteger: safeIntegers.tryParse,
    safeIntegerRefusal: safeIntegers.refusal,
    parseInt64: int64s.parse,
    tryParseInt64: int64s.tryParse,
    int64Refusal: int64s.refusal,
    parseNumber: numbers.parse,
    tryParseNumber: numbers.tryParse,
    numberRefusal: numbers.refusal,
    parseBigInt: bigints.parse,
    tryParseBigInt: bigints.tryParse,
    bigIntRefusal: bigints.refusal,
    parseDecimal: decimals.parse,
    tryParseDecimal: decimals.tryParse,
    decimalRefusal: decimals.refusal,
    violation: (value: number | bigint | Decimal) => violationOf(value, constraints),
  });
}
