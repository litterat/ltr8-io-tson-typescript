import { describe, expect, it } from 'vitest';
import {
  JSON_NUMBER_GRAMMAR,
  numberParser,
  NumberSyntaxError,
  type NumberSyntaxReason,
} from '../../src/number/index.js';
import { ALL_ON, fuzz, seeded } from './grammars.js';

/**
 * A refusal says what was wrong and where: the reason and the index are the library's promise,
 * the same in every port of it, and the message is for reading.
 */
function refusal(call: () => unknown): NumberSyntaxError {
  try {
    call();
  } catch (error) {
    if (error instanceof NumberSyntaxError) {
      return error;
    }
    throw error;
  }
  throw new Error('nothing was refused');
}

function refused(call: () => unknown): readonly [NumberSyntaxReason, number] {
  const error = refusal(call);
  return [error.reason, error.index];
}

const PARSER = numberParser({ grammar: ALL_ON });

describe('a refusal of a grammar', () => {
  it('names the first character out of place', () => {
    expect(refused(() => ALL_ON.parse('007'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parse('1__0'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parse('0xg1f'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parse('0X1F'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parse('+.nan'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parse('.NaN'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parse('1.5.5'))).toEqual(['CHARACTER', 3]);
    expect(refused(() => JSON_NUMBER_GRAMMAR.parse('.5'))).toEqual(['CHARACTER', 0]);
    expect(refused(() => JSON_NUMBER_GRAMMAR.parse(' 1'))).toEqual(['CHARACTER', 0]);
    expect(refused(() => JSON_NUMBER_GRAMMAR.parse('1 '))).toEqual(['CHARACTER', 1]);
  });

  it('names the end of a text that stops short', () => {
    expect(refused(() => ALL_ON.parse(''))).toEqual(['END', 0]);
    expect(refused(() => ALL_ON.parse('-'))).toEqual(['END', 1]);
    expect(refused(() => ALL_ON.parse('5.'))).toEqual(['END', 2]);
    expect(refused(() => ALL_ON.parse('1_'))).toEqual(['END', 2]);
    expect(refused(() => ALL_ON.parse('3e'))).toEqual(['END', 2]);
    expect(refused(() => ALL_ON.parse('.in'))).toEqual(['END', 3]);
  });

  it('is on the same terms for a rational, a complex number and a hex float', () => {
    expect(refused(() => ALL_ON.parseRational('1/0'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parseRational('1/-3'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parseRational('1/'))).toEqual(['END', 2]);
    expect(refused(() => ALL_ON.parseRational('1.5/2'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parseComplex('3 4i'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parseComplex('3+4'))).toEqual(['END', 3]);
    expect(refused(() => ALL_ON.parseComplex('3+4ii'))).toEqual(['CHARACTER', 4]);
    expect(refused(() => ALL_ON.parseHexFloat('0x1.p0'))).toEqual(['CHARACTER', 4]);
    expect(refused(() => ALL_ON.parseHexFloat('0x1'))).toEqual(['END', 3]);
    expect(refused(() => ALL_ON.parseHexFloat('0X1p0'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parseHexFloat('1p0'))).toEqual(['CHARACTER', 0]);
  });

  it('names a character of another script by its place in UTF-16 units', () => {
    expect(refused(() => ALL_ON.parse('12\u0663'))).toEqual(['CHARACTER', 2]);
    expect(refused(() => ALL_ON.parse('1\ud835\udfcf'))).toEqual(['CHARACTER', 1]);
    expect(refused(() => ALL_ON.parse('\ud800'))).toEqual(['CHARACTER', 0]);
  });

  it('answers the form where there is nothing to refuse', () => {
    expect(ALL_ON.parse('12')).toStrictEqual({ kind: 'INTEGER', digits: '12' });
    expect(ALL_ON.parseRational('1/2')).toStrictEqual({ numerator: '1', denominator: '2' });
    expect(ALL_ON.parseComplex('4i')).toStrictEqual({ imaginaryMagnitude: '4' });
    expect(ALL_ON.parseHexFloat('0x1p3')).toStrictEqual({
      integerDigits: '1',
      exponent: { digits: '3' },
    });
  });
});

describe('NumberSyntaxError', () => {
  it('is a SyntaxError with its own name, its reason and its index', () => {
    const error = refusal(() => ALL_ON.parse('1ex'));
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error).toBeInstanceOf(NumberSyntaxError);
    expect(error.name).toBe('NumberSyntaxError');
    expect(error.reason).toBe('CHARACTER');
    expect(error.index).toBe(2);
  });

  it('says each reason in a message that quotes the text', () => {
    expect(refusal(() => ALL_ON.parse('1ex')).message).toBe(
      '"1ex" has a character out of place at index 2',
    );
    expect(refusal(() => ALL_ON.parse('1e')).message).toBe(
      '"1e" ends at index 2 before its form is complete',
    );
    expect(refusal(() => PARSER.parseSafeInteger('1.5')).message).toBe(
      '"1.5" is written as a decimal, at index 1, where an integer is read',
    );
    expect(refusal(() => PARSER.parseSafeInteger('.inf')).message).toBe(
      '".inf" is a special value, which the target does not hold',
    );
    expect(refusal(() => PARSER.parseNumber('1e400')).message).toBe(
      '"1e400" is outside the range the target holds',
    );
  });

  it('quotes the text escaped and cut', () => {
    expect(refusal(() => ALL_ON.parse('1\n')).message).toBe(
      '"1\\u000A" has a character out of place at index 1',
    );
    expect(refusal(() => ALL_ON.parse('1"\\')).message).toBe(
      '"1\\u0022\\u005C" has a character out of place at index 1',
    );
    expect(refusal(() => ALL_ON.parse('1\ud835\udfcf')).message).toBe(
      '"1\u{1d7cf}" has a character out of place at index 1',
    );
    expect(refusal(() => ALL_ON.parse('\udc00')).message).toBe(
      '"\\uDC00" has a character out of place at index 0',
    );
    const run = `${'1'.repeat(50)}x`;
    expect(refusal(() => ALL_ON.parse(run)).message).toBe(
      `"${'1'.repeat(40)}..." has a character out of place at index 50`,
    );
    expect(refusal(() => ALL_ON.parse('1'.repeat(40) + 'x')).message).toBe(
      `"${'1'.repeat(40)}..." has a character out of place at index 40`,
    );
    expect(refusal(() => ALL_ON.parse('1'.repeat(39) + 'x')).message).toBe(
      `"${'1'.repeat(39)}x" has a character out of place at index 39`,
    );
  });

  // No text can break, forge or reorder a line of a log the message is written to.
  it('has a message holding no control, format or separator character whatever the text', () => {
    const hostile = [
      '1\r\nINFO forged',
      '1\u0000',
      '1\u001b[31m',
      '1\u007f',
      '1\u0085',
      '1\u2028',
      '1\u2029',
      '1\u202e',
      '1\ufeff',
      '\ud800',
      '1\t',
    ];
    const random = seeded(3);
    for (let i = 0; i < 2_000; i++) {
      hostile.push(fuzz(random) + String.fromCharCode(Math.floor(random() * 0x10000)));
    }
    for (const text of hostile) {
      for (const parse of [ALL_ON.parse, ALL_ON.parseRational, PARSER.parseDecimal]) {
        let message = '';
        try {
          parse(text);
        } catch (error) {
          message = error instanceof Error ? error.message : '';
        }
        expect(message).not.toMatch(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u);
      }
    }
  });
});

describe('an argument that is not a string', () => {
  const values: readonly unknown[] = [
    undefined,
    null,
    1,
    1.5,
    1n,
    true,
    {},
    ['1'],
    new String('1'),
    Symbol('1'),
    () => '1',
  ];
  const text = (value: unknown): string => value as string;
  const intParser = numberParser({ grammar: ALL_ON, allowIntegralDecimals: true });

  it('is a TypeError to every parse', () => {
    const parses: readonly ((text: string) => unknown)[] = [
      ALL_ON.parse,
      ALL_ON.parseHexFloat,
      ALL_ON.parseRational,
      ALL_ON.parseComplex,
      JSON_NUMBER_GRAMMAR.parse,
      PARSER.parseSafeInteger,
      PARSER.parseNumber,
      PARSER.parseBigInt,
      PARSER.parseDecimal,
      intParser.parseBigInt,
    ];
    for (const parse of parses) {
      for (const value of values) {
        expect(() => parse(text(value))).toThrow(new TypeError('text must be a string'));
      }
    }
  });

  it('is undefined to every tryParse, which throws nothing', () => {
    const tries: readonly ((text: string) => unknown)[] = [
      ALL_ON.tryParse,
      ALL_ON.tryParseHexFloat,
      ALL_ON.tryParseRational,
      ALL_ON.tryParseComplex,
      JSON_NUMBER_GRAMMAR.tryParse,
      PARSER.tryParseSafeInteger,
      PARSER.tryParseNumber,
      PARSER.tryParseBigInt,
      PARSER.tryParseDecimal,
      intParser.tryParseSafeInteger,
    ];
    for (const tryParse of tries) {
      for (const value of values) {
        expect(tryParse(text(value))).toBeUndefined();
      }
    }
  });

  it('is false to every is, which throws nothing', () => {
    const tests: readonly ((text: string) => boolean)[] = [
      ALL_ON.isValid,
      ALL_ON.isHexFloat,
      ALL_ON.isRational,
      ALL_ON.isComplex,
      JSON_NUMBER_GRAMMAR.isValid,
    ];
    for (const is of tests) {
      for (const value of values) {
        expect(is(text(value))).toBe(false);
      }
    }
  });
});
