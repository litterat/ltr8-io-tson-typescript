import type { Decimal } from './decimal.js';
import { written, type Written } from './exact.js';
import type {
  BasedIntegerForm,
  ExponentPart,
  FloatForm,
  HexFloatForm,
  IntegerForm,
  NumberForm,
} from './forms.js';

/**
 * What a form's value is. A form is the text taken apart, so two forms of one number differ:
 * `255` and `0xFF`, `.5` and `0.5`, `1_000` and `1000`. Each pair is one value here.
 */

const SEPARATOR = 0x5f;

function isDigit(unit: number, radix: 2 | 8 | 10 | 16): boolean {
  switch (radix) {
    case 10:
      return unit >= 0x30 && unit <= 0x39;
    case 16:
      return (
        (unit >= 0x30 && unit <= 0x39) ||
        (unit >= 0x41 && unit <= 0x46) ||
        (unit >= 0x61 && unit <= 0x66)
      );
    case 8:
      return unit >= 0x30 && unit <= 0x37;
    case 2:
      return unit === 0x30 || unit === 0x31;
  }
}

/**
 * A run of digits with its separators left out. Each unit is judged here, since the host's
 * readers of digits take more than digits: `BigInt` reads space around them and a prefix.
 *
 * @throws RangeError if `run` is empty or holds anything but digits of `radix` and separators
 */
export function plainDigits(run: string, radix: 2 | 8 | 10 | 16): string {
  if (typeof run !== 'string') {
    throw new TypeError('the digits of a form must be a string');
  }
  let plain = '';
  let from = 0;
  for (let i = 0; i < run.length; i++) {
    const unit = run.charCodeAt(i);
    if (unit === SEPARATOR) {
      plain += run.slice(from, i);
      from = i + 1;
    } else if (!isDigit(unit, radix)) {
      throw new RangeError(`the digits of a form are not all digits of radix ${String(radix)}`);
    }
  }
  plain = from === 0 ? run : plain + run.slice(from);
  if (plain.length === 0) {
    throw new RangeError('a form has no digit where it must have one');
  }
  return plain;
}

/**
 * The integer plain digits write, or `undefined` where it is longer than this host holds. The
 * digits are judged before they are given, so the host's error, whose class is its own choice, is
 * of their length alone.
 */
function integerOf(digits: string): bigint | undefined {
  try {
    return BigInt(digits);
  } catch {
    return undefined;
  }
}

/** A run of plain digits without the zeros that open it; `0` where it holds nothing else. */
function significant(digits: string): string {
  let first = 0;
  while (first < digits.length - 1 && digits.charCodeAt(first) === 0x30) {
    first += 1;
  }
  return digits.slice(first);
}

/** The exponents of more digits than this are all held as one. */
const EXPONENT_DIGITS = 18;
const EXPONENT_HELD = 10n ** BigInt(EXPONENT_DIGITS);

/**
 * The exponent a part states, with its sign. One past 10^18 is held there: no text has the digits
 * to bring its value back within any range or bound, the exponent of a bound being a safe integer.
 */
function exponentValue(part: ExponentPart): bigint {
  const digits = significant(plainDigits(part.digits, 10));
  const magnitude = digits.length > EXPONENT_DIGITS ? EXPONENT_HELD : BigInt(digits);
  return part.sign === 'MINUS' ? -magnitude : magnitude;
}

/** How far a target reaches: integers of at most `digits` decimal digits, all below two to `bits`. */
export interface Reach {
  readonly digits: number;
  readonly bits: number;
}

/** The reach of a binary64: past it an integer rounds to an infinity. */
const BINARY64: Reach = { digits: 309, bits: 1024 };

/**
 * The integer the digits of an integer form or a based integer form are, its sign aside, or
 * `undefined` where it is past `reach`, or, with none given, past what this host holds. It is
 * told to be past a reach by the count of its digits, its leading zeros aside, so that no integer
 * much longer than the reach is made.
 */
