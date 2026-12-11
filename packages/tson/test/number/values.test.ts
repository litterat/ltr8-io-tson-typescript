import { describe, expect, it } from 'vitest';
import {
  floatText,
  hexFloatFormToNumber,
  JSON_NUMBER_GRAMMAR,
  numberFormToBigInt,
  numberFormToDecimal,
  numberFormToNumber,
  type BasedIntegerForm,
  type FloatForm,
  type HexFloatForm,
  type IntegerForm,
  type NumberForm,
} from '../../src/number/index.js';
import { ALL_ON, seeded } from './grammars.js';

/**
 * The value of a form: exact as a `bigint` and as a decimal, and the nearest binary64 as a
 * `number`. Forms of one number written differently are one value here.
 */
function form(text: string): NumberForm {
  const read = ALL_ON.tryParse(text);
  if (read === undefined) {
    throw new Error(`"${text}" is no number`);
  }
  return read;
}

function integer(text: string): IntegerForm | BasedIntegerForm {
  const read = form(text);
  if (read.kind !== 'INTEGER' && read.kind !== 'BASED_INTEGER') {
    throw new Error(`"${text}" is no integer`);
  }
  return read;
}

function float(text: string): FloatForm {
  const read = form(text);
  if (read.kind !== 'FLOAT') {
    throw new Error(`"${text}" is no float`);
  }
  return read;
}

function hexFloat(text: string): HexFloatForm {
  const read = ALL_ON.tryParseHexFloat(text);
  if (read === undefined) {
    throw new Error(`"${text}" is no hex float`);
  }
  return read;
}

/** A `number` as text that tells `-0` from `0`. */
function told(value: number): string {
  return Object.is(value, -0) ? '-0' : String(value);
}

describe('numberFormToBigInt', () => {
  const values: readonly (readonly [string, bigint])[] = [
    ['255', 255n],
    ['0xFF', 255n],
    ['0xff', 255n],
    ['0o377', 255n],
    ['0b1111_1111', 255n],
    ['0o755', 0o755n],
    ['0b1010', 0b1010n],
    ['1_000', 1000n],
    ['1000', 1000n],
    ['+42', 42n],
    ['42', 42n],
    ['-42', -42n],
    ['-0x1_F', -31n],
    ['0', 0n],
    ['-0', 0n],
    ['+0', 0n],
    ['123456789012345678901234567890', 123456789012345678901234567890n],
    ['-9007199254740993', -9007199254740993n],
    ['0x71C7656EC7ab88b098defB751B7401B5f6d8976F', 0x71c7656ec7ab88b098defb751b7401b5f6d8976fn],
  ];

  it.each(values)('reads %s exactly', (text, value) => {
    expect(numberFormToBigInt(integer(text))).toBe(value);
  });

  it('refuses a form that is no integer', () => {
    expect(() => numberFormToBigInt(form('1.5') as IntegerForm)).toThrow(TypeError);
    expect(() => numberFormToBigInt(form('.inf') as IntegerForm)).toThrow(TypeError);
  });

  // The host's reader of integers takes space, a prefix and no digit at all; none is a digit.
  it.each(['12x', '', ' 12', '12 ', '0x1F', '1.5', '-1', '_', '\u0661'])(
    'refuses digits that are not decimal digits: %j',
    (digits) => {
      expect(() => numberFormToBigInt({ kind: 'INTEGER', digits })).toThrow(RangeError);
    },
  );

  it('refuses digits that are not of the radix', () => {
    expect(() =>
      numberFormToBigInt({ kind: 'BASED_INTEGER', radix: 'OCTAL', digits: '8' }),
    ).toThrow(RangeError);
    expect(() =>
      numberFormToBigInt({ kind: 'BASED_INTEGER', radix: 'BINARY', digits: '2' }),
    ).toThrow(RangeError);
    expect(() => numberFormToBigInt({ kind: 'BASED_INTEGER', radix: 'HEX', digits: 'G' })).toThrow(
      RangeError,
    );
  });
});

