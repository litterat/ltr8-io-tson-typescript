import type { Decimal } from './decimal.js';

/**
 * An exact value that is held: `unscaled` times ten to the power `exponent`, the exponent of any
 * size.
 */
export interface Exact {
  readonly unscaled: bigint;
  readonly exponent: bigint;
}

/**
 * An exact value as the digits that write it: `digits` times ten to the power `exponent`, with no
 * zero before or after them, so that a number has one such value. Zero is no digits and the
 * exponent 0.
 *
 * A value is compared and divided in this form, so that a text is judged without an integer of
 * its length made: a host holds no integer past a length of its own, JavaScriptCore none of
 * 315,653 digits, and one it does hold costs more than its digits to make.
 */
export interface Written {
  readonly negative: boolean;
  readonly digits: string;
  readonly exponent: bigint;
}

const ZERO = 0x30;

/** The value of a run of plain decimal digits, the last of them in the place `exponent` states. */
export function written(negative: boolean, digits: string, exponent: bigint): Written {
  let first = 0;
  while (first < digits.length && digits.charCodeAt(first) === ZERO) {
    first += 1;
  }
  if (first === digits.length) {
    return { negative: false, digits: '', exponent: 0n };
  }
  let end = digits.length;
  while (digits.charCodeAt(end - 1) === ZERO) {
    end -= 1;
  }
  const zeros = digits.length - end;
  return {
    negative,
    digits: digits.slice(first, end),
    exponent: zeros === 0 ? exponent : exponent + BigInt(zeros),
  };
}

/** A value that is held, as its digits. */
export function writtenOf(value: Exact): Written {
  const negative = value.unscaled < 0n;
  const magnitude = negative ? -value.unscaled : value.unscaled;
  return written(negative, magnitude.toString(), value.exponent);
}

/**
 * Orders two values by the numbers they are: negative where `a` is less than `b`, positive where
 * it is greater, and 0 where they are one number.
 */
export function compareWritten(a: Written, b: Written): number {
  const signA = a.digits === '' ? 0 : a.negative ? -1 : 1;
  const signB = b.digits === '' ? 0 : b.negative ? -1 : 1;
  if (signA !== signB) {
    return signA < signB ? -1 : 1;
  }
  if (signA === 0) {
    return 0;
  }
  // The place of the leading digit decides wherever it differs. Where it is the same, the digits
  // stand place under place, so the two are ordered as their digits are as text: the one that
  // runs out first is the lesser, the other going on to a digit that is not zero.
  const leadA = BigInt(a.digits.length) + a.exponent;
  const leadB = BigInt(b.digits.length) + b.exponent;
  if (leadA !== leadB) {
    return leadA < leadB ? -signA : signA;
  }
  return a.digits === b.digits ? 0 : a.digits < b.digits ? -signA : signA;
}

/** As many digits as are read into one integer at a time. */
const CHUNK = 1000;

/** The remainder of an integer, given as its digits, over `modulus`, which is above zero. */
export function remainder(digits: string, modulus: bigint): bigint {
  let rest = 0n;
  for (let at = 0; at < digits.length; at += CHUNK) {
    const chunk = digits.slice(at, at + CHUNK);
    rest = (rest * 10n ** BigInt(chunk.length) + BigInt(chunk)) % modulus;
  }
  return rest;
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
  return compareWritten(writtenOf(a), writtenOf(b));
}
