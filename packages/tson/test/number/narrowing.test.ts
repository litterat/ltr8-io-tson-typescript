import { describe, expect, it } from 'vitest';
import {
  bigintToSafeInteger,
  compareDecimals,
  decimalFromBigInt,
  decimalFromNumber,
  decimalText,
  decimalToNumber,
} from '../../src/number/index.js';
import { seeded } from './grammars.js';

/**
 * An exact value as another kind of number: exactly, or refused, except for `decimalToNumber`,
 * which answers the nearest.
 */
function told(value: number): string {
  return Object.is(value, -0) ? '-0' : String(value);
}

describe('bigintToSafeInteger', () => {
  it.each([0n, 255n, -255n, 9007199254740991n, -9007199254740991n])('holds %d', (value) => {
    expect(bigintToSafeInteger(value)).toBe(Number(value));
    expect(BigInt(bigintToSafeInteger(value))).toBe(value);
  });

  it.each([9007199254740992n, -9007199254740992n, 9007199254740993n, 2n ** 60n, -(2n ** 200n)])(
    'refuses %d, and does not round it',
    (value) => {
      expect(() => bigintToSafeInteger(value)).toThrow(
        new RangeError('the integer is outside the safe integers of a number'),
      );
    },
  );

  it('refuses a value that is not a bigint', () => {
    expect(() => bigintToSafeInteger(1 as unknown as bigint)).toThrow(TypeError);
  });
});

describe('decimalFromBigInt', () => {
  it('is the integer and an exponent of 0', () => {
    expect(decimalFromBigInt(255n)).toStrictEqual({ unscaled: 255n, exponent: 0 });
    expect(decimalFromBigInt(-(10n ** 30n))).toStrictEqual({
      unscaled: -(10n ** 30n),
      exponent: 0,
    });
    expect(Object.isFrozen(decimalFromBigInt(1n))).toBe(true);
  });

  it('refuses a value that is not a bigint', () => {
    expect(() => decimalFromBigInt(1 as unknown as bigint)).toThrow(TypeError);
  });
});

describe('decimalToNumber', () => {
  const values: readonly (readonly [bigint, number, number])[] = [
    [5n, -1, 0.5],
    [3n, -1, 0.3],
    [1n, -1, 0.1],
    [15n, -1, 1.5],
    [-25n, -1, -2.5],
    [602n, 21, 6.02e23],
    [1n, 2, 100],
    [0n, 0, 0],
    [0n, -3, 0],
    [0n, 400, 0],
    [9007199254740993n, 0, 9007199254740992],
    [123456789012345678901234567890n, -20, 1234567890.1234567],
    [1n, 400, Number.POSITIVE_INFINITY],
    [-1n, 400, Number.NEGATIVE_INFINITY],
    [1n, -400, 0],
    // A negative number too small for a number is the zero with its sign.
    [-1n, -400, -0],
    [1n, 9007199254740991, Number.POSITIVE_INFINITY],
    [1n, -9007199254740991, 0],
    [49n, -325, Number.MIN_VALUE],
    [17976931348623157n, 292, Number.MAX_VALUE],
  ];

  it.each(values)('reads %d and %d to the nearest number', (unscaled, exponent, value) => {
    expect(told(decimalToNumber({ unscaled, exponent }))).toBe(told(value));
  });
});

describe('decimalFromNumber', () => {
  it('is the value the bits hold, exactly', () => {
    expect(decimalFromNumber(0.5)).toStrictEqual({ unscaled: 5n, exponent: -1 });
    expect(decimalFromNumber(-0.125)).toStrictEqual({ unscaled: -125n, exponent: -3 });
    expect(decimalFromNumber(3.25)).toStrictEqual({ unscaled: 325n, exponent: -2 });
    expect(decimalFromNumber(100)).toStrictEqual({ unscaled: 100n, exponent: 0 });
    expect(decimalFromNumber(1e10)).toStrictEqual({ unscaled: 10000000000n, exponent: 0 });
    expect(decimalFromNumber(2 ** 60)).toStrictEqual({ unscaled: 2n ** 60n, exponent: 0 });
  });

  it('is not the shortest decimal that reads back to the number', () => {
    expect(decimalText(decimalFromNumber(0.1))).toBe(
      '0.1000000000000000055511151231257827021181583404541015625',
    );
  });

  it('is 0 for both zeros', () => {
    expect(decimalFromNumber(0)).toStrictEqual({ unscaled: 0n, exponent: 0 });
    expect(decimalFromNumber(-0)).toStrictEqual({ unscaled: 0n, exponent: 0 });
  });

  it('holds the smallest and the largest number', () => {
    expect(decimalFromNumber(Number.MIN_VALUE)).toStrictEqual({
      unscaled: 5n ** 1074n,
      exponent: -1074,
    });
    expect(decimalFromNumber(-Number.MAX_VALUE)).toStrictEqual({
      unscaled: -(2n ** 1024n - 2n ** 971n),
      exponent: 0,
    });
  });

  it('answers a frozen value', () => {
    expect(Object.isFrozen(decimalFromNumber(1.5))).toBe(true);
    expect(Object.isFrozen(decimalFromNumber(0))).toBe(true);
  });

  it('reads back to the number, and is ordered as the number is', () => {
    const random = seeded(14);
    const view = new DataView(new ArrayBuffer(8));
    const values = [
      1, -1, 3.25, 100, -0.125, 1e10, 123456.789, 5e-324, 1e-310, 1.7976931348623157e308,
    ];
    for (let i = 0; i < 2_000; i++) {
      view.setUint32(0, Math.floor(random() * 0x100000000));
      view.setUint32(4, Math.floor(random() * 0x100000000));
      if (i % 8 === 0) {
        view.setUint16(0, view.getUint16(0) & 0x800f);
      }
      const value = view.getFloat64(0);
      if (Number.isFinite(value) && value !== 0) {
        values.push(value);
      }
    }
    for (const value of values) {
      const exact = decimalFromNumber(value);
      expect(decimalToNumber(exact)).toBe(value);
      expect(compareDecimals(exact, decimalFromNumber(-value))).toBe(value > 0 ? 1 : -1);
      expect(compareDecimals(exact, decimalFromNumber(0))).toBe(value > 0 ? 1 : -1);
    }
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'refuses %d, which no decimal is',
    (value) => {
      expect(() => decimalFromNumber(value)).toThrow(
        new RangeError('NaN and the infinities are no decimal'),
      );
    },
  );

  it('refuses a value that is not a number', () => {
    expect(() => decimalFromNumber(1n as unknown as number)).toThrow(TypeError);
    expect(() => decimalFromNumber('1' as unknown as number)).toThrow(TypeError);
  });
});
