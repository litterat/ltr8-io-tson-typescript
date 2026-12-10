import type { Decimal } from './decimal.js';
import { NumberSyntaxError, type NumberSyntaxReason } from './errors.js';
import type { ExponentPart, FloatForm, NumberForm } from './forms.js';
import { switchesOf, type NumberGrammar } from './grammar.js';
import { MATCH, number, numberForm, refusal, type Switches } from './scanner.js';
import { floatFormDecimal, numberFormToBigInt, numberFormToNumber, plainDigits } from './values.js';

/**
 * The options of a number parser:
 *
 * - `grammar`: the grammar whose `number` the parser reads, one `numberGrammar` made.
 * - `allowIntegralDecimals`: whether a read of an integer takes a decimal whose value is an
 *   integer, `1.0` or `1e3`, refusing `1.5` still. Off unless given as `true`, and then every
 *   decimal is refused as an integer, whatever its value.
 */
export interface NumberParserOptions {
  readonly grammar: NumberGrammar;
  readonly allowIntegralDecimals?: boolean;
}

/**
 * Reads a `number` of its grammar straight to a value: a `number` that is an integer exactly, a
 * `number` that is the nearest binary64, a `bigint`, or a {@link Decimal}. A radix prefix and
 * separators read to the value they spell. Nothing is lost silently: a read refuses what its
 * target does not hold.
 *
 * | Read | Answers | Refuses |
 * |---|---|---|
 * | `parseSafeInteger` | the integer, a radix's included, as a `number` that is it exactly | `RANGE` outside -(2^53 - 1) to 2^53 - 1; `SPECIAL_VALUE`; `DECIMAL` for any decimal, or, with `allowIntegralDecimals`, one whose value is not an integer |
 * | `parseNumber` | the binary64 nearest the value; a special value as what it says; `-0` and `-0.0` as `-0` | `RANGE` where the value rounds to an infinity |
 * | `parseBigInt` | the integer, a radix's included, exactly | `SPECIAL_VALUE`; `DECIMAL` as `parseSafeInteger`; `RANGE` past what a `bigint` is made to hold here |
 * | `parseDecimal` | the value exactly, with its digits as written (`1.50` is 150 and -2, `1e3` is 1 and 3); an integer, of any radix, with exponent 0 | `SPECIAL_VALUE`; `RANGE` where the exponent is not a safe integer, a zero's included |
 *
 * Rounding to the nearest binary64 is accepted, to zero included: `1e-400` reads as `0` and
 * `-1e-400` as `-0`. With `allowIntegralDecimals`, `1.0`, `1e3` and `100e-2` read as integers;
 * the value is judged on its digits with the point moved by the exponent, so a zero with any
 * exponent is 0. A `bigint` read of such a decimal writes out every digit, so its cost grows
 * with the exponent: a reader of text it does not trust reads to a safe integer or bounds the
 * exponent.
 *
 * Each `parse...` answers the value, or throws a {@link NumberSyntaxError} with the reason and
 * the index, and a `TypeError` for an argument that is not a string. Each `tryParse...` answers
 * the value or `undefined`, and throws nothing: an argument that is not a string is refused as
 * any other.
 *
 * It is frozen, holds no state, and its reads may be called apart from it.
 */
export interface NumberParser {
  /** The grammar read by and the option as decided. */
  readonly options: Readonly<Required<NumberParserOptions>>;

  /** The integer `text` names, as a `number` that is it exactly. */
  readonly parseSafeInteger: (text: string) => number;
  /** The integer `text` names, as a `number` that is it exactly, or `undefined`. */
  readonly tryParseSafeInteger: (text: string) => number | undefined;

  /** The binary64 nearest the value `text` names. */
  readonly parseNumber: (text: string) => number;
  /** The binary64 nearest the value `text` names, or `undefined`. */
  readonly tryParseNumber: (text: string) => number | undefined;

  /** The integer `text` names, exactly. */
  readonly parseBigInt: (text: string) => bigint;
  /** The integer `text` names, exactly, or `undefined`. */
  readonly tryParseBigInt: (text: string) => bigint | undefined;

  /** The decimal `text` names, exactly, with its digits as written. */
  readonly parseDecimal: (text: string) => Decimal;
  /** The decimal `text` names, exactly, with its digits as written, or `undefined`. */
  readonly tryParseDecimal: (text: string) => Decimal | undefined;
}

/** A read's refusal, held as a value so that a `tryParse...` builds no error. */
interface Refused {
  readonly refused: NumberSyntaxReason;
  readonly index: number;
}

/** What a parser reads by. */
interface Reading {
  readonly switches: Switches;
  readonly integralDecimals: boolean;
}

function refuse(reason: NumberSyntaxReason, index: number): Refused {
  return { refused: reason, index };
}

function isRefused(read: unknown): read is Refused {
  return typeof read === 'object' && read !== null && 'refused' in read;
}

