import { describe, expect, it } from 'vitest';
import { ALL_ON } from './grammars.js';

/**
 * The grammar with every switch on: each of the four alternatives of `number` with its parts as
 * written, what is no number, the three forms read only through their own entry points, and a
 * binary32's value.
 */
const parse = ALL_ON.tryParse;

describe('an integer', () => {
  it('is its digits, with no sign where none is written', () => {
    expect(parse('42')).toStrictEqual({ kind: 'INTEGER', digits: '42' });
  });

  it('may be the one digit 0', () => {
    expect(parse('0')).toStrictEqual({ kind: 'INTEGER', digits: '0' });
  });

  it('keeps the sign it is written with', () => {
    expect(parse('+42')).toStrictEqual({ kind: 'INTEGER', sign: 'PLUS', digits: '42' });
    expect(parse('-42')).toStrictEqual({ kind: 'INTEGER', sign: 'MINUS', digits: '42' });
    expect(parse('-0')).toStrictEqual({ kind: 'INTEGER', sign: 'MINUS', digits: '0' });
  });

  it('keeps its separators', () => {
    expect(parse('1_000_000')).toStrictEqual({ kind: 'INTEGER', digits: '1_000_000' });
  });

  it.each(['007', '00', '01'])('has no leading zero: %s', (text) => {
    expect(parse(text)).toBeUndefined();
  });

  it.each(['1__000', '100_', '_100', '1_', '0_1'])(
    'has a separator only between two digits: %s',
    (text) => {
      expect(parse(text)).toBeUndefined();
    },
  );

  it.each(['-', '+', '.', '', ' ', ' 1', '1 '])('is not %j', (text) => {
    expect(parse(text)).toBeUndefined();
  });
});

describe('a based integer', () => {
  it('is its radix and the digits after the prefix', () => {
    expect(parse('0xFF')).toStrictEqual({ kind: 'BASED_INTEGER', radix: 'HEX', digits: 'FF' });
    expect(parse('0o755')).toStrictEqual({ kind: 'BASED_INTEGER', radix: 'OCTAL', digits: '755' });
    expect(parse('0b1010')).toStrictEqual({
      kind: 'BASED_INTEGER',
      radix: 'BINARY',
      digits: '1010',
    });
  });

  it('has hexadecimal digits of either case, as written', () => {
    expect(parse('0xFf1a')).toStrictEqual({ kind: 'BASED_INTEGER', radix: 'HEX', digits: 'Ff1a' });
  });

  it('has a prefix in lower case only', () => {
    expect(parse('0XFF')).toBeUndefined();
    expect(parse('0O7')).toBeUndefined();
    expect(parse('0B1')).toBeUndefined();
  });

  it('keeps the sign it is written with, and its separators', () => {
    expect(parse('-0x1A')).toStrictEqual({
      kind: 'BASED_INTEGER',
      sign: 'MINUS',
      radix: 'HEX',
      digits: '1A',
    });
    expect(parse('+0b1_0')).toStrictEqual({
      kind: 'BASED_INTEGER',
      sign: 'PLUS',
      radix: 'BINARY',
      digits: '1_0',
    });
  });

  it('is read whatever its length', () => {
    expect(parse('0x71C7656EC7ab88b098defB751B7401B5f6d8976F')).toStrictEqual({
      kind: 'BASED_INTEGER',
      radix: 'HEX',
      digits: '71C7656EC7ab88b098defB751B7401B5f6d8976F',
    });
  });

  it.each(['0x', '0o', '0b'])('has at least one digit: %s', (text) => {
    expect(parse(text)).toBeUndefined();
  });

  // A prefix whose digits do not follow is put back and not eaten: what is left is the integer
  // 0 and more after it.
  it.each(['0o9', '0b2', '0xG', '0o8', '0x_1'])('has digits of its own radix: %s', (text) => {
    expect(parse(text)).toBeUndefined();
  });
});