describe('numberFormToDecimal', () => {
  const values: readonly (readonly [string, bigint, number])[] = [
    ['1.50', 150n, -2],
    ['1.5', 15n, -1],
    ['.5', 5n, -1],
    ['0.5', 5n, -1],
    ['1e5', 1n, 5],
    ['1E+2', 1n, 2],
    ['1e10', 1n, 10],
    ['6.02e23', 602n, 21],
    ['602e21', 602n, 21],
    ['1.5e-3', 15n, -4],
    ['-2e-3', -2n, -3],
    ['+2.50', 250n, -2],
    ['1_000.5', 10005n, -1],
    ['1000.5', 10005n, -1],
    ['1.0_5e1_0', 105n, 8],
    ['0.0', 0n, -1],
    ['-0.0', 0n, -1],
    ['0e3', 0n, 3],
    ['0.000', 0n, -3],
    ['1e0000000000000000000000000000000000001', 1n, 1],
    ['1234567890123456789012345.6789', 12345678901234567890123456789n, -4],
    ['1e2147483648', 1n, 2147483648],
    ['0.1e2147483649', 1n, 2147483648],
    ['1e-2147483647', 1n, -2147483647],
    ['0.0e2147483649', 0n, 2147483648],
  ];

  it.each(values)('reads %s exactly, with its digits', (text, unscaled, exponent) => {
    expect(numberFormToDecimal(float(text))).toStrictEqual({ unscaled, exponent });
  });

  it('answers a frozen value', () => {
    expect(Object.isFrozen(numberFormToDecimal(float('1.5')))).toBe(true);
  });

  // A scale past 32 bits is refused, and not rounded to one within them.
  it.each([
    '1e2147483649',
    '1e-2147483648',
    '1.5e-2147483647',
    '0e9999999999',
    '1e9007199254740993',
    '1e-99999999999999999999',
  ])('refuses %s, whose scale is outside -2^31 to 2^31 - 1', (text) => {
    expect(() => numberFormToDecimal(float(text))).toThrow(RangeError);
  });

  it('refuses a form that is no float', () => {
    expect(() => numberFormToDecimal(form('15') as FloatForm)).toThrow(TypeError);
    expect(() => numberFormToDecimal(form('.nan') as FloatForm)).toThrow(TypeError);
  });

  it('refuses digits that are not decimal digits', () => {
    expect(() =>
      numberFormToDecimal({ kind: 'FLOAT', integerPart: '1x', fractionDigits: '5' }),
    ).toThrow(RangeError);
    expect(() => numberFormToDecimal({ kind: 'FLOAT' })).toThrow(RangeError);
    expect(() =>
      numberFormToDecimal({ kind: 'FLOAT', integerPart: '1', exponent: { digits: '' } }),
    ).toThrow(RangeError);
  });
});

describe('numberFormToNumber', () => {
  const values: readonly (readonly [string, number])[] = [
    ['.nan', Number.NaN],
    ['.inf', Number.POSITIVE_INFINITY],
    ['.infinity', Number.POSITIVE_INFINITY],
    ['+.inf', Number.POSITIVE_INFINITY],
    ['-.inf', Number.NEGATIVE_INFINITY],
    ['-.infinity', Number.NEGATIVE_INFINITY],
    ['42', 42],
    ['+42', 42],
    ['-42', -42],
    ['0', 0],
    ['+0', 0],
    ['-0', -0],
    ['1_000', 1000],
    ['0xFF', 255],
    ['-0x1_F', -31],
    ['-0x0', -0],
    ['0b1010', 10],
    // Past 2^53 the nearest is taken, and of two as near the even one.
    ['9007199254740992', 9007199254740992],
    ['9007199254740993', 9007199254740992],
    ['9007199254740995', 9007199254740996],
    ['-9007199254740993', -9007199254740992],
    ['0x20000000000001', 9007199254740992],
    ['0x20000000000003', 9007199254740996],
    ['1.5', 1.5],
    ['.5', 0.5],
    ['-.5', -0.5],
    ['0.1', 0.1],
    ['0.0', 0],
    ['-0.0', -0],
    ['-0e5', -0],
    ['6.02e23', 6.02e23],
    ['602e21', 6.02e23],
    ['1_0.2_5e1_0', 102500000000],
    ['1E-2', 0.01],
    ['1e+2', 100],
    ['1e400', Number.POSITIVE_INFINITY],
    ['-1e400', Number.NEGATIVE_INFINITY],
    ['1e-400', 0],
    ['-1e-400', -0],
    ['1e99999999999999999999', Number.POSITIVE_INFINITY],
    ['1e-99999999999999999999', 0],
    ['4.9e-324', Number.MIN_VALUE],
    ['1.7976931348623157e308', Number.MAX_VALUE],
    ['2.2250738585072011e-308', 2.225073858507201e-308],
    ['0.1000000000000000055511151231257827021181583404541015625', 0.1],
  ];

  it.each(values)('reads %s to the nearest number', (text, value) => {
    expect(told(numberFormToNumber(form(text)))).toBe(told(value));
  });

  it('reads what the host reads as the host reads it', () => {
    for (const text of [
      '0',
      '-0',
      '17',
      '1.5',
      '-2.5e-3',
      '1e21',
      '123456789.123456789',
      '5e-324',
    ]) {
      expect(told(numberFormToNumber(form(text)))).toBe(told(Number(text)));
    }
  });

  it('refuses digits that are not digits', () => {
    expect(() => numberFormToNumber({ kind: 'INTEGER', digits: ' 1' })).toThrow(RangeError);
    expect(() =>
      numberFormToNumber({ kind: 'FLOAT', integerPart: '1', fractionDigits: 'e5' }),
    ).toThrow(RangeError);
    expect(() => numberFormToNumber({ kind: 'ELSE' } as unknown as NumberForm)).toThrow(TypeError);
  });
});