export function integerMagnitude(
  form: IntegerForm | BasedIntegerForm,
  reach?: Reach,
): bigint | undefined {
  // A form may come from code that is not typed, so the kinds the type excludes are refused.
  const kind: string = form.kind;
  if (form.kind === 'INTEGER') {
    const digits = significant(plainDigits(form.digits, 10));
    return reach !== undefined && digits.length > reach.digits ? undefined : integerOf(digits);
  }
  if (kind !== 'BASED_INTEGER') {
    throw new TypeError('not an integer form or a based integer form');
  }
  const based = (radix: 2 | 8 | 16, bits: number, prefix: string): bigint | undefined => {
    const digits = significant(plainDigits(form.digits, radix));
    return reach !== undefined && (digits.length - 1) * bits >= reach.bits
      ? undefined
      : integerOf(prefix + digits);
  };
  switch (form.radix) {
    case 'HEX':
      return based(16, 4, '0x');
    case 'OCTAL':
      return based(8, 3, '0o');
    case 'BINARY':
      return based(2, 1, '0b');
    default:
      throw new TypeError('a based integer form of no radix');
  }
}

const TOO_LONG = 'the integer is longer than this host holds';

/**
 * The integer an integer form or a based integer form is, exactly: `255` and `0xFF` are both
 * 255n, and `-0` is 0n.
 *
 * @throws TypeError if `form` is neither kind
 * @throws RangeError if the integer is longer than the host holds as a `bigint`, which is some
 *   315,000 decimal digits in JavaScriptCore and 323 million in V8. Also if its digits are not
 *   digits of its radix, which no form the grammar gives is.
 */
export function numberFormToBigInt(form: IntegerForm | BasedIntegerForm): bigint {
  const magnitude = integerMagnitude(form);
  if (magnitude === undefined) {
    throw new RangeError(TOO_LONG);
  }
  return form.sign === 'MINUS' ? -magnitude : magnitude;
}

/**
 * The least and the greatest exponent of a decimal a form or a text is read to: a scale, the
 * count of fraction digits less the exponent, of -2^31 to 2^31 - 1. Every port of this library
 * holds a decimal to that scale, so that the ports read, and refuse, the same texts.
 */
export const MIN_DECIMAL_EXPONENT = -2147483647n;
export const MAX_DECIMAL_EXPONENT = 2147483648n;

/**
 * The decimal a float form is, exactly, with the digits it is written with: `1.50` is 150 and
 * -2, `.5` is 5 and -1, `1e5` is 1 and 5, and `6.02e23` is 602 and 21. A decimal has no negative
 * zero, so `-0.0` is 0 and -1.
 *
 * @throws TypeError if `form` is not a float form
 * @throws RangeError if the scale of the result, the count of its fraction digits less its
 *   exponent, is outside -2^31 to 2^31 - 1, as in `1e2147483649` and `1e-2147483648`, a zero's
 *   included: the value is not rounded to one that is. Also if its digits are an integer longer
 *   than the host holds, as {@link numberFormToBigInt} says, or are not decimal digits, which no
 *   form the grammar gives is.
 */
export function numberFormToDecimal(form: FloatForm): Decimal {
  const kind: string = form.kind;
  if (kind !== 'FLOAT') {
    throw new TypeError('not a float form');
  }
  const { digits, exponent } = floatDigits(form);
  if (exponent < MIN_DECIMAL_EXPONENT || exponent > MAX_DECIMAL_EXPONENT) {
    throw new RangeError('the scale of the decimal is outside -2^31 to 2^31 - 1');
  }
  const unscaled = unscaledOf(form, digits);
  if (unscaled === undefined) {
    throw new RangeError(TOO_LONG);
  }
  return Object.freeze({ unscaled, exponent: Number(exponent) });
}

/**
 * Every digit of a float form, as it is written, and the power of ten they are multiplied by. The
 * digits of the exponent are read and never multiplied out.
 */