describe('a float', () => {
  it('has an integer part and a fraction', () => {
    expect(parse('1.5')).toStrictEqual({ kind: 'FLOAT', integerPart: '1', fractionDigits: '5' });
  });

  it('may open with its point', () => {
    expect(parse('.5')).toStrictEqual({ kind: 'FLOAT', fractionDigits: '5' });
  });

  it('may have an exponent after its fraction', () => {
    expect(parse('6.02e23')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '6',
      fractionDigits: '02',
      exponent: { digits: '23' },
    });
  });

  it('may have an exponent and no fraction', () => {
    expect(parse('1e10')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '1',
      exponent: { digits: '10' },
    });
    expect(parse('1E10')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '1',
      exponent: { digits: '10' },
    });
  });

  it('keeps the sign of the number and the sign of the exponent', () => {
    expect(parse('-2e-3')).toStrictEqual({
      kind: 'FLOAT',
      sign: 'MINUS',
      integerPart: '2',
      exponent: { sign: 'MINUS', digits: '3' },
    });
    expect(parse('1.5E+3')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '1',
      fractionDigits: '5',
      exponent: { sign: 'PLUS', digits: '3' },
    });
  });

  it('keeps the sign of a zero', () => {
    expect(parse('+0.0')).toStrictEqual({
      kind: 'FLOAT',
      sign: 'PLUS',
      integerPart: '0',
      fractionDigits: '0',
    });
    expect(parse('-0.0')).toStrictEqual({
      kind: 'FLOAT',
      sign: 'MINUS',
      integerPart: '0',
      fractionDigits: '0',
    });
  });

  it('keeps the separators of every run of digits', () => {
    expect(parse('1_0.2_5e1_0')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '1_0',
      fractionDigits: '2_5',
      exponent: { digits: '1_0' },
    });
  });

  it.each(['5.', '1.2.3', '1._5', '1.5_', '3e', '1e+', '1.e5', '00.5', '01.5'])(
    'is not %s',
    (text) => {
      expect(parse(text)).toBeUndefined();
    },
  );
});

describe('a special value', () => {
  it('is an infinity written .inf or .infinity', () => {
    expect(parse('.inf')).toStrictEqual({ kind: 'SPECIAL_VALUE', special: 'INFINITY' });
    expect(parse('.infinity')).toStrictEqual({ kind: 'SPECIAL_VALUE', special: 'INFINITY' });
  });

  it('is an infinity with the sign it is written with', () => {
    expect(parse('-.inf')).toStrictEqual({
      kind: 'SPECIAL_VALUE',
      sign: 'MINUS',
      special: 'INFINITY',
    });
    expect(parse('+.infinity')).toStrictEqual({
      kind: 'SPECIAL_VALUE',
      sign: 'PLUS',
      special: 'INFINITY',
    });
  });

  it('is .nan, which has no sign', () => {
    expect(parse('.nan')).toStrictEqual({ kind: 'SPECIAL_VALUE', special: 'NAN' });
    expect(parse('+.nan')).toBeUndefined();
    expect(parse('-.nan')).toBeUndefined();
  });

  it.each(['.Inf', '.NAN', '.NaN', '.Infinity', '.INF', '.infinit', '.infi', 'inf', 'nan'])(
    'is in lower case and whole: %s',
    (text) => {
      expect(parse(text)).toBeUndefined();
    },
  );
});

describe('what is no number', () => {
  it.each(['GOLD', 'A-100', '2025-03-13', 'v1.2.3', '\u0660', '1\u0660', '\ud835\udfcf'])(
    '%j',
    (text) => {
      expect(parse(text)).toBeUndefined();
    },
  );

  // Each is read only through its own entry point.
  it.each(['0x1.8p3', '2/3', '3+4i', '4i'])('a hex float, a rational or a complex: %s', (text) => {
    expect(parse(text)).toBeUndefined();
  });

  it('a value that is not a string, which is refused and not thrown at', () => {
    expect(parse(42 as unknown as string)).toBeUndefined();
    expect(parse(undefined as unknown as string)).toBeUndefined();
    expect(ALL_ON.isHexFloat(null as unknown as string)).toBe(false);
    expect(ALL_ON.tryParseHexFloat(1 as unknown as string)).toBeUndefined();
    expect(ALL_ON.tryParseRational({} as unknown as string)).toBeUndefined();
    expect(ALL_ON.tryParseComplex([] as unknown as string)).toBeUndefined();
  });
});

describe('equal values written differently', () => {
  it.each(['255', '0xFF', '6.02e23', '602e21', '.5', '0.5', '1_000', '1000', '+42', '42'])(
    '%s is a number',
    (text) => {
      expect(parse(text)).toBeDefined();
    },
  );
});

