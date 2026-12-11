import { describe, expect, it } from 'vitest';
import {
  decimalToNumber,
  JSON_NUMBER_GRAMMAR,
  numberFormToBigInt,
  numberFormToDecimal,
  numberGrammar,
  numberParser,
  NumberSyntaxError,
  type Decimal,
  type FloatForm,
  type NumberGrammar,
  type NumberParser,
  type NumberSyntaxReason,
} from '../../src/number/index.js';
import { ALL_ON as ALL_ON_GRAMMAR, fuzz, grammarOf, seeded } from './grammars.js';

/**
 * A read straight to a value answers what the form of the text is worth, and refuses, with a
 * reason and an index, what its target does not hold.
 */
type Target = 'SAFE_INTEGER' | 'INT64' | 'NUMBER' | 'BIGINT' | 'DECIMAL';

const TARGETS: readonly Target[] = ['SAFE_INTEGER', 'INT64', 'NUMBER', 'BIGINT', 'DECIMAL'];

const ALL_ON = numberParser({ grammar: ALL_ON_GRAMMAR });
const INTEGRAL = numberParser({ grammar: ALL_ON_GRAMMAR, allowIntegralDecimals: true });
const JSON_PARSER = numberParser({ grammar: JSON_NUMBER_GRAMMAR });

const MAX = Number.MAX_SAFE_INTEGER;
const MIN = Number.MIN_SAFE_INTEGER;

/** A value as text that tells a `number` from a `bigint`, `-0` from `0`, and a decimal's digits. */
function told(value: number | bigint | Decimal | undefined): string {
  if (value === undefined) {
    return 'undefined';
  }
  if (typeof value === 'number') {
    return `number ${Object.is(value, -0) ? '-0' : String(value)}`;
  }
  if (typeof value === 'bigint') {
    return `bigint ${String(value)}`;
  }
  return `decimal ${String(value.unscaled)}e${String(value.exponent)}`;
}

function refusedAs(reason: NumberSyntaxReason, index: number): string {
  return `${reason} at ${String(index)}`;
}

const PARSES = {
  SAFE_INTEGER: (parser: NumberParser) => parser.parseSafeInteger,
  INT64: (parser: NumberParser) => parser.parseInt64,
  NUMBER: (parser: NumberParser) => parser.parseNumber,
  BIGINT: (parser: NumberParser) => parser.parseBigInt,
  DECIMAL: (parser: NumberParser) => parser.parseDecimal,
} as const;

const TRIES = {
  SAFE_INTEGER: (parser: NumberParser) => parser.tryParseSafeInteger,
  INT64: (parser: NumberParser) => parser.tryParseInt64,
  NUMBER: (parser: NumberParser) => parser.tryParseNumber,
  BIGINT: (parser: NumberParser) => parser.tryParseBigInt,
  DECIMAL: (parser: NumberParser) => parser.tryParseDecimal,
} as const;

/** The answer of the read that throws: the value, or the reason and index it refuses with. */
function read(parser: NumberParser, target: Target, text: string): string {
  try {
    return told(PARSES[target](parser)(text));
  } catch (error) {
    if (!(error instanceof NumberSyntaxError)) {
      throw error;
    }
    return refusedAs(error.reason, error.index);
  }
}

// -- The oracle -------------------------------------------------------------------------------

/** The largest exponent the oracle multiplies out. */
const LARGEST_EXPONENT = 10_000;

/** A `number` keeps the sign written on a zero, which the exact value has lost. */
function nearest(value: number, negative: boolean): string {
  if (!Number.isFinite(value)) {
    return refusedAs('RANGE', 0);
  }
  return told(value === 0 ? (negative ? -0 : 0) : value);
}

function integer(value: bigint, target: Target, negative: boolean): string {
  switch (target) {
    case 'SAFE_INTEGER':
      return value >= BigInt(MIN) && value <= BigInt(MAX)
        ? told(Number(value))
        : refusedAs('RANGE', 0);
    case 'INT64':
      return value >= -(2n ** 63n) && value < 2n ** 63n ? told(value) : refusedAs('RANGE', 0);
    case 'BIGINT':
      return told(value);
    case 'DECIMAL':
      return told({ unscaled: value, exponent: 0 });
    case 'NUMBER':
      return nearest(Number(value), negative);
  }
}

