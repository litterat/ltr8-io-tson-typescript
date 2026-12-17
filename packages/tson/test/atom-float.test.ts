import { describe, expect, it } from 'vitest';
import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import { createFloatParser } from '../src/atom/numeric/float.js';
import type { AtomToken } from '../src/atom/contract.js';
import type { FloatType } from '../src/schema/meta/atoms-numeric.js';

// §5.6's float32/float64 atoms -- IEEE 754-2019's two built-in-annotated formats, defined against
// §7.6's integer/float/hex-float/special-value productions.

function token(text: string): AtomToken {
  return { text, form: 'unquoted' };
}

const UNCONSTRAINED_FLOAT: Omit<FloatType, 'format'> = {
  kind: 'float_type',
  allowNan: true,
  allowInfinity: true,
  allowSubnormal: true,
  allowNegativeZero: true,
};

const FLOAT32: FloatType = { ...UNCONSTRAINED_FLOAT, format: 'BINARY32' };
const FLOAT64: FloatType = { ...UNCONSTRAINED_FLOAT, format: 'BINARY64' };

describe('§5.6 float atoms -- accepted forms', () => {
  it('accepts a bare integer token', () => {
    expect(createFloatParser('float64', FLOAT64).read(token('42'))).toBe(42);
  });

  it('12.5 (= 12 + 2^-1) is exactly representable on the binary64 grid', () => {
    expect(createFloatParser('float64', FLOAT64).read(token('12.5'))).toBe(12.5);
  });

  it('-3.5 (= -(3 + 2^-1)) is exactly representable on the binary32 grid', () => {
    expect(createFloatParser('float32', FLOAT32).read(token('-3.5'))).toBe(-3.5);
  });

  it('0x1.8p3 = 1.5 * 2^3 = 12.0 (hex-float, only reachable through the float atoms)', () => {
    expect(createFloatParser('float64', FLOAT64).read(token('0x1.8p3'))).toBe(12);
  });

  it("0x.8p1 = 0.5 * 2^1 = 1.0 (hex-float's no-integer-part alternative)", () => {
    expect(createFloatParser('float32', FLOAT32).read(token('0x.8p1'))).toBe(1);
  });

  it('a separator in a hex-float is no digit: 0x1_0p3 = 16 * 2^3 and 0x1p1_0 = 2^10', () => {
    const float64 = createFloatParser('float64', FLOAT64);
    expect(float64.read(token('0x1_0p3'))).toBe(128);
    expect(float64.read(token('0x1p1_0'))).toBe(1024);
    expect(float64.read(token('0x1_0.8_0p1_0'))).toBe(16896);
  });

  it('a hex-float past binary64 is an infinity, and one below it a zero, whatever the exponent', () => {
    const float64 = createFloatParser('float64', FLOAT64);
    expect(float64.read(token('0x1p99999999999'))).toBe(Number.POSITIVE_INFINITY);
    expect(float64.read(token('-0x1p99999999999'))).toBe(Number.NEGATIVE_INFINITY);
    expect(float64.read(token('0x1p-99999999999'))).toBe(0);
  });

  it('a hex-float between two binary64 values is the nearer, and the even one of two as near', () => {
    const float64 = createFloatParser('float64', FLOAT64);
    expect(float64.read(token('0x1.00000000000008p0'))).toBe(1);
    expect(float64.read(token('0x1.00000000000018p0'))).toBe(1.0000000000000004);
    expect(float64.read(token('0x1.000000000000081p0'))).toBe(1.0000000000000002);
  });

  it('rejects a based-integer token -- accepted forms are integer/float/hex-float/special-value, not based-integer', () => {
    expect(() => createFloatParser('float64', FLOAT64).read(token('0xFF'))).toThrow(
      TsonAtomParseError,
    );
  });

  it('rejects a non-numeric token', () => {
    expect(() => createFloatParser('float32', FLOAT32).read(token('twelve'))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('§5.6 float atoms -- special values (§7.6, unlike !number)', () => {
  it('.nan, +.inf, -.inf resolve to their IEEE 754 host values', () => {
    const float64 = createFloatParser('float64', FLOAT64);
    expect(Number.isNaN(float64.read(token('.nan')))).toBe(true);
    expect(float64.read(token('+.inf'))).toBe(Number.POSITIVE_INFINITY);
    expect(float64.read(token('-.inf'))).toBe(Number.NEGATIVE_INFINITY);
  });

  it('allow_nan: false rejects .nan', () => {
    const noNan: FloatType = { ...FLOAT64, allowNan: false };
    expect(() => createFloatParser('float64', noNan).read(token('.nan'))).toThrow(
      TsonAtomValidationError,
    );
  });

  it('allow_infinity: false rejects +.inf', () => {
    const noInf: FloatType = { ...FLOAT64, allowInfinity: false };
    expect(() => createFloatParser('float64', noInf).read(token('+.inf'))).toThrow(
      TsonAtomValidationError,
    );
  });

  it('allow_negative_zero: false rejects -0.0 but not +0.0', () => {
    const noNegZero: FloatType = { ...FLOAT64, allowNegativeZero: false };
    const parser = createFloatParser('float64', noNegZero);
    expect(() => parser.read(token('-0.0'))).toThrow(TsonAtomValidationError);
    expect(parser.read(token('0.0'))).toBe(0);
  });

  it('allow_subnormal: false rejects a subnormal binary32 value', () => {
    const noSubnormal: FloatType = { ...FLOAT32, allowSubnormal: false };
    // 2^-140 is far below binary32's minimum normal (2^-126).
    expect(() => createFloatParser('float32', noSubnormal).read(token('0x1p-140'))).toThrow(
      TsonAtomValidationError,
    );
  });
});

describe('§5.6 float atoms -- bounds', () => {
  it('min/max reject values outside the declared range', () => {
    const bounded: FloatType = {
      ...FLOAT64,
      min: { unscaledValue: 0n, scale: 0 },
      max: { unscaledValue: 100n, scale: 0 },
    };
    const parser = createFloatParser('float64', bounded);
    expect(parser.read(token('50'))).toBe(50);
    expect(() => parser.read(token('-1'))).toThrow(TsonAtomValidationError);
    expect(() => parser.read(token('101'))).toThrow(TsonAtomValidationError);
  });

  // A bound is the binary64 nearest its decimal, which is what the same digits read to as a value.
  it('a bound written with a fraction admits the value written with the same digits', () => {
    const bounded: FloatType = {
      ...FLOAT64,
      min: { unscaledValue: 3n, scale: 1 },
      max: { unscaledValue: 7n, scale: 1 },
    };
    const parser = createFloatParser('float64', bounded);
    expect(parser.read(token('0.3'))).toBe(0.3);
    expect(parser.read(token('0.7'))).toBe(0.7);
    expect(() => parser.read(token('0.29999999999999993'))).toThrow(TsonAtomValidationError);
    expect(() => parser.read(token('0.7000000000000002'))).toThrow(TsonAtomValidationError);
  });
});

describe('§5.6 float atoms -- write round-trips through read', () => {
  it('a written non-finite/negative-zero/finite value re-parses to the same bits', () => {
    const parser = createFloatParser('float64', FLOAT64);
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0, 1.5]) {
      const text = parser.write(value);
      const roundTripped = parser.read(token(text));
      if (Number.isNaN(value)) {
        expect(Number.isNaN(roundTripped)).toBe(true);
      } else {
        expect(Object.is(roundTripped, value)).toBe(true);
      }
    }
  });
});

describe('§5.6 float atoms -- a bound judges the value as written, before rounding', () => {
  const tenth = { unscaledValue: 1n, scale: 1 };
  const bounded = (format: FloatType['format'], bounds: Partial<FloatType>) =>
    createFloatParser('t', { ...UNCONSTRAINED_FLOAT, format, ...bounds });

  it('admits 0.1 under max: 0.1 at both widths, though the nearest float is above it', () => {
    expect(bounded('BINARY32', { max: tenth }).read(token('0.1'))).toBe(Math.fround(0.1));
    expect(bounded('BINARY64', { max: tenth }).read(token('0.1'))).toBe(0.1);
  });

  it('refuses a text above the bound that rounds onto it', () => {
    expect(() => bounded('BINARY64', { max: tenth }).read(token('0.10000000000000000001'))).toThrow(
      '"0.10000000000000000001" is greater than the maximum 0.1',
    );
  });

  it('admits no NaN under any bound, and orders the infinities', () => {
    const natural = bounded('BINARY64', { min: { unscaledValue: 0n, scale: 0 } });
    expect(() => natural.read(token('.nan'))).toThrow(
      '".nan" is NaN, which no bound admits (>= 0)',
    );
    expect(() => natural.read(token('-.inf'))).toThrow(TsonAtomValidationError);
    expect(natural.read(token('.inf'))).toBe(Infinity);
    const finite = bounded('BINARY64', { max: { unscaledValue: 1n, scale: -300 } });
    expect(finite.read(token('1e300'))).toBe(1e300);
    expect(() => finite.read(token('+.inf'))).toThrow(TsonAtomValidationError);
  });

  it('leaves NaN to allow_nan where no bound is written', () => {
    expect(Number.isNaN(bounded('BINARY64', {}).read(token('.nan')))).toBe(true);
  });

  it('refuses a based-integer before it judges a bound', () => {
    expect(() => bounded('BINARY64', { max: tenth }).read(token('0x10'))).toThrow(
      TsonAtomParseError,
    );
  });
});