describe('a hex float', () => {
  it('is the digits before and after its point, and its exponent', () => {
    expect(ALL_ON.tryParseHexFloat('0x1.8p3')).toStrictEqual({
      integerDigits: '1',
      fractionDigits: '8',
      exponent: { digits: '3' },
    });
  });

  it('may have no digit before its point, or no point', () => {
    expect(ALL_ON.tryParseHexFloat('0x.8p1')).toStrictEqual({
      fractionDigits: '8',
      exponent: { digits: '1' },
    });
    expect(ALL_ON.tryParseHexFloat('0xAbp1')).toStrictEqual({
      integerDigits: 'Ab',
      exponent: { digits: '1' },
    });
  });

  it('keeps its sign, the sign of its exponent and its separators', () => {
    expect(ALL_ON.tryParseHexFloat('-0x1p-1074')).toStrictEqual({
      sign: 'MINUS',
      integerDigits: '1',
      exponent: { sign: 'MINUS', digits: '1074' },
    });
    expect(ALL_ON.tryParseHexFloat('+0x1_0.0_1P+1_0')).toStrictEqual({
      sign: 'PLUS',
      integerDigits: '1_0',
      fractionDigits: '0_1',
      exponent: { sign: 'PLUS', digits: '1_0' },
    });
  });

  it.each(['0x1.8p3', '0x.8p1', '-0x1p-1074', '0x1P3'])('%s is one', (text) => {
    expect(ALL_ON.isHexFloat(text)).toBe(true);
  });

  // A based integer has no exponent; a decimal float has no prefix; the prefix is lower case; a
  // digit follows a point; the exponent is in decimal digits; and there is no suffix.
  it.each(['0xFF', '1.5', '0X1p3', '0x1.p0', '0x.p0', '0xp1', '0x1p', '0x1pA', '0x1p3f', '1p3'])(
    '%s is none',
    (text) => {
      expect(ALL_ON.isHexFloat(text)).toBe(false);
      expect(ALL_ON.tryParseHexFloat(text)).toBeUndefined();
    },
  );
});

describe('a binary32', () => {
  const bits = (value: number): string => {
    // Writing the bits rounds, so that the value is a binary32 already is asked first.
    expect(value).toBe(Math.fround(value));
    const view = new DataView(new ArrayBuffer(4));
    view.setFloat32(0, value);
    return view.getUint32(0).toString(16).padStart(8, '0');
  };

  it.each([
    ['1', '3f800000'],
    ['-0', '80000000'],
    ['0.1', '3dcccccd'],
    ['0x1.8p3', '41400000'],
    ['0x1F', '41f80000'],
    ['1_000.5', '447a2000'],
    ['1e39', '7f800000'],
    ['-1e-46', '80000000'],
    ['-.inf', 'ff800000'],
  ])('reads %s as the nearest, %s', (text, expected) => {
    expect(bits(ALL_ON.parseBinary32(text))).toBe(expected);
  });

  it('reads .nan as NaN', () => {
    expect(ALL_ON.parseBinary32('.nan')).toBeNaN();
  });

  // Through the nearest binary64, which is the point halfway between two binary32 values.
  it.each([
    ['0x1.000001000000001p0', '3f800000'],
    ['1.0000000596046447753906251', '3f800000'],
  ])('rounds %s twice, to %s', (text, expected) => {
    expect(bits(ALL_ON.parseBinary32(text))).toBe(expected);
  });

  it('is refused at the end of the longer prefix a number or a hex float begins with', () => {
    expect(ALL_ON.binary32Refusal('0x1p')).toStrictEqual({ reason: 'END', index: 4 });
    expect(ALL_ON.binary32Refusal('0x1p0f')).toStrictEqual({ reason: 'CHARACTER', index: 5 });
    expect(ALL_ON.binary32Refusal('1f')).toStrictEqual({ reason: 'CHARACTER', index: 1 });
    expect(ALL_ON.isBinary32(null as unknown as string)).toBe(false);
    expect(ALL_ON.tryParseBinary32(1 as unknown as string)).toBeUndefined();
    expect(() => ALL_ON.parseBinary32(1 as unknown as string)).toThrow(TypeError);
  });
});

