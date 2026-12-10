import { describe, expect, it } from 'vitest';
import { JSON_NUMBER_GRAMMAR, NumberSyntaxError } from '../../src/number/index.js';
import { everyString, fuzz, seeded } from './grammars.js';

/**
 * `JSON_NUMBER_GRAMMAR` against RFC 8259 section 6's `number`, held here as a regular
 * expression:
 *
 *     number = [ minus ] int [ frac ] [ exp ]
 *     int    = zero / ( digit1-9 *DIGIT )
 *     frac   = decimal-point 1*DIGIT
 *     exp    = e [ minus / plus ] 1*DIGIT        ; e = %x65 / %x45
 */
const RFC_8259 = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

const parse = JSON_NUMBER_GRAMMAR.tryParse;

/**
 * Whether some number of the RFC begins with `prefix`. A text that one begins with and that is
 * none lacks a digit and nothing else, after its minus, its point or its exponent.
 */
function viable(prefix: string): boolean {
  return RFC_8259.test(prefix) || RFC_8259.test(`${prefix}0`);
}

/** What `parse` answers: `'a number'`, or the reason and the index it refuses with. */
function parsed(text: string): string {
  try {
    JSON_NUMBER_GRAMMAR.parse(text);
    return 'a number';
  } catch (error) {
    if (!(error instanceof NumberSyntaxError)) {
      throw error;
    }
    return `${error.reason} at ${String(error.index)}`;
  }
}

/**
 * The texts the grammar and the RFC do not agree on: over whether it is a number, and over
 * where it stops being one, which is the end of its longest prefix some number begins with.
 */
function disagreements(texts: Iterable<string>): string[] {
  const wrong: string[] = [];
  for (const text of texts) {
    const matches = RFC_8259.test(text);
    if (matches !== (parse(text) !== undefined) || matches !== JSON_NUMBER_GRAMMAR.isValid(text)) {
      wrong.push(text);
      continue;
    }
    let index = 0;
    while (index < text.length && viable(text.slice(0, index + 1))) {
      index += 1;
    }
    const expected = matches
      ? 'a number'
      : `${index === text.length ? 'END' : 'CHARACTER'} at ${String(index)}`;
    if (parsed(text) !== expected) {
      wrong.push(`"${text}" is ${parsed(text)}, and the RFC has ${expected}`);
    }
  }
  return wrong;
}

describe('the grammar of JSON', () => {
  it.each(['-0', '0', '1.5e+10', '1E5', '123', '-1.0', '0.0e0', '1e-5', '-0.5E-07', '10'])(
    'reads %s',
    (text) => {
      expect(parse(text)).toBeDefined();
    },
  );

  it.each([
    '+1',
    '.5',
    '5.',
    '01',
    '-01',
    '00',
    '1_000',
    '0x1F',
    '0o7',
    '0b1',
    '.nan',
    '.inf',
    '-.inf',
    '-',
    '1e',
    '1e+',
    '',
    '-.5',
    '1.e5',
    '--1',
    '1ee5',
    'Infinity',
    'NaN',
    ' 1',
    '1 ',
    '1.5.5',
    '1\n',
    '\u0661',
  ])('refuses %j', (text) => {
    expect(parse(text)).toBeUndefined();
  });

  it('reads a number to its parts as written', () => {
    expect(parse('-0')).toStrictEqual({ kind: 'INTEGER', sign: 'MINUS', digits: '0' });
    expect(parse('1.5e+10')).toStrictEqual({
      kind: 'FLOAT',
      integerPart: '1',
      fractionDigits: '5',
      exponent: { sign: 'PLUS', digits: '10' },
    });
  });

  it('agrees with the RFC on every string of up to four of the characters of a number', () => {
    const alphabet = ['0', '1', '9', '-', '+', '.', 'e', 'E', '_', 'x'];
    expect(disagreements(everyString(alphabet, 4))).toEqual([]);
  });

  it('agrees with the RFC on fuzzed fragments', () => {
    const random = seeded(20261210);
    const texts: string[] = [];
    for (let i = 0; i < 50_000; i++) {
      texts.push(fuzz(random));
    }
    expect(disagreements(texts)).toEqual([]);
  });

  // The entry points of the other three forms are the grammar's too, with every switch off.
  it('reads a hex float, a rational and a complex number with no switch on', () => {
    expect(JSON_NUMBER_GRAMMAR.isHexFloat('-0x1.8p-3')).toBe(true);
    expect(JSON_NUMBER_GRAMMAR.isHexFloat('+0x1p3')).toBe(false);
    expect(JSON_NUMBER_GRAMMAR.tryParseRational('-1/2')).toStrictEqual({
      sign: 'MINUS',
      numerator: '1',
      denominator: '2',
    });
    expect(JSON_NUMBER_GRAMMAR.tryParseRational('1_0/2')).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryParseComplex('1.5-2e1j')).toStrictEqual({
      realMagnitude: '1.5',
      imaginarySign: 'MINUS',
      imaginaryMagnitude: '2e1',
    });
    expect(JSON_NUMBER_GRAMMAR.tryParseComplex('.5i')).toBeUndefined();
  });
});
