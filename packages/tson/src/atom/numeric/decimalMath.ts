/**
 * Exact-decimal arithmetic shared by every numeric atom that carries a `!number`-shaped bound or
 * value: `decimal.ts` itself, and `float.ts`/`complex.ts`'s use of the same {@link TsonDecimal}
 * host shape for bounds and components. `value/types.ts`'s own doc records why a plain `number`
 * cannot stand in for it (binary floating point cannot represent most decimal fractions exactly,
 * and an integer past 2^53 silently loses precision).
 *
 * A {@link TsonDecimal} is the number library's `Decimal`, the same plain data, so its order
 * ({@link compareDecimal}) and its text ({@link writeDecimal}) are the library's. What is here
 * beside them is what `decimal_type`'s constraints ask of a value and the library does not
 * answer: a multiple, a count of digits, a count of fraction digits.
 */

import { TsonLimitRefusedError } from '../../core/errors.js';
import type { Position } from '../../core/position.js';
import { compareDecimals, decimalText, NumberLimitError } from '@ltr8/number';
import type { Decimal } from '../../schema/meta/algebra.js';
import type { TsonDecimal } from '../../value/types.js';
import { quote } from '@ltr8/unicode-units';

/** `schema/meta`'s `Decimal` (`unscaledValue x 10^-scale`) as this package's own {@link TsonDecimal}. */
export function decimalOf(bound: Decimal): TsonDecimal {
  return { unscaled: bound.unscaledValue, exponent: -bound.scale };
}

/**
 * decimal128's exponents, subnormals included: the range in which the number library reads an
 * exact decimal, the power of ten of its leading digit. A refusal names only the end passed, and a
 * reader is told both.
 */
const LEAST_EXPONENT = -6176;
const GREATEST_EXPONENT = 6144;

/**
 * What `read` answers, a number's exact decimal value. The number library refuses a decimal
 * whose leading digit's power of ten lies outside decimal128's, {@link LEAST_EXPONENT} to
 * {@link GREATEST_EXPONENT}, with a `NumberLimitError`: a bound no option moves, which this
 * processor does not judge past, so the refusal is §9.1's and not a verdict ({@link exponentRefusal}).
 *
 * @throws TsonLimitRefusedError where the number's exponent lies outside decimal128's
 */
export function exactly<T>(text: string, read: () => T, position?: Position): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof NumberLimitError && error.limit === 'EXPONENT') {
      throw exponentRefusal(text, error, position);
    }
    throw error;
  }
}

/**
 * The refusal of `text`, a number whose leading digit's power of ten lies outside decimal128's,
 * the exact decimals the number library reads: §9.1's, since the document is not judged. `cause`
 * is the library's `NumberLimitError`, whose bound is the end passed.
 */
export function exponentRefusal(
  text: string,
  cause: NumberLimitError,
  position?: Position,
): TsonLimitRefusedError {
  const range = `${String(LEAST_EXPONENT)} to ${String(GREATEST_EXPONENT)}`;
  return new TsonLimitRefusedError(
    `${quote(text)} is a number whose exponent lies outside ${range}, decimal128's, the range ` +
      'this processor reads; the document is not being judged (§9.1)',
    {
      limit: 'library:number.EXPONENT',
      configuredThreshold: Number(cause.bound),
      cause,
      ...(position === undefined ? {} : { position }),
    },
  );
}

/** Scales `a` and `b` to their shared minimum exponent, both as exact `bigint`s. */
function alignedPair(a: TsonDecimal, b: TsonDecimal): readonly [bigint, bigint] {
  const exponent = Math.min(a.exponent, b.exponent);
  const scaledA = a.unscaled * 10n ** BigInt(a.exponent - exponent);
  const scaledB = b.unscaled * 10n ** BigInt(b.exponent - exponent);
  return [scaledA, scaledB];
}

/** `-1`/`0`/`1` as `a` is less than, equal to, or greater than `b`, comparing exact value, not representation. */
export function compareDecimal(a: TsonDecimal, b: TsonDecimal): number {
  return compareDecimals(a, b);
}

/** Whether `value` is an exact integer multiple of `of`, by exact value (not by matching scale). */
export function isDecimalMultiple(value: TsonDecimal, of: TsonDecimal): boolean {
  const [scaledValue, scaledOf] = alignedPair(value, of);
  return scaledValue % scaledOf === 0n;
}

/**
 * `BigDecimal.precision()`'s equivalent: the count of significant digits in `unscaled`, ignoring
 * sign -- `0` has precision `1` (a single significant digit), matching `BigDecimal`'s own
 * definition, which `DecimalType.totalDigits` bounds against.
 */
export function decimalPrecision(unscaled: bigint): number {
  const magnitude = unscaled < 0n ? -unscaled : unscaled;
  return magnitude === 0n ? 1 : magnitude.toString().length;
}

/**
 * `BigDecimal.scale()`'s equivalent, clamped at `0` the way `DecimalParser.validate`'s own
 * `fraction_digits` check does: `1E+2` has `exponent = 2` (scale `-2`, a whole number with no
 * fraction digits at all, not "-2 of them"), so a positive exponent contributes zero digits after
 * the point, never a negative count.
 */
export function decimalFractionDigits(value: TsonDecimal): number {
  return Math.max(-value.exponent, 0);
}

/**
 * `unscaled x 10^exponent` rendered as plain decimal notation (`integer` or `float` grammar,
 * §7.6), never scientific notation: an exact round trip needs only the number grammar to accept
 * the result, which plain notation always satisfies.
 */
export function writeDecimal(value: TsonDecimal): string {
  return decimalText(value);
}