describe('a rational', () => {
  it('is its numerator and its denominator', () => {
    expect(ALL_ON.tryParseRational('2/3')).toStrictEqual({ numerator: '2', denominator: '3' });
  });

  it("has a sign that is its numerator's", () => {
    expect(ALL_ON.tryParseRational('-2/3')).toStrictEqual({
      sign: 'MINUS',
      numerator: '2',
      denominator: '3',
    });
  });

  it('may have a numerator of 0', () => {
    expect(ALL_ON.tryParseRational('0/5')).toStrictEqual({ numerator: '0', denominator: '5' });
  });

  it('keeps its separators', () => {
    expect(ALL_ON.tryParseRational('1/1_000')).toStrictEqual({
      numerator: '1',
      denominator: '1_000',
    });
  });

  // The denominator is not 0, has no leading zero and no sign; the numerator has no leading zero.
  it.each(['1/0', '1/05', '1/-3', '1/+3', '01/2', '1/', '/2', '1/2/3', '1.5/2', '1 / 2', '2'])(
    'is not %s',
    (text) => {
      expect(ALL_ON.tryParseRational(text)).toBeUndefined();
    },
  );
});

describe('a complex number', () => {
  it('has two parts with a sign between them', () => {
    expect(ALL_ON.tryParseComplex('3+4i')).toStrictEqual({
      realMagnitude: '3',
      imaginarySign: 'PLUS',
      imaginaryMagnitude: '4',
    });
  });

  it('keeps the sign of each part, and each magnitude as written', () => {
    expect(ALL_ON.tryParseComplex('-3.5-2e1j')).toStrictEqual({
      realSign: 'MINUS',
      realMagnitude: '3.5',
      imaginarySign: 'MINUS',
      imaginaryMagnitude: '2e1',
    });
  });

  it('may have an imaginary part alone, whose sign is then the one written first', () => {
    expect(ALL_ON.tryParseComplex('4i')).toStrictEqual({ imaginaryMagnitude: '4' });
    expect(ALL_ON.tryParseComplex('-2.5j')).toStrictEqual({
      imaginarySign: 'MINUS',
      imaginaryMagnitude: '2.5',
    });
  });

  it('may have a magnitude that begins with 0', () => {
    expect(ALL_ON.tryParseComplex('0.5i')).toStrictEqual({ imaginaryMagnitude: '0.5' });
    expect(ALL_ON.tryParseComplex('0e3j')).toStrictEqual({ imaginaryMagnitude: '0e3' });
    expect(ALL_ON.tryParseComplex('0.5-0.25i')).toStrictEqual({
      realMagnitude: '0.5',
      imaginarySign: 'MINUS',
      imaginaryMagnitude: '0.25',
    });
  });

  // The sign an exponent takes is not the sign between the parts: the two-part form fails at
  // it, and the text is then read as an imaginary part alone.
  it('has an exponent that takes the sign after it', () => {
    expect(ALL_ON.tryParseComplex('1e+5i')).toStrictEqual({ imaginaryMagnitude: '1e+5' });
    expect(ALL_ON.tryParseComplex('1e+5+2i')).toStrictEqual({
      realMagnitude: '1e+5',
      imaginarySign: 'PLUS',
      imaginaryMagnitude: '2',
    });
  });

  it.each(['3 4i', '3,4i', '3+4', '3++4i', '3+4k', '3+4I', 'i', '+i', '3+i', '4ei', '3+4i '])(
    'is not %j',
    (text) => {
      expect(ALL_ON.tryParseComplex(text)).toBeUndefined();
    },
  );
});

describe('every form', () => {
  it('is frozen, with every part of it', () => {
    expect(Object.isFrozen(parse('42'))).toBe(true);
    expect(Object.isFrozen(parse('0x1F'))).toBe(true);
    expect(Object.isFrozen(parse('.inf'))).toBe(true);
    const float = parse('1.5e3');
    expect(Object.isFrozen(float)).toBe(true);
    expect(float?.kind === 'FLOAT' && Object.isFrozen(float.exponent)).toBe(true);
    const hexFloat = ALL_ON.tryParseHexFloat('0x1p3');
    expect(Object.isFrozen(hexFloat)).toBe(true);
    expect(Object.isFrozen(hexFloat?.exponent)).toBe(true);
    expect(Object.isFrozen(ALL_ON.tryParseRational('1/2'))).toBe(true);
    expect(Object.isFrozen(ALL_ON.tryParseComplex('3+4i'))).toBe(true);
  });
});
