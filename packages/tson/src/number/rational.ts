import type { RationalForm } from './forms.js';
import { numberFormToBigInt } from './values.js';

/**
 * An exact fraction: a numerator of either sign over a denominator that is strictly positive,
 * so the sign of the fraction is its numerator's.
 *
 * It is kept as written and not reduced: 2/4 stays 2/4, and is written back as `2/4`. It is the
 * same number as 1/2, which {@link compareRationals} tells: two rationals are the same number
 * exactly when it answers 0, and an object comparison of their fields does not say so.
 *
 * It is plain data: any object of this shape whose denominator is positive is one.
 */
export interface Rational {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

/**
 * Makes a rational of a numerator and a denominator, as they are given.
 *
 * @throws RangeError if `denominator` is zero or negative
 * @throws TypeError if either is not a `bigint`
 */
export function rational(numerator: bigint, denominator: bigint): Rational {
  if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint') {
    throw new TypeError('numerator and denominator must each be a bigint');
  }
  if (denominator <= 0n) {
    throw new RangeError('denominator must be positive');
  }
  return Object.freeze({ numerator, denominator });
}

/**
 * Orders two rationals by the numbers they are: negative where `a` is less than `b`, positive
 * where it is greater, and 0 where they are the same number, so that 2/4 and 1/2 compare as 0,
 * and so do 0/3 and 0/7. Neither is reduced: with both denominators positive, the order of two
 * fractions is the order of their cross products.
 *
 * @throws RangeError if a cross product is an integer longer than the host holds
 */
export function compareRationals(a: Rational, b: Rational): number {
  const left = a.numerator * b.denominator;
  const right = b.numerator * a.denominator;
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Writes a rational as its numerator, a slash and its denominator, as they are: `-2/4`. */
export function rationalText(value: Rational): string {
  return `${value.numerator.toString()}/${value.denominator.toString()}`;
}

/**
 * The rational a rational form is: its numerator with the form's sign, over its denominator,
 * neither reduced. `-2/4` is -2n over 4n, and `-0/5` is 0n over 5n.
 *
 * @throws RangeError if a part is an integer longer than the host holds, as `numberFormToBigInt`
 *   says. Also if a part is not decimal digits or the denominator is zero, which no form the
 *   grammar gives is.
 */
export function rationalFormToRational(form: RationalForm): Rational {
  return rational(
    numberFormToBigInt({
      kind: 'INTEGER',
      digits: form.numerator,
      ...(form.sign === undefined ? {} : { sign: form.sign }),
    }),
    numberFormToBigInt({ kind: 'INTEGER', digits: form.denominator }),
  );
}
