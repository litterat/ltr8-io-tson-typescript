import type { Decimal } from './decimal.js';

/**
 * The exact value a text writes: `unscaled` times ten to the power `exponent`, the exponent of
 * any size. A text's exponent is as long as its digits, `1e-99999999999999999999`, so a value is
 * held this way until it is judged, and is a {@link Decimal} only once its exponent is known to
 * be one a `number` holds.
 *
 * Nothing here raises ten to an exponent a text or an option states: two values are brought to
 * one exponent only where the places of their leading digits agree, and the power that takes is
 * then no longer than their own digits.
 */
export interface Exact {
  readonly unscaled: bigint;
  readonly exponent: bigint;
}

/** A decimal as an exact value. */
export function exactOf(value: Decimal): Exact {
  return { unscaled: value.unscaled, exponent: BigInt(value.exponent) };
}

/** The count of decimal digits of `value`, its sign aside; 1 for zero. */
export function digitCount(value: bigint): number {
  return (value < 0n ? -value : value).toString().length;
}

/** -1, 0 or 1 as `value` is negative, zero or positive. */
export function signOf(value: bigint): -1 | 0 | 1 {
  return value < 0n ? -1 : value > 0n ? 1 : 0;
}

/**
 * The place of the leading digit of a value that is not zero: its magnitude is at least ten to
 * the power one less than this, and less than ten to the power this.
 */
export function leadingPlace(value: Exact): bigint {
  return BigInt(digitCount(value.unscaled)) + value.exponent;
}

/**
 * Orders two exact values by the numbers they are: negative where `a` is less than `b`, positive
 * where it is greater, and 0 where they are one number, however each is written.
 */
export function compareExact(a: Exact, b: Exact): number {
  const signA = signOf(a.unscaled);
  const signB = signOf(b.unscaled);
  if (signA !== signB) {
    return signA < signB ? -1 : 1;
  }
  if (signA === 0) {
    return 0;
  }
  // The place of the leading digit decides between numbers of one sign wherever it differs, so
  // the two are brought to one exponent only where it is the same.
  const leadA = leadingPlace(a);
  const leadB = leadingPlace(b);
  if (leadA !== leadB) {
    // The smaller magnitude is the lesser of two positive numbers and the greater of two negative.
    const smaller = leadA < leadB;
    const positive = signA > 0;
    return smaller === positive ? -1 : 1;
  }
  const exponent = a.exponent < b.exponent ? a.exponent : b.exponent;
  const scaledA = a.unscaled * 10n ** (a.exponent - exponent);
  const scaledB = b.unscaled * 10n ** (b.exponent - exponent);
  return scaledA < scaledB ? -1 : scaledA > scaledB ? 1 : 0;
}
