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

/** The count of decimal digits of `value`, its sign aside; 1 for zero. */
function digitCount(value: bigint): number {
  return (value < 0n ? -value : value).toString().length;
}

/**
 * Orders two decimals by the numbers they are: negative where `a` is less than `b`, positive
 * where it is greater, and 0 where they are the same number, however each is written, so that
 * `1.50` and `1.5` compare as 0.
 */
export function compareDecimals(a: Decimal, b: Decimal): number {
  const signA = a.unscaled < 0n ? -1 : a.unscaled > 0n ? 1 : 0;
  const signB = b.unscaled < 0n ? -1 : b.unscaled > 0n ? 1 : 0;
  if (signA !== signB) {
    return signA < signB ? -1 : 1;
  }
  if (signA === 0) {
    return 0;
  }
  // The position of the leading digit decides between numbers of one sign wherever it differs,
  // so the two are brought to one exponent only where it is the same: the power of ten that
  // takes is then no longer than the longer of the two, whatever the exponents are.
  const leadA = digitCount(a.unscaled) + a.exponent;
  const leadB = digitCount(b.unscaled) + b.exponent;
  if (leadA !== leadB) {
    // The smaller magnitude is the lesser of two positive numbers and the greater of two negative.
    const smaller = leadA < leadB;
    const positive = signA > 0;
    return smaller === positive ? -1 : 1;
  }
  const exponent = Math.min(a.exponent, b.exponent);
  const scaledA = a.unscaled * 10n ** BigInt(a.exponent - exponent);
  const scaledB = b.unscaled * 10n ** BigInt(b.exponent - exponent);
  return scaledA < scaledB ? -1 : scaledA > scaledB ? 1 : 0;
}

/**
 * Writes a decimal in digits alone, with a point where it has a fraction and never an exponent:
 * `150` and -2 is `1.50`, `15` and 2 is `1500`, `5` and -3 is `0.005`. The text is a number of
 * RFC 8259 and reads back to the same number, and to the same digits too wherever the exponent
 * is not positive: `0` and -2 is `0.00`, and `0` and 2 is `0`.
 *
 * The text is as long as the number is large or small: an exponent of a million writes a
 * million zeros.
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
