import { compareExact, exactOf } from './exact.js';

/**
 * An exact decimal number: `unscaled` times ten to the power `exponent`. Any number written in
 * decimal digits is one exactly, whatever its length, which a `number` is not: a `number` holds
 * neither `0.1` nor an integer past 2^53 exactly.
 *
 * It keeps the digits it was made with: `1.50` is 150 and -2, and `1.5` is 15 and -1. The two
 * are different values of this type and the same number, which {@link compareDecimals} tells.
 *
 * `exponent` is a safe integer. It is plain data: any object of this shape is one.
 */
export interface Decimal {
  /** Every digit of the number, with its sign, as an integer. */
  readonly unscaled: bigint;
  /** The power of ten `unscaled` is multiplied by: the negative of the count of fraction digits. */
  readonly exponent: number;
}

/**
 * Orders two decimals by the numbers they are: negative where `a` is less than `b`, positive
 * where it is greater, and 0 where they are the same number, however each is written, so that
 * `1.50` and `1.5` compare as 0.
 */
export function compareDecimals(a: Decimal, b: Decimal): number {
  return compareExact(exactOf(a), exactOf(b));
}

/**
 * Writes a decimal in digits alone, with a point where it has a fraction and never an exponent:
 * `150` and -2 is `1.50`, `15` and 2 is `1500`, `5` and -3 is `0.005`. The text is a number of
 * RFC 8259 and reads back to the same number, and to the same digits too wherever the exponent
 * is not positive: `0` and -2 is `0.00`, and `0` and 2 is `0`.
 *
 * The text is as long as the number is large or small: an exponent of a million writes a
 * million zeros.
 *
 * @throws RangeError if the text is longer than the host holds as a string, as that of an
 *   exponent of 2^31 is
 */
export function decimalText(value: Decimal): string {
  const { unscaled, exponent } = value;
  const negative = unscaled < 0n;
  const digits = (negative ? -unscaled : unscaled).toString();
  const sign = negative ? '-' : '';
  // Zero times a positive power of ten has no zeros to add: they would be leading ones.
  if (exponent === 0 || (exponent > 0 && unscaled === 0n)) {
    return sign + digits;
  }
  if (exponent > 0) {
    return sign + digits + '0'.repeat(exponent);
  }
  const fractionLength = -exponent;
  if (digits.length > fractionLength) {
    const splitAt = digits.length - fractionLength;
    return `${sign}${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
  }
  return `${sign}0.${'0'.repeat(fractionLength - digits.length)}${digits}`;
}
