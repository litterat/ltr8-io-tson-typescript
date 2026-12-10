import type { Decimal } from './decimal.js';

/**
 * An exact value as another of the host's kinds of number: an integer as a `number` where a
 * `number` holds it, an integer as a decimal, a decimal as the nearest `number`, and a `number`
 * as the decimal it is exactly. Each says whether it is exact, and the one that cannot be exact
 * for every value refuses the values it cannot hold.
 */

const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * An integer as a `number`, exactly: the answer is a safe integer, one of magnitude at most
 * 2^53 - 1, where every integer is a `number` of its own.
 *
 * @throws RangeError if `value` is outside that range: it is not rounded. `Number(value)` is the
 *   host's conversion that rounds.
 * @throws TypeError if `value` is not a `bigint`
 */
export function bigintToSafeInteger(value: bigint): number {
  if (typeof value !== 'bigint') {
    throw new TypeError('value must be a bigint');
  }
  if (value < MIN_SAFE || value > MAX_SAFE) {
    throw new RangeError('the integer is outside the safe integers of a number');
  }
  return Number(value);
}

/**
 * An integer as a decimal, exactly: `value` and an exponent of 0.
 *
 * @throws TypeError if `value` is not a `bigint`
 */
export function decimalFromBigInt(value: bigint): Decimal {
  if (typeof value !== 'bigint') {
    throw new TypeError('value must be a bigint');
  }
  return Object.freeze({ unscaled: value, exponent: 0 });
}

/**
 * The `number` nearest to a decimal, an IEEE 754 binary64, as the host reads decimal text: exact
 * only where the decimal is a value a binary64 holds, and an infinity or a zero where it is past
 * what one holds. A decimal that is zero is `0`, a decimal having no negative zero; `-0` is the
 * answer only for a negative decimal too small for a binary64.
 */
export function decimalToNumber(value: Decimal): number {
  return Number(`${value.unscaled.toString()}e${String(value.exponent)}`);
}

/**
 * The decimal a finite `number` is, exactly: every binary64 is a whole number of powers of two,
 * and so has a decimal expansion that ends. It is the value the bits hold and not the shortest
 * decimal that reads back to them: `0.1` is
 * 0.1000000000000000055511151231257827021181583404541015625. Both zeros are 0.
 *
 * @throws RangeError if `value` is `NaN` or an infinity, which no decimal is
 * @throws TypeError if `value` is not a `number`
 */
export function decimalFromNumber(value: number): Decimal {
  if (typeof value !== 'number') {
    throw new TypeError('value must be a number');
  }
  if (!Number.isFinite(value)) {
    throw new RangeError('NaN and the infinities are no decimal');
  }
  if (value === 0) {
    return Object.freeze({ unscaled: 0n, exponent: 0 });
  }
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const negative = bits >> 63n === 1n;
  const field = (bits >> 52n) & 0x7ffn;
  let mantissa = bits & ((1n << 52n) - 1n);
  let exponent: number;
  if (field === 0n) {
    // Subnormal: the fraction is the whole count, in the smallest quantum.
    exponent = -1074;
  } else {
    mantissa |= 1n << 52n;
    exponent = Number(field) - 1075;
  }
  // Each factor of two shed here is a digit the decimal does not need.
  while ((mantissa & 1n) === 0n) {
    mantissa >>= 1n;
    exponent += 1;
  }
  // A negative power of two is that power of five over the same power of ten.
  const unscaled =
    exponent >= 0 ? mantissa << BigInt(exponent) : mantissa * 5n ** BigInt(-exponent);
  return Object.freeze({
    unscaled: negative ? -unscaled : unscaled,
    exponent: exponent >= 0 ? 0 : exponent,
  });
}