describe('hexFloatFormToNumber', () => {
  const values: readonly (readonly [string, number])[] = [
    ['0x1.8p3', 12],
    ['0x.8p1', 1],
    ['0x1p0', 1],
    ['0x1P3', 8],
    ['0xAp-1', 5],
    ['0xa.8p0', 10.5],
    ['-0x1.8p1', -3],
    ['+0x1p+3', 8],
    ['0x1_0p3', 128],
    ['0x1p1_0', 1024],
    ['0x0p0', 0],
    ['-0x0p0', -0],
    ['0x0.0p99999', 0],
    ['-0x.0p-99999', -0],
    // The ends of a binary64's range.
    ['0x1.fffffffffffffp1023', Number.MAX_VALUE],
    ['0x1p-1022', 2.2250738585072014e-308],
    ['0x1p-1074', Number.MIN_VALUE],
    ['-0x1p-1074', -Number.MIN_VALUE],
    ['0x0.8p-1073', Number.MIN_VALUE],
    // Past them: an infinity, or zero with the sign.
    ['0x1p1024', Number.POSITIVE_INFINITY],
    ['-0x1p1024', Number.NEGATIVE_INFINITY],
    ['0x1p99999999999999999999', Number.POSITIVE_INFINITY],
    ['0x1p-1076', 0],
    ['-0x1p-1076', -0],
    ['0x1p-99999999999999999999', 0],
    // Halfway between two is the even one; the least above or below halfway is the nearer.
    ['0x1.00000000000008p0', 1],
    ['0x1.000000000000081p0', 1.0000000000000002],
    ['0x1.00000000000018p0', 1.0000000000000004],
    ['0x1.00000000000017fp0', 1.0000000000000002],
    ['0x1.fffffffffffff8p1023', Number.POSITIVE_INFINITY],
    ['0x1.fffffffffffff7fp1023', Number.MAX_VALUE],
    ['0x1p-1075', 0],
    ['0x1.0000000000001p-1075', Number.MIN_VALUE],
    ['0x1.8p-1074', 1e-323],
    ['0x1.4p-1074', Number.MIN_VALUE],
    ['0x2.8p-1074', 1e-323],
    ['0x123456789abcdefp0', 81985529216486900],
  ];

  it.each(values)('reads %s to the nearest number', (text, value) => {
    expect(told(hexFloatFormToNumber(hexFloat(text)))).toBe(told(value));
  });

  it('reads an integer mantissa as the integer rounds', () => {
    const random = seeded(11);
    for (let i = 0; i < 2_000; i++) {
      let digits = '';
      const length = 1 + Math.floor(random() * 40);
      for (let d = 0; d < length; d++) {
        digits += Math.floor(random() * 16).toString(16);
      }
      const exponent = Math.floor(random() * 80);
      expect(hexFloatFormToNumber(hexFloat(`0x${digits}p${String(exponent)}`))).toBe(
        Number(BigInt(`0x${digits}`) << BigInt(exponent)),
      );
    }
  });

  // Every binary64 is a hex float of 13 digits after the point, which reads back to it.
  it('reads back every number written from its bits', () => {
    const random = seeded(12);
    const view = new DataView(new ArrayBuffer(8));
    for (let i = 0; i < 5_000; i++) {
      view.setUint32(0, Math.floor(random() * 0x100000000));
      view.setUint32(4, Math.floor(random() * 0x100000000));
      // One in eight is made subnormal, which random bits almost never are.
      if (i % 8 === 0) {
        view.setUint16(0, view.getUint16(0) & 0x800f);
      }
      const value = view.getFloat64(0);
      if (!Number.isFinite(value)) {
        continue;
      }
      const bits = view.getBigUint64(0);
      const field = Number((bits >> 52n) & 0x7ffn);
      const fraction = (bits & ((1n << 52n) - 1n)).toString(16).padStart(13, '0');
      const text =
        (value < 0 || Object.is(value, -0) ? '-' : '') +
        (field === 0 ? `0x0.${fraction}p-1022` : `0x1.${fraction}p${String(field - 1023)}`);
      expect(told(hexFloatFormToNumber(hexFloat(text)))).toBe(told(value));
    }
  });

  it('refuses a form with no digit, or with digits that are not hexadecimal', () => {
    expect(() => hexFloatFormToNumber({ exponent: { digits: '0' } })).toThrow(RangeError);
    expect(() => hexFloatFormToNumber({ integerDigits: 'g', exponent: { digits: '0' } })).toThrow(
      RangeError,
    );
    expect(() => hexFloatFormToNumber({ integerDigits: '1', exponent: { digits: 'a' } })).toThrow(
      RangeError,
    );
  });
});

