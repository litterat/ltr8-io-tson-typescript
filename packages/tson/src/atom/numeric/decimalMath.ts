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

import { TsonAtomValidationError } from '../../core/errors.js';
import { compareDecimals, decimalText } from '../../number/index.js';
import type { Decimal } from '../../schema/meta/algebra.js';
import type { TsonDecimal } from '../../value/types.js';
import { quote } from '../../unicode-units/index.js';

/** `schema/meta`'s `Decimal` (`unscaledValue x 10^-scale`) as this package's own {@link TsonDecimal}. */
export function decimalOf(bound: Decimal): TsonDecimal {
  return { unscaled: bound.unscaledValue, exponent: -bound.scale };
}

/**
 * What `read` answers, a token's exact decimal value. The number library refuses, with a
 * `RangeError`, a decimal whose scale, the count of its fraction digits less its exponent, is
 * outside -2^31 to 2^31 - 1, which this processor's {@link TsonDecimal} does not hold (§5.6 has
 * the value kept as written, never rounded). The token is of the form, and its value does not fit
 * the host value it is bound to, so it is refused as such a value is: a validation error
 * ({@link TsonAtomValidationError}), as an integer is that its bound host class cannot hold. It
 * is no §9.1 limit, which would decline to judge rather than judge.
 */
export function heldExactly<T>(typeRef: string, text: string, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw doesNotFit(typeRef, text, error);
  }
}

/**
 * The refusal of `text`, of the number form, whose exact value has a scale outside -2^31 to
 * 2^31 - 1, which no {@link TsonDecimal} of this processor holds: `cause` is the number
 * library's `RangeError`.
 */
export function doesNotFit(typeRef: string, text: string, cause: unknown): TsonAtomValidationError {
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} does not fit in a decimal this processor holds: its scale is outside -2^31 to 2^31 - 1`,
    'a value whose scale is within -2^31 to 2^31 - 1',
    { cause },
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
