import { describe, expect, it } from 'vitest';
import {
  compareDecimals,
  decimalText,
  JSON_NUMBER_GRAMMAR,
  numberFormToBigInt,
  numberFormToDecimal,
  type Decimal,
} from '../../src/number/index.js';

/**
 * A decimal is ordered by the number it is and written with the digits it holds.
 */
function decimal(unscaled: bigint, exponent: number): Decimal {
  return { unscaled, exponent };
}

/** The order of two decimals of small exponents, by bringing both to one exponent. */
function aligned(a: Decimal, b: Decimal): number {
  const exponent = Math.min(a.exponent, b.exponent);
  const left = a.unscaled * 10n ** BigInt(a.exponent - exponent);
  const right = b.unscaled * 10n ** BigInt(b.exponent - exponent);
  return left < right ? -1 : left > right ? 1 : 0;
}

describe('compareDecimals', () => {
  const orders: readonly (readonly [Decimal, Decimal, number])[] = [
    // One number written with different digits.
    [decimal(150n, -2), decimal(15n, -1), 0],
    [decimal(0n, 0), decimal(0n, -5), 0],
    [decimal(0n, 7), decimal(0n, -7), 0],
    [decimal(1n, 3), decimal(1000n, 0), 0],
    [decimal(-25n, -1), decimal(-2500n, -3), 0],
    [decimal(602n, 21), decimal(6020n, 20), 0],
    // By sign.
    [decimal(-1n, 0), decimal(1n, 0), -1],
    [decimal(1n, -9), decimal(0n, 0), 1],
    [decimal(-1n, -9), decimal(0n, 0), -1],
    [decimal(0n, 0), decimal(-1n, 99), 1],
    // By the place of the leading digit.
    [decimal(15n, -1), decimal(2n, 1), -1],
    [decimal(9n, 0), decimal(1n, 1), -1],
    [decimal(-9n, 0), decimal(-1n, 1), 1],
    [decimal(999n, -3), decimal(1n, 0), -1],
    // By the digits, where the leading digit is in one place.
    [decimal(15n, -1), decimal(149n, -2), 1],
    [decimal(15n, -1), decimal(151n, -2), -1],
    [decimal(-15n, -1), decimal(-149n, -2), -1],
    [
      decimal(1234567890123456789012345678901n, -5),
      decimal(1234567890123456789012345678902n, -5),
      -1,
    ],
    // With exponents no power of ten could be made for.
    [decimal(1n, 9007199254740991), decimal(1n, -9007199254740991), 1],
    [decimal(-1n, 9007199254740991), decimal(1n, -9007199254740991), -1],
    [decimal(-1n, 9007199254740991), decimal(-1n, -9007199254740991), -1],
    [decimal(5n, 9007199254740991), decimal(50n, 9007199254740990), 0],
    [decimal(5n, 9007199254740991), decimal(51n, 9007199254740990), -1],
  ];

  it.each(orders)('orders %o and %o as %d', (a, b, order) => {
    expect(compareDecimals(a, b)).toBe(order);
    expect(compareDecimals(b, a)).toBe(order === 0 ? 0 : -order);
  });

  it('orders every pair of small decimals as the numbers brought to one exponent', () => {
    const all: Decimal[] = [];
    for (let unscaled = -30n; unscaled <= 30n; unscaled++) {
      for (let exponent = -3; exponent <= 3; exponent++) {
        all.push(decimal(unscaled, exponent));
      }
    }
    const wrong: string[] = [];
    for (const a of all) {
      for (const b of all) {
        if (compareDecimals(a, b) !== aligned(a, b)) {
          wrong.push(`${decimalText(a)} and ${decimalText(b)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('decimalText', () => {
  const texts: readonly (readonly [bigint, number, string])[] = [
    [150n, -2, '1.50'],
    [15n, -1, '1.5'],
    [15n, 2, '1500'],
    [5n, -3, '0.005'],
    [-5n, -1, '-0.5'],
    [-12345n, -2, '-123.45'],
    [42n, 0, '42'],
    [-42n, 0, '-42'],
    [1n, 21, '1000000000000000000000'],
    [1n, -7, '0.0000001'],
    [0n, 0, '0'],
    [0n, -2, '0.00'],
    [0n, 2, '0'],
    [12345678901234567890123456789n, -4, '1234567890123456789012345.6789'],
  ];

  it.each(texts)('writes %d and %d as %s', (unscaled, exponent, text) => {
    expect(decimalText(decimal(unscaled, exponent))).toBe(text);
  });

  it('writes a number of JSON that reads back to the same number', () => {
    for (const [unscaled, exponent] of texts) {
      const value = decimal(unscaled, exponent);
      const form = JSON_NUMBER_GRAMMAR.tryParse(decimalText(value));
      if (form === undefined || form.kind === 'SPECIAL_VALUE') {
        throw new Error(`${decimalText(value)} is no number of JSON`);
      }
      const read =
        form.kind === 'FLOAT' ? numberFormToDecimal(form) : decimal(numberFormToBigInt(form), 0);
      expect(compareDecimals(read, value)).toBe(0);
      // With its digits too, wherever the exponent is not positive.
      if (exponent <= 0) {
        expect(read).toStrictEqual(value);
      }
    }
  });
});