function decimal(
  parser: NumberParser,
  form: FloatForm,
  target: Target,
  text: string,
  negative: boolean,
): string | undefined {
  const marker = text.search(/[.eE]/u);
  const value = numberFormToDecimal(form);
  if (target === 'DECIMAL') {
    return told(value);
  }
  if (target === 'NUMBER') {
    return nearest(decimalToNumber(value), negative);
  }
  if (!parser.options.allowIntegralDecimals) {
    return refusedAs('DECIMAL', marker);
  }
  if (value.unscaled === 0n) {
    return integer(0n, target, negative);
  }
  if (value.exponent >= 0) {
    if (value.exponent > LARGEST_EXPONENT) {
      return target === 'BIGINT' ? undefined : refusedAs('RANGE', 0);
    }
    return integer(value.unscaled * 10n ** BigInt(value.exponent), target, negative);
  }
  const divisor = 10n ** BigInt(-value.exponent);
  return value.unscaled % divisor === 0n
    ? integer(value.unscaled / divisor, target, negative)
    : refusedAs('DECIMAL', marker);
}

/**
 * What the read of `text` to `target` must answer, from its form; `undefined` where the oracle
 * declines to compute it, an integer of more than {@link LARGEST_EXPONENT} digits.
 */
function expected(parser: NumberParser, target: Target, text: string): string | undefined {
  const grammar = parser.options.grammar;
  const form = grammar.tryParse(text);
  if (form === undefined) {
    try {
      grammar.parse(text);
    } catch (error) {
      if (error instanceof NumberSyntaxError) {
        return refusedAs(error.reason, error.index);
      }
    }
    throw new Error(`the grammar neither reads nor refuses "${text}"`);
  }
  const negative = text.startsWith('-');
  switch (form.kind) {
    case 'SPECIAL_VALUE':
      if (target !== 'NUMBER') {
        return refusedAs('SPECIAL_VALUE', 0);
      }
      return told(
        form.special === 'NAN' ? Number.NaN : negative ? -Number.POSITIVE_INFINITY : Infinity,
      );
    case 'INTEGER':
    case 'BASED_INTEGER':
      return integer(numberFormToBigInt(form), target, negative);
    case 'FLOAT':
      return decimal(parser, form, target, text, negative);
  }
}

/** The reads of `text` that do not answer as the oracle has them. */
function disagreements(parser: NumberParser, text: string, wrong: string[]): void {
  for (const target of TARGETS) {
    const oracle = expected(parser, target, text);
    if (oracle === undefined) {
      continue;
    }
    const answer = read(parser, target, text);
    if (answer !== oracle) {
      wrong.push(`${target} "${text}" is ${answer}, and the oracle has ${oracle}`);
    }
    // The read that does not throw answers the same value, and `undefined` for every refusal.
    const tried = told(TRIES[target](parser)(text));
    if (tried !== (/^(number|bigint|decimal) /u.test(oracle) ? oracle : 'undefined')) {
      wrong.push(`${target} "${text}" tried is ${tried}, and the oracle has ${oracle}`);
    }
  }
}

// -- Fuzzed, over every grammar ---------------------------------------------------------------

function below(random: () => number, bound: number): number {
  return Math.floor(random() * bound);
}

function digitsOf(random: () => number, alphabet: string, count: number): string {
  let text = '';
  for (let i = 0; i < count; i++) {
    if (i > 0 && below(random, 12) === 0) {
      text += '_';
    }
    text += alphabet.charAt(below(random, alphabet.length));
  }
  return text;
}

/** A number of every kind of value, the edges of the safe integers among them. */
function numeral(random: () => number): string {
  let text = ['-', '+', ''][below(random, 3)] ?? '';
  if (below(random, 6) === 0) {
    const which = below(random, 3);
    text += ['0x', '0o', '0b'][which] ?? '';
    const alphabet = ['0123456789abcdefABCDEF', '01234567', '01'][which] ?? '';
    return text + digitsOf(random, alphabet, 1 + below(random, which === 2 ? 70 : 24));
  }
  const integerDigits = below(random, 4) === 0 ? 0 : 1 + below(random, random() < 0.5 ? 21 : 400);
  if (integerDigits > 0) {
    text += String(1 + below(random, 9)) + digitsOf(random, '0123456789', integerDigits - 1);
  }
  if (integerDigits === 0 || below(random, 3) === 0) {
    text += `.${digitsOf(random, '0123456789', 1 + below(random, 25))}`;
  }
  if (below(random, 3) === 0) {
    text += (random() < 0.5 ? 'e' : 'E') + (random() < 0.5 ? '-' : '');
    text += String(1 + below(random, below(random, 8) === 0 ? 400 : 30));
  }
  return text;
}