const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** The digits of the largest safe integer, 9007199254740991. */
const SAFE_DIGITS = 16;

/** The most zeros an integral decimal's exponent may add to its digits. */
const MOST_ZEROS = 2147483647;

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
 * The integer a decimal names, signed, or the reason it is refused for: `DECIMAL` where its
 * value has a fraction, `RANGE` where it has more than `mostDigits` digits or more zeros to
 * write than a `bigint` is made to hold. It is judged on the digits with the point moved by the
 * exponent, so that a zero, or a fraction, is told apart whatever the exponent.
 */
function integral(form: FloatForm, mostDigits: number): bigint | 'DECIMAL' | 'RANGE' {
  const whole = form.integerPart === undefined ? '' : plainDigits(form.integerPart, 10);
  const fraction = form.fractionDigits === undefined ? '' : plainDigits(form.fractionDigits, 10);
  const digits = whole + fraction;
  const point = whole.length + heldExponent(form.exponent);
  let first = 0;
  while (first < digits.length && digits.charCodeAt(first) === 0x30) {
    first += 1;
  }
  if (first === digits.length) {
    return 0n;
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
  let value = BigInt(digits.slice(first, Math.min(point, digits.length)));
  const zeros = point - digits.length;
  if (zeros > 0) {
    if (zeros > MOST_ZEROS) {
      return 'RANGE';
    }
    try {
      value *= 10n ** BigInt(zeros);
    } catch (error) {
      // The host's own refusal of a `bigint` longer than it holds.
      if (!(error instanceof RangeError)) {
        throw error;
      }
      return 'RANGE';
    }
  }
  return form.sign === 'MINUS' ? -value : value;
}

function readBigInt(text: string, by: Reading, mostDigits: number): bigint | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      return refuse('SPECIAL_VALUE', 0);
    case 'INTEGER':
    case 'BASED_INTEGER':
      return numberFormToBigInt(form);
    case 'FLOAT': {
      const value = by.integralDecimals ? integral(form, mostDigits) : 'DECIMAL';
      if (typeof value === 'bigint') {
        return value;
      }
      return refuse(value, value === 'DECIMAL' ? marker(text) : 0);
    }
  }
}

function readSafeInteger(text: string, by: Reading): number | Refused {
  const value = readBigInt(text, by, SAFE_DIGITS);
  if (isRefused(value)) {
    return value;
  }
  return value < MIN_SAFE || value > MAX_SAFE ? refuse('RANGE', 0) : Number(value);
}

function readNumber(text: string, by: Reading): number | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  const value = numberFormToNumber(form);
  // An infinity is the answer only where the text says one.
  return form.kind !== 'SPECIAL_VALUE' && !Number.isFinite(value) ? refuse('RANGE', 0) : value;
}

function readDecimal(text: string, by: Reading): Decimal | Refused {
  const form = scanned(text, by.switches);
  if (isRefused(form)) {
    return form;
  }
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      return refuse('SPECIAL_VALUE', 0);
    case 'INTEGER':
    case 'BASED_INTEGER':
      return Object.freeze({ unscaled: numberFormToBigInt(form), exponent: 0 });
    case 'FLOAT':
      return floatFormDecimal(form) ?? refuse('RANGE', 0);
  }
}

/** The two entry points of one read. */
function entryPoints<T>(
  read: (text: string, by: Reading) => T | Refused,
  by: Reading,
): { readonly parse: (text: string) => T; readonly tryParse: (text: string) => T | undefined } {
  return {
    parse: (text) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const value = read(text, by);
      if (isRefused(value)) {
        throw new NumberSyntaxError(value.refused, value.index, text);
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
  };
}

/**
 * Makes the parser of a grammar's `number`, with `allowIntegralDecimals` off unless given.
 *
 * @throws TypeError if `options` is not an object, if `grammar` is not a grammar `numberGrammar`
 *   made, or if `allowIntegralDecimals` is given and is not a boolean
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
  const by: Reading = { switches, integralDecimals: allow === true };
  const safeIntegers = entryPoints(readSafeInteger, by);
  const numbers = entryPoints(readNumber, by);
  const bigints = entryPoints(
    (text: string, reading: Reading) => readBigInt(text, reading, Number.POSITIVE_INFINITY),
    by,
  );
  const decimals = entryPoints(readDecimal, by);
  return Object.freeze({
    options: Object.freeze({ grammar: options.grammar, allowIntegralDecimals: allow === true }),
    parseSafeInteger: safeIntegers.parse,
    tryParseSafeInteger: safeIntegers.tryParse,
    parseNumber: numbers.parse,
    tryParseNumber: numbers.tryParse,
    parseBigInt: bigints.parse,
    tryParseBigInt: bigints.tryParse,
    parseDecimal: decimals.parse,
    tryParseDecimal: decimals.tryParse,
  });
}
