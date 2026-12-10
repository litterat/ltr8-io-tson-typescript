import { describe, expect, it } from 'vitest';
import {
  compareRationals,
  rational,
  rationalFormToRational,
  rationalText,
  type RationalForm,
} from '../../src/number/index.js';
import { ALL_ON } from './grammars.js';

/**
 * A rational is kept as written and compared by the number it is.
 */
function form(text: string): RationalForm {
  const read = ALL_ON.tryParseRational(text);
  if (read === undefined) {
    throw new Error(`"${text}" is no rational`);
  }
  return read;
}

describe('rational', () => {
  it('keeps the numerator and the denominator it is given, and reduces neither', () => {
    expect(rational(2n, 4n)).toStrictEqual({ numerator: 2n, denominator: 4n });
  });

  it('may have a numerator that is negative or zero', () => {
    expect(rational(-2n, 3n).numerator).toBe(-2n);
    expect(rational(0n, 3n).numerator).toBe(0n);
  });

  it('refuses a denominator that is zero or negative', () => {
    expect(() => rational(1n, 0n)).toThrow(new RangeError('denominator must be positive'));
    expect(() => rational(1n, -3n)).toThrow(new RangeError('denominator must be positive'));
  });

  it('refuses a part that is not a bigint', () => {
    expect(() => rational(1 as unknown as bigint, 2n)).toThrow(TypeError);
    expect(() => rational(1n, 2 as unknown as bigint)).toThrow(TypeError);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(rational(1n, 2n))).toBe(true);
  });
});

describe('compareRationals', () => {
  it('finds the same number written differently the same', () => {
    expect(compareRationals(rational(2n, 4n), rational(1n, 2n))).toBe(0);
    expect(compareRationals(rational(1n, 2n), rational(2n, 4n))).toBe(0);
    expect(compareRationals(rational(-2n, 4n), rational(-1n, 2n))).toBe(0);
  });

  it('finds every zero the same, whatever its denominator', () => {
    expect(compareRationals(rational(0n, 3n), rational(0n, 7n))).toBe(0);
  });

  it('tells different numbers apart', () => {
    expect(compareRationals(rational(1n, 2n), rational(1n, 3n))).not.toBe(0);
  });

  it('orders by the number', () => {
    expect(compareRationals(rational(1n, 2n), rational(2n, 3n))).toBe(-1);
    expect(compareRationals(rational(2n, 3n), rational(1n, 2n))).toBe(1);
    expect(compareRationals(rational(-1n, 2n), rational(1n, 3n))).toBe(-1);
    expect(compareRationals(rational(-1n, 2n), rational(-2n, 3n))).toBe(1);
    expect(compareRationals(rational(0n, 5n), rational(-1n, 1000n))).toBe(1);
  });

  it('orders numbers no number holds', () => {
    const large = 10n ** 40n;
    expect(compareRationals(rational(large + 1n, large), rational(large, large - 1n))).toBe(-1);
    expect(compareRationals(rational(large, 3n * large), rational(1n, 3n))).toBe(0);
  });
});

describe('rationalText', () => {
  it('writes the numerator, a slash and the denominator, as they are', () => {
    expect(rationalText(rational(2n, 4n))).toBe('2/4');
    expect(rationalText(rational(-2n, 4n))).toBe('-2/4');
    expect(rationalText(rational(0n, 5n))).toBe('0/5');
  });

  it('writes what the grammar reads back to the same parts', () => {
    for (const value of [
      rational(2n, 4n),
      rational(-7n, 3n),
      rational(0n, 1n),
      rational(10n ** 30n, 7n),
    ]) {
      expect(rationalFormToRational(form(rationalText(value)))).toStrictEqual(value);
    }
  });
});

describe('rationalFormToRational', () => {
  const values: readonly (readonly [string, bigint, bigint])[] = [
    ['2/3', 2n, 3n],
    ['-2/3', -2n, 3n],
    ['+2/3', 2n, 3n],
    ['2/4', 2n, 4n],
    ['-2/4', -2n, 4n],
    ['0/5', 0n, 5n],
    ['-0/5', 0n, 5n],
    ['1_0/1_000', 10n, 1000n],
    [
      '123456789012345678901234567890/98765432109876543210',
      123456789012345678901234567890n,
      98765432109876543210n,
    ],
  ];

  it.each(values)('reads %s exactly, as written', (text, numerator, denominator) => {
    expect(rationalFormToRational(form(text))).toStrictEqual({ numerator, denominator });
  });

  it('answers a frozen value', () => {
    expect(Object.isFrozen(rationalFormToRational(form('1/2')))).toBe(true);
  });

  it('refuses a form the grammar does not give', () => {
    expect(() => rationalFormToRational({ numerator: '1', denominator: '0' })).toThrow(RangeError);
    expect(() => rationalFormToRational({ numerator: '1', denominator: '' })).toThrow(RangeError);
    expect(() => rationalFormToRational({ numerator: '-1', denominator: '2' })).toThrow(RangeError);
    expect(() => rationalFormToRational({ numerator: '1', denominator: '0x2' })).toThrow(
      RangeError,
    );
  });
});