export function floatDigits(form: FloatForm): {
  readonly digits: string;
  readonly exponent: bigint;
} {
  const integerDigits = form.integerPart === undefined ? '' : plainDigits(form.integerPart, 10);
  const fractionDigits =
    form.fractionDigits === undefined ? '' : plainDigits(form.fractionDigits, 10);
  const digits = plainDigits(integerDigits + fractionDigits, 10);
  const stated = form.exponent === undefined ? 0n : exponentValue(form.exponent);
  return { digits, exponent: stated - BigInt(fractionDigits.length) };
}

/** The integer the digits of a form are, with its sign, or `undefined` past what this host holds. */
export function unscaledOf(form: NumberForm, digits: string): bigint | undefined {
  const magnitude = integerOf(digits);
  return magnitude === undefined || form.sign !== 'MINUS' ? magnitude : -magnitude;
}

/** The exact value an integer form or a float form writes, as its digits. */
export function writtenForm(form: IntegerForm | FloatForm): Written {
  const negative = form.sign === 'MINUS';
  if (form.kind === 'INTEGER') {
    return written(negative, plainDigits(form.digits, 10), 0n);
  }
  const { digits, exponent } = floatDigits(form);
  return written(negative, digits, exponent);
}

/**
 * The `number` nearest to what a form is, an IEEE 754 binary64, which is exact only where the
 * value is one a binary64 holds:
 *
 * - `.nan` is `NaN`, and an infinity is `Infinity` or `-Infinity` by its sign.
 * - An integer or a based integer past 2^53 is rounded to the nearest, ties to the even one, and
 *   to an infinity where it is past what a binary64 holds.
 * - A float is read as the host reads decimal text, to the nearest, and to an infinity or to
 *   zero where it is past what a binary64 holds.
 * - A minus sign before a zero gives `-0`: `-0`, `-0.0` and `-0x0`.
 *
 * @throws TypeError if `form` is of no kind of number form
 * @throws RangeError if its digits are not digits of its radix, which no form the grammar gives is
 */
export function numberFormToNumber(form: NumberForm): number {
  let magnitude: number;
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      magnitude = form.special === 'NAN' ? Number.NaN : Number.POSITIVE_INFINITY;
      break;
    case 'INTEGER':
    case 'BASED_INTEGER':
      // Through the integer, whose rounding to a `number` the language fixes.
      magnitude = Number(integerMagnitude(form, BINARY64) ?? Number.POSITIVE_INFINITY);
      break;
    case 'FLOAT': {
      const integerDigits =
        form.integerPart === undefined ? '0' : plainDigits(form.integerPart, 10);
      const fraction =
        form.fractionDigits === undefined ? '' : `.${plainDigits(form.fractionDigits, 10)}`;
      const exponent =
        form.exponent === undefined
          ? ''
          : `e${form.exponent.sign === 'MINUS' ? '-' : ''}${plainDigits(form.exponent.digits, 10)}`;
      magnitude = Number(integerDigits + fraction + exponent);
      break;
    }
    default:
      throw new TypeError('not a number form');
  }
  return form.sign === 'MINUS' ? -magnitude : magnitude;
}

/**
 * The `number` nearest to what a hex float is, an IEEE 754 binary64, ties to the even one. A
 * hex float of at most 53 significant bits within a binary64's range is that `number` exactly;
 * one past the range is an infinity or zero. A minus sign before a zero gives `-0`.
 *
 * The digits are read as an integer and the exponent applied to it, by integer arithmetic alone,
 * so the answer does not depend on how the host reads or rounds text.
 *
 * @throws RangeError if the form has no digit, or digits not of their radix, which no form the
 *   grammar gives has
 */