/** Texts near a number, and texts that are numbers. */
function fuzzed(count: number): string[] {
  const random = seeded(20261210);
  const texts: string[] = [];
  for (let i = 0; i < count; i++) {
    texts.push(fuzz(random), numeral(random));
  }
  return texts;
}

describe('a read straight to a value', () => {
  it('agrees with the value of the form under every grammar', () => {
    const texts = fuzzed(150);
    const wrong: string[] = [];
    for (let mask = 0; mask < 32; mask++) {
      const grammar: NumberGrammar = grammarOf(mask);
      const strict = numberParser({ grammar });
      const integral = numberParser({ grammar, allowIntegralDecimals: true });
      for (const text of texts) {
        disagreements(strict, text, wrong);
        disagreements(integral, text, wrong);
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  // With every switch on, so that most of a long run of texts are numbers.
  it('agrees with the value of the form over many numbers', () => {
    const wrong: string[] = [];
    for (const text of fuzzed(3_000)) {
      disagreements(ALL_ON, text, wrong);
      disagreements(INTEGRAL, text, wrong);
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('reads an integer as the host writes it', () => {
    const random = seeded(20261210);
    for (let i = 0; i < 4_000; i++) {
      const magnitude = Math.floor(random() * 2 ** 53) % 2 ** (1 + below(random, 53));
      const value = random() < 0.5 ? -magnitude : magnitude;
      const text = String(value);
      expect(JSON_PARSER.parseSafeInteger(text)).toBe(value + 0);
      expect(JSON_PARSER.parseBigInt(text)).toBe(BigInt(value));
      expect(JSON_PARSER.parseDecimal(text)).toStrictEqual({
        unscaled: BigInt(value),
        exponent: 0,
      });
    }
  });

  it('reads a number as the host writes it', () => {
    const random = seeded(20261210);
    const view = new DataView(new ArrayBuffer(8));
    for (let i = 0; i < 8_000; i++) {
      view.setUint32(0, Math.floor(random() * 0x100000000));
      view.setUint32(4, Math.floor(random() * 0x100000000));
      const value = i % 2 === 0 ? view.getFloat64(0) : (random() - 0.5) * 1e7;
      if (!Number.isFinite(value) || value === 0) {
        continue;
      }
      const text = String(value);
      expect(JSON_PARSER.parseNumber(text)).toBe(value);
      expect(decimalToNumber(JSON_PARSER.parseDecimal(text))).toBe(value);
    }
  });
});

// -- The boundaries, by hand ------------------------------------------------------------------

function expectRefused(
  parser: NumberParser,
  target: Target,
  text: string,
  reason: NumberSyntaxReason,
  index: number,
): void {
  expect(read(parser, target, text), `${target} ${text}`).toBe(refusedAs(reason, index));
  expect(TRIES[target](parser)(text), `${target} ${text}`).toBeUndefined();
}

describe('parseSafeInteger', () => {
  it('refuses what no safe integer is', () => {
    expect(ALL_ON.parseSafeInteger('9007199254740991')).toBe(MAX);
    expect(ALL_ON.parseSafeInteger('-9007199254740991')).toBe(MIN);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '9007199254740992', 'RANGE', 0);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '-9007199254740992', 'RANGE', 0);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '9007199254740993', 'RANGE', 0);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '100000000000000000000000000000', 'RANGE', 0);
    expect(ALL_ON.parseSafeInteger('+9_007_199_254_740_991')).toBe(MAX);
    expect(ALL_ON.parseSafeInteger('-0')).toBe(0);
    expect(ALL_ON.tryParseSafeInteger('42')).toBe(42);
  });

  it('reads a radix and separators to their value', () => {
    expect(ALL_ON.parseSafeInteger('0xFF')).toBe(255);
    expect(ALL_ON.parseSafeInteger('0xf_f')).toBe(255);
    expect(ALL_ON.parseSafeInteger('0o17')).toBe(15);
    expect(ALL_ON.parseSafeInteger('-0b101')).toBe(-5);
    expect(ALL_ON.parseSafeInteger('1_000_000')).toBe(1_000_000);
    expect(ALL_ON.parseSafeInteger('0x1f_ffff_ffff_ffff')).toBe(MAX);
    expect(ALL_ON.parseSafeInteger('-0x1fffffffffffff')).toBe(MIN);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '0x20000000000000', 'RANGE', 0);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '0xFFFFFFFFFFFFFFFFe', 'RANGE', 0);
    expect(ALL_ON.parseSafeInteger(`0b${'1'.repeat(53)}`)).toBe(MAX);
    expectRefused(ALL_ON, 'SAFE_INTEGER', `0b1${'0'.repeat(53)}`, 'RANGE', 0);
    expect(ALL_ON.parseSafeInteger(`0o3${'7'.repeat(17)}`)).toBe(MAX);
    expectRefused(ALL_ON, 'SAFE_INTEGER', `0o4${'0'.repeat(17)}`, 'RANGE', 0);
  });
});

describe('parseInt64', () => {
  it('reads an integer of 64 bits as a bigint, and refuses what none is', () => {
    expect(ALL_ON.parseInt64('9223372036854775807')).toBe(2n ** 63n - 1n);
    expect(ALL_ON.parseInt64('-9223372036854775808')).toBe(-(2n ** 63n));
    expect(ALL_ON.parseInt64('9007199254740993')).toBe(9007199254740993n);
    expectRefused(ALL_ON, 'INT64', '9223372036854775808', 'RANGE', 0);
    expectRefused(ALL_ON, 'INT64', '-9223372036854775809', 'RANGE', 0);
    expectRefused(ALL_ON, 'INT64', `1${'0'.repeat(1_000_000)}`, 'RANGE', 0);
    expect(ALL_ON.parseInt64('0x7fff_ffff_ffff_ffff')).toBe(2n ** 63n - 1n);
    expect(ALL_ON.parseInt64('-0x8000000000000000')).toBe(-(2n ** 63n));
    expectRefused(ALL_ON, 'INT64', '0x8000000000000000', 'RANGE', 0);
    expect(ALL_ON.parseInt64('-0')).toBe(0n);
    expect(ALL_ON.tryParseInt64('42')).toBe(42n);
    expectRefused(ALL_ON, 'INT64', '.nan', 'SPECIAL_VALUE', 0);
    expectRefused(ALL_ON, 'INT64', '1.0', 'DECIMAL', 1);
  });

  it('reads a decimal that is an integer of 64 bits where allowed', () => {
    expect(INTEGRAL.parseInt64('9.223372036854775807e18')).toBe(2n ** 63n - 1n);
    expectRefused(INTEGRAL, 'INT64', '9.223372036854775808e18', 'RANGE', 0);
    expectRefused(INTEGRAL, 'INT64', '1e19', 'RANGE', 0);
    expectRefused(INTEGRAL, 'INT64', '1e99999999999', 'RANGE', 0);
    expectRefused(INTEGRAL, 'INT64', '1.5', 'DECIMAL', 1);
    // A fraction is refused as one whatever the length before it: the value is no integer.
    expectRefused(INTEGRAL, 'INT64', '99999999999999999999.5', 'DECIMAL', 20);
    expectRefused(INTEGRAL, 'SAFE_INTEGER', '99999999999999999999.5', 'DECIMAL', 20);
    expectRefused(INTEGRAL, 'INT64', '99999999999999999999.0', 'RANGE', 0);
    expect(INTEGRAL.parseInt64('-0.0e-99999999999')).toBe(0n);
  });
});

describe('a radix and separators', () => {
  it('read to their value in every target', () => {
    expect(ALL_ON.parseBigInt('0xFFFF_FFFF_FFFF_FFFF_FF')).toBe(0xffffffffffffffffffn);
    expect(ALL_ON.parseBigInt('-0o17')).toBe(-15n);
    expect(ALL_ON.parseDecimal('0xFF')).toStrictEqual({ unscaled: 255n, exponent: 0 });
    expect(ALL_ON.parseNumber('0xFFFFFFFFFFFFFFFF')).toBe(1.8446744073709552e19);
    expect(ALL_ON.parseNumber('0xFF')).toBe(255);
    expect(ALL_ON.parseNumber('-0x0')).toBe(-0);
    expect(ALL_ON.parseNumber('1_000.5')).toBe(1000.5);
    expect(ALL_ON.parseNumber('0x20000000000001')).toBe(9007199254740992);
    expect(ALL_ON.parseNumber('0x20000000000003')).toBe(9007199254740996);
  });
});

describe('parseNumber', () => {
  it('refuses only what rounds to an infinity', () => {
    expect(ALL_ON.parseNumber('1e308')).toBe(1e308);
    expectRefused(ALL_ON, 'NUMBER', '1e309', 'RANGE', 0);
    expectRefused(ALL_ON, 'NUMBER', '-1e309', 'RANGE', 0);
    expect(ALL_ON.parseNumber('1.7976931348623157e308')).toBe(Number.MAX_VALUE);
    expect(ALL_ON.parseNumber('1.7976931348623158e308')).toBe(Number.MAX_VALUE);
    expectRefused(ALL_ON, 'NUMBER', '1.7976931348623159e308', 'RANGE', 0);
    expectRefused(ALL_ON, 'NUMBER', `1${'0'.repeat(400)}`, 'RANGE', 0);
    expect(ALL_ON.parseNumber('4.9e-324')).toBe(Number.MIN_VALUE);
    expect(ALL_ON.parseNumber('2e-324')).toBe(0);
    expect(ALL_ON.parseNumber('-2e-324')).toBe(-0);
    expect(ALL_ON.parseNumber('1e-99999999999')).toBe(0);
    expect(ALL_ON.parseNumber('2.2250738585072014e-308')).toBe(2.2250738585072014e-308);
    expect(ALL_ON.parseNumber('-0')).toBe(-0);
    expect(ALL_ON.parseNumber('-0.0')).toBe(-0);
    expect(ALL_ON.parseNumber('0')).toBe(0);
    expect(ALL_ON.parseNumber(`0.${'0'.repeat(399)}1`)).toBe(0);
    expect(ALL_ON.parseNumber(`0.${'0'.repeat(299)}1`)).toBe(1e-300);
    expect(ALL_ON.parseNumber('9007199254740993')).toBe(9007199254740992);
    expect(ALL_ON.parseNumber('.nan')).toBeNaN();
    expect(ALL_ON.parseNumber('+.inf')).toBe(Number.POSITIVE_INFINITY);
    expect(ALL_ON.parseNumber('-.infinity')).toBe(Number.NEGATIVE_INFINITY);
    expect(ALL_ON.tryParseNumber('.inf')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('a special value', () => {
  it('is refused by a target that has none', () => {
    for (const target of ['SAFE_INTEGER', 'BIGINT', 'DECIMAL'] as const) {
      expectRefused(ALL_ON, target, '.nan', 'SPECIAL_VALUE', 0);
      expectRefused(ALL_ON, target, '-.inf', 'SPECIAL_VALUE', 0);
    }
    expectRefused(JSON_PARSER, 'NUMBER', '.nan', 'CHARACTER', 0);
  });
});

describe('a decimal read as an integer', () => {
  it('is refused unless allowed, and then unless its value is an integer', () => {
    for (const target of ['SAFE_INTEGER', 'BIGINT'] as const) {
      expectRefused(ALL_ON, target, '1.0', 'DECIMAL', 1);
      expectRefused(ALL_ON, target, '1e3', 'DECIMAL', 1);
      expectRefused(ALL_ON, target, '-.5', 'DECIMAL', 1);
      expectRefused(ALL_ON, target, '99999999999999999999.5', 'DECIMAL', 20);
      expectRefused(INTEGRAL, target, '1.5', 'DECIMAL', 1);
      expectRefused(INTEGRAL, target, '1e-1', 'DECIMAL', 1);
      expectRefused(INTEGRAL, target, '1e-99999999999', 'DECIMAL', 1);
      expectRefused(INTEGRAL, target, '1.000_000_1e6', 'DECIMAL', 1);
      expectRefused(INTEGRAL, target, '+12.50', 'DECIMAL', 3);
    }
  });

  it('reads as the integer it is where allowed', () => {
    expect(INTEGRAL.parseSafeInteger('1.0')).toBe(1);
    expect(INTEGRAL.parseSafeInteger('1e3')).toBe(1000);
    expect(INTEGRAL.parseSafeInteger('100e-2')).toBe(1);
    expect(INTEGRAL.parseSafeInteger('-0.0e-99999999999')).toBe(0);
    expect(INTEGRAL.parseSafeInteger('0e99999999999')).toBe(0);
    expect(INTEGRAL.parseSafeInteger('1.000_000_1e7')).toBe(10000001);
    expect(INTEGRAL.parseSafeInteger('.5e1')).toBe(5);
    expect(INTEGRAL.parseSafeInteger('-9.007199254740991e15')).toBe(MIN);
    expect(INTEGRAL.parseSafeInteger('0.0009007199254740991e19')).toBe(MAX);
    expectRefused(INTEGRAL, 'SAFE_INTEGER', '9.007199254740992e15', 'RANGE', 0);
    expectRefused(INTEGRAL, 'SAFE_INTEGER', '1e16', 'RANGE', 0);
    expectRefused(INTEGRAL, 'SAFE_INTEGER', '1e99999999999', 'RANGE', 0);
    expect(INTEGRAL.parseBigInt('1e40')).toBe(10n ** 40n);
    expect(INTEGRAL.parseBigInt('-0.0001e44')).toBe(-(10n ** 40n));
    expect(INTEGRAL.parseBigInt('12.3400e2')).toBe(1234n);
    expectRefused(INTEGRAL, 'BIGINT', '1e99999999999', 'RANGE', 0);
    expectRefused(INTEGRAL, 'BIGINT', '1e2147483649', 'RANGE', 0);
  });
});

describe('parseDecimal', () => {
  it('keeps the digits as written, and refuses an exponent whose scale is past 32 bits', () => {
    expect(ALL_ON.parseDecimal('1.50')).toStrictEqual({ unscaled: 150n, exponent: -2 });
    expect(ALL_ON.parseDecimal('1e3')).toStrictEqual({ unscaled: 1n, exponent: 3 });
    expect(ALL_ON.parseDecimal('.5')).toStrictEqual({ unscaled: 5n, exponent: -1 });
    expect(ALL_ON.parseDecimal('-0.0')).toStrictEqual({ unscaled: 0n, exponent: -1 });
    expect(ALL_ON.parseDecimal('-12')).toStrictEqual({ unscaled: -12n, exponent: 0 });
    // A scale, the fraction digits less the exponent, of -2^31 to 2^31 - 1.
    expect(ALL_ON.parseDecimal('1e2147483648')).toStrictEqual({
      unscaled: 1n,
      exponent: 2147483648,
    });
    expect(ALL_ON.parseDecimal('-1e-2147483647')).toStrictEqual({
      unscaled: -1n,
      exponent: -2147483647,
    });
    expect(ALL_ON.parseDecimal('1.5e-2147483646')).toStrictEqual({
      unscaled: 15n,
      exponent: -2147483647,
    });
    expectRefused(ALL_ON, 'DECIMAL', '1e2147483649', 'RANGE', 0);
    expectRefused(ALL_ON, 'DECIMAL', '0e2147483649', 'RANGE', 0);
    expectRefused(ALL_ON, 'DECIMAL', '1e-2147483648', 'RANGE', 0);
    expectRefused(ALL_ON, 'DECIMAL', '1.5e-2147483647', 'RANGE', 0);
    expectRefused(ALL_ON, 'DECIMAL', '1e9007199254740992', 'RANGE', 0);
    expectRefused(ALL_ON, 'DECIMAL', '-0.0e-99999999999999999999999999', 'RANGE', 0);
    expect(ALL_ON.parseDecimal('123_456_789_012_345_678_901_234_567_890')).toStrictEqual({
      unscaled: 123456789012345678901234567890n,
      exponent: 0,
    });
    expect(Object.isFrozen(ALL_ON.parseDecimal('1.5'))).toBe(true);
    expect(Object.isFrozen(ALL_ON.parseDecimal('15'))).toBe(true);
  });
});

describe('a text that is no number', () => {
  it('is refused where the grammar refuses it', () => {
    expectRefused(JSON_PARSER, 'SAFE_INTEGER', '', 'END', 0);
    expectRefused(JSON_PARSER, 'SAFE_INTEGER', '-', 'END', 1);
    expectRefused(JSON_PARSER, 'NUMBER', '1e+', 'END', 3);
    expectRefused(JSON_PARSER, 'SAFE_INTEGER', '+1', 'CHARACTER', 0);
    expectRefused(JSON_PARSER, 'SAFE_INTEGER', '01', 'CHARACTER', 1);
    expectRefused(JSON_PARSER, 'SAFE_INTEGER', '1_000', 'CHARACTER', 1);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '1__0', 'CHARACTER', 2);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '1ex', 'CHARACTER', 2);
    expectRefused(ALL_ON, 'SAFE_INTEGER', '0x', 'END', 2);
    expectRefused(ALL_ON, 'NUMBER', '.infinit', 'END', 8);
    expectRefused(ALL_ON, 'NUMBER', '+.nan', 'CHARACTER', 2);
    expectRefused(ALL_ON, 'BIGINT', '1/2', 'CHARACTER', 1);
    expectRefused(ALL_ON, 'DECIMAL', '3+4i', 'CHARACTER', 1);
    expectRefused(ALL_ON, 'NUMBER', '0x1p3', 'CHARACTER', 3);
  });
});

describe('numberParser', () => {
  it('states the grammar it reads by and its option as decided', () => {
    expect(ALL_ON.options).toStrictEqual({
      grammar: ALL_ON_GRAMMAR,
      allowIntegralDecimals: false,
    });
    expect(ALL_ON.options.grammar).toBe(ALL_ON_GRAMMAR);
    expect(INTEGRAL.options.allowIntegralDecimals).toBe(true);
    expect(
      numberParser({ grammar: JSON_NUMBER_GRAMMAR, allowIntegralDecimals: false }).options
        .allowIntegralDecimals,
    ).toBe(false);
  });

  it('is frozen, and so are its options', () => {
    expect(Object.isFrozen(ALL_ON)).toBe(true);
    expect(Object.isFrozen(ALL_ON.options)).toBe(true);
  });

  it('does not keep the object it was given', () => {
    const options = { grammar: JSON_NUMBER_GRAMMAR, allowIntegralDecimals: true };
    const parser = numberParser(options);
    options.allowIntegralDecimals = false;
    options.grammar = ALL_ON_GRAMMAR;
    expect(parser.parseSafeInteger('1.0')).toBe(1);
    expect(parser.tryParseSafeInteger('+1')).toBeUndefined();
  });

  it('has reads that read apart from it', () => {
    const { parseSafeInteger, tryParseNumber, parseBigInt, tryParseDecimal } = INTEGRAL;
    expect(parseSafeInteger('1e3')).toBe(1000);
    expect(tryParseNumber('1.5')).toBe(1.5);
    expect(parseBigInt('0xFF')).toBe(255n);
    expect(tryParseDecimal('1.5')).toStrictEqual({ unscaled: 15n, exponent: -1 });
  });

  it('reads by the grammar it was given', () => {
    const separated = numberParser({ grammar: numberGrammar({ allowSeparators: true }) });
    expect(separated.parseSafeInteger('1_000')).toBe(1000);
    expectRefused(separated, 'SAFE_INTEGER', '0xFF', 'CHARACTER', 1);
    expectRefused(separated, 'SAFE_INTEGER', '+1', 'CHARACTER', 0);
  });

  it('refuses options that are no object, a grammar it did not make and an option of no boolean', () => {
    const grammar = JSON_NUMBER_GRAMMAR;
    expect(() => numberParser(undefined as unknown as { grammar: NumberGrammar })).toThrow(
      new TypeError('options must be an object'),
    );
    expect(() => numberParser({} as unknown as { grammar: NumberGrammar })).toThrow(
      new TypeError('grammar must be a grammar that numberGrammar made'),
    );
    expect(() => numberParser({ grammar: { ...grammar } })).toThrow(TypeError);
    expect(() => numberParser({ grammar: 'JSON_PARSER' as unknown as NumberGrammar })).toThrow(
      TypeError,
    );
    expect(() => numberParser({ grammar, allowIntegralDecimals: 1 as unknown as boolean })).toThrow(
      new TypeError('allowIntegralDecimals must be a boolean'),
    );
  });
});