describe('floatText', () => {
  const texts: readonly (readonly [number, string])[] = [
    [Number.NaN, '.nan'],
    [Number.POSITIVE_INFINITY, '+.inf'],
    [Number.NEGATIVE_INFINITY, '-.inf'],
    [0, '0.0'],
    [-0, '-0.0'],
    [12, '12.0'],
    [-12, '-12.0'],
    [1.5, '1.5'],
    [-2.5, '-2.5'],
    [0.1, '0.1'],
    [1e21, '1e+21'],
    [1e-7, '1e-7'],
    [123456789012345680000, '123456789012345680000.0'],
    [Number.MAX_VALUE, '1.7976931348623157e+308'],
    [Number.MIN_VALUE, '5e-324'],
    [9007199254740992, '9007199254740992.0'],
  ];

  it.each(texts)('writes %d as %s', (value, text) => {
    expect(floatText(value)).toBe(text);
  });

  it('writes a number that reads back to it, as a float or a special value', () => {
    const random = seeded(13);
    const view = new DataView(new ArrayBuffer(8));
    const values = [0, -0, 1, -1, 1e21, 1e-7, Number.NaN, Number.POSITIVE_INFINITY];
    for (let i = 0; i < 5_000; i++) {
      view.setUint32(0, Math.floor(random() * 0x100000000));
      view.setUint32(4, Math.floor(random() * 0x100000000));
      values.push(view.getFloat64(0));
    }
    for (const value of values) {
      const read = form(floatText(value));
      expect(read.kind === 'FLOAT' || read.kind === 'SPECIAL_VALUE').toBe(true);
      expect(told(numberFormToNumber(read))).toBe(told(value));
    }
  });

  it('writes a finite number as a number of JSON', () => {
    for (const value of [0, -0, 12, 1.5, 1e21, 1e-7, Number.MAX_VALUE, Number.MIN_VALUE]) {
      expect(JSON_NUMBER_GRAMMAR.tryParse(floatText(value))).toBeDefined();
    }
  });

  it('refuses a value that is not a number', () => {
    expect(() => floatText('1' as unknown as number)).toThrow(TypeError);
    expect(() => floatText(1n as unknown as number)).toThrow(TypeError);
  });
});