export function hexFloatFormToNumber(form: HexFloatForm): number {
  const integerDigits = form.integerDigits === undefined ? '' : plainDigits(form.integerDigits, 16);
  const fractionDigits =
    form.fractionDigits === undefined ? '' : plainDigits(form.fractionDigits, 16);
  const digits = significant(plainDigits(integerDigits + fractionDigits, 16));
  // Each hexadecimal digit after the point is four binary places.
  let exponent = exponentValue(form.exponent) - 4n * BigInt(fractionDigits.length);
  let mantissa: bigint;
  if (digits.length > MANTISSA_DIGITS) {
    // Past these digits only whether any is not zero can move the rounding, which one more digit
    // says.
    const rest = digits.slice(MANTISSA_DIGITS);
    mantissa = BigInt(
      `0x${digits.slice(0, MANTISSA_DIGITS)}${significant(rest) === '0' ? '0' : '1'}`,
    );
    exponent += 4n * BigInt(rest.length - 1);
  } else {
    mantissa = BigInt(`0x${digits}`);
  }
  const magnitude = nearestBinary64(mantissa, exponent);
  return form.sign === 'MINUS' ? -magnitude : magnitude;
}

/** The hexadecimal digits a mantissa is read by: far past the 54 bits that a rounding turns on. */
const MANTISSA_DIGITS = 32;

/** The exponent of the lowest bit of a subnormal binary64, and of the lowest of the largest. */
const MIN_QUANTUM = -1074n;
const MAX_QUANTUM = 971n;

/**
 * The binary64 nearest to `mantissa` times two to the power `exponent`, ties to the even one,
 * for `mantissa` not negative. No number larger than the answer's 54 bits or than `mantissa` is
 * made, whatever `exponent` is.
 */
function nearestBinary64(mantissa: bigint, exponent: bigint): number {
  if (mantissa === 0n) {
    return 0;
  }
  const bits = BigInt(mantissa.toString(2).length);
  // The value is at least two to the power `leading` and less than twice that.
  const leading = bits - 1n + exponent;
  if (leading > 1023n) {
    return Number.POSITIVE_INFINITY;
  }
  if (leading < MIN_QUANTUM - 1n) {
    return 0;
  }
  // The answer is a whole number of quanta: 53 bits of them, or fewer where it is subnormal.
  const normal = leading - 52n;
  let quantum = normal > MIN_QUANTUM ? normal : MIN_QUANTUM;
  let count: bigint;
  const shift = exponent - quantum;
  if (shift >= 0n) {
    count = mantissa << shift;
  } else {
    const dropped = -shift;
    count = mantissa >> dropped;
    const remainder = mantissa & ((1n << dropped) - 1n);
    const half = 1n << (dropped - 1n);
    if (remainder > half || (remainder === half && (count & 1n) === 1n)) {
      count += 1n;
    }
  }
  if (count === 1n << 53n) {
    count = 1n << 52n;
    quantum += 1n;
  }
  if (quantum > MAX_QUANTUM) {
    return Number.POSITIVE_INFINITY;
  }
  // The bits of the answer: the exponent field above 52 bits of fraction. A subnormal has the
  // field 0 and its count as the fraction; any other has the 53rd bit of its count implied.
  const field = count >> 52n === 0n ? 0n : quantum + 1075n;
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, (field << 52n) | (count & ((1n << 52n) - 1n)));
  return view.getFloat64(0);
}

/**
 * Writes a `number` as text the grammar with every switch on reads back to it: `NaN` as
 * `.nan`, the infinities as `+.inf` and `-.inf`, the zeros as `0.0` and `-0.0`, and any other
 * as the shortest decimal that reads back to the same `number`, the host's own, with `.0` after
 * it where it has neither a point nor an exponent, so that the text is a float's and not an
 * integer's. A finite `number` is so written as a number of RFC 8259.
 *
 * @throws TypeError if `value` is not a `number`
 */
export function floatText(value: number): string {
  if (typeof value !== 'number') {
    throw new TypeError('value must be a number');
  }
  if (Number.isNaN(value)) {
    return '.nan';
  }
  if (!Number.isFinite(value)) {
    return value > 0 ? '+.inf' : '-.inf';
  }
  if (value === 0) {
    return Object.is(value, -0) ? '-0.0' : '0.0';
  }
  const text = String(value);
  return text.includes('.') || text.includes('e') ? text : `${text}.0`;
}
