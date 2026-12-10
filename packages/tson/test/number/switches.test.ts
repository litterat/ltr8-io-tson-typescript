import { describe, expect, it } from 'vitest';
import { JSON_NUMBER_GRAMMAR, numberGrammar } from '../../src/number/index.js';
import {
  ENTRY_POINTS,
  fuzz,
  grammarOf,
  seeded,
  show,
  SWITCHES,
  type EntryPoint,
  type Switch,
} from './grammars.js';

/**
 * Each switch admits its own construct and nothing else, in every entry point it reaches; and a
 * switch only ever adds texts, each read to the form every grammar admitting it reads it to.
 */
type Case = readonly [entryPoint: EntryPoint, text: string, ...needs: Switch[]];

const PLUS_SIGN = 'allowPlusSign';
const LEADING_POINT = 'allowLeadingPoint';
const SEPARATORS = 'allowSeparators';
const RADIX_PREFIXES = 'allowRadixPrefixes';
const SPECIAL_VALUES = 'allowSpecialValues';

const CASES: readonly Case[] = [
  // Read under every grammar: no switch reaches them.
  ['PARSE', '0'],
  ['PARSE', '-0'],
  ['PARSE', '1.5'],
  ['PARSE', '1e5'],
  ['PARSE', '1E+5'],
  ['PARSE', '-1.5e-3'],
  ['HEX_FLOAT', '0x1p3'],
  ['HEX_FLOAT', '-0x1.8p-3'],
  ['HEX_FLOAT', '0x1p+3'],
  ['HEX_FLOAT', '0x.8p1'],
  ['RATIONAL', '1/2'],
  ['RATIONAL', '-1/2'],
  ['RATIONAL', '0/5'],
  ['COMPLEX', '3+4i'],
  ['COMPLEX', '-3-4j'],
  ['COMPLEX', '4i'],
  ['COMPLEX', '1e+5i'],
  ['COMPLEX', '1.5-2e1j'],

  ['PARSE', '+1', PLUS_SIGN],
  ['PARSE', '+1.5', PLUS_SIGN],
  ['PARSE', '+1e5', PLUS_SIGN],
  ['PARSE', '+0', PLUS_SIGN],
  ['HEX_FLOAT', '+0x1p3', PLUS_SIGN],
  ['RATIONAL', '+1/2', PLUS_SIGN],
  ['COMPLEX', '+3+4i', PLUS_SIGN],
  ['COMPLEX', '+4i', PLUS_SIGN],

  ['PARSE', '.5', LEADING_POINT],
  ['PARSE', '-.5', LEADING_POINT],
  ['PARSE', '.5e3', LEADING_POINT],
  ['COMPLEX', '.5i', LEADING_POINT],
  ['COMPLEX', '3+.5i', LEADING_POINT],
  ['COMPLEX', '-.5-.5j', LEADING_POINT],

  ['PARSE', '1_000', SEPARATORS],
  ['PARSE', '1.0_5', SEPARATORS],
  ['PARSE', '1e1_0', SEPARATORS],
  ['HEX_FLOAT', '0x1_0p3', SEPARATORS],
  ['HEX_FLOAT', '0x1p1_0', SEPARATORS],
  ['RATIONAL', '1_0/3', SEPARATORS],
  ['RATIONAL', '1/1_000', SEPARATORS],
  ['COMPLEX', '1_0+2i', SEPARATORS],
  ['COMPLEX', '3+4_0i', SEPARATORS],

  ['PARSE', '0x1F', RADIX_PREFIXES],
  ['PARSE', '0o17', RADIX_PREFIXES],
  ['PARSE', '0b101', RADIX_PREFIXES],
  ['PARSE', '-0x1F', RADIX_PREFIXES],

  ['PARSE', '.nan', SPECIAL_VALUES],
  ['PARSE', '.inf', SPECIAL_VALUES],
  ['PARSE', '.infinity', SPECIAL_VALUES],
  ['PARSE', '-.inf', SPECIAL_VALUES],

  // Two constructs in one text need both switches.
  ['PARSE', '+.inf', PLUS_SIGN, SPECIAL_VALUES],
  ['PARSE', '+0x1F', PLUS_SIGN, RADIX_PREFIXES],
  ['PARSE', '0x1_F', RADIX_PREFIXES, SEPARATORS],
  ['PARSE', '.5_0', LEADING_POINT, SEPARATORS],
  ['PARSE', '+.5', PLUS_SIGN, LEADING_POINT],
  ['COMPLEX', '+.5i', PLUS_SIGN, LEADING_POINT],
];

/** Refused under every grammar, by every entry point. */
const NEVER = ['007', '5.', '1_', '1__0', '0X1F', '+.nan', '.NaN', '3e', '1/0', '1/05', '3 4i'];

const MASKS = Array.from({ length: 1 << SWITCHES.length }, (_, mask) => mask);

function has(mask: number, needs: readonly Switch[]): boolean {
  return needs.every((name) => (mask & (1 << SWITCHES.indexOf(name))) !== 0);
}

describe('the switches of a grammar', () => {
  it('each admit their own construct and nothing else, under all 32 grammars', () => {
    const wrong: string[] = [];
    for (const mask of MASKS) {
      const grammar = grammarOf(mask);
      for (const [entryPoint, text, ...needs] of CASES) {
        const read = ENTRY_POINTS[entryPoint](grammar, text) !== undefined;
        if (read !== has(mask, needs)) {
          wrong.push(`${entryPoint} "${text}" under ${String(mask)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('never admit what every grammar refuses', () => {
    const read: string[] = [];
    for (const mask of MASKS) {
      const grammar = grammarOf(mask);
      for (const text of NEVER) {
        for (const entryPoint of Object.keys(ENTRY_POINTS) as EntryPoint[]) {
          if (ENTRY_POINTS[entryPoint](grammar, text) !== undefined) {
            read.push(`${entryPoint} "${text}" under ${String(mask)}`);
          }
        }
        if (grammar.isHexFloat(text)) {
          read.push(`isHexFloat "${text}" under ${String(mask)}`);
        }
      }
    }
    expect(read).toEqual([]);
  });

  // Over fuzzed texts and every pair of grammars one switch apart: the one with the switch
  // reads everything the other reads, to the same form.
  it('only add texts, and never change a form', () => {
    const grammars = MASKS.map(grammarOf);
    const random = seeded(20261210);
    const wrong: string[] = [];
    for (let i = 0; i < 20_000; i++) {
      const text = fuzz(random);
      for (const entryPoint of Object.keys(ENTRY_POINTS) as EntryPoint[]) {
        const reads = grammars.map((grammar) => show(ENTRY_POINTS[entryPoint](grammar, text)));
        for (const from of MASKS) {
          if (reads[from] === 'undefined') {
            continue;
          }
          for (let b = 0; b < SWITCHES.length; b++) {
            const to = from | (1 << b);
            if (reads[from] !== reads[to]) {
              wrong.push(`${entryPoint} "${text}" under ${String(from)} and ${String(to)}`);
            }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('answer each is as its tryParse reads', () => {
    const random = seeded(7);
    const grammars = MASKS.map(grammarOf);
    const wrong: string[] = [];
    for (let i = 0; i < 5_000; i++) {
      const text = fuzz(random);
      for (const grammar of grammars) {
        if (
          grammar.isValid(text) !== (grammar.tryParse(text) !== undefined) ||
          grammar.isHexFloat(text) !== (grammar.tryParseHexFloat(text) !== undefined) ||
          grammar.isRational(text) !== (grammar.tryParseRational(text) !== undefined) ||
          grammar.isComplex(text) !== (grammar.tryParseComplex(text) !== undefined)
        ) {
          wrong.push(text);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('numberGrammar', () => {
  it('has every switch off where none is given', () => {
    const off = {
      allowPlusSign: false,
      allowLeadingPoint: false,
      allowSeparators: false,
      allowRadixPrefixes: false,
      allowSpecialValues: false,
    };
    expect(numberGrammar().options).toStrictEqual(off);
    expect(numberGrammar({}).options).toStrictEqual(off);
    expect(JSON_NUMBER_GRAMMAR.options).toStrictEqual(off);
  });

  it('states its switches as decided, the ones not given as off', () => {
    expect(numberGrammar({ allowSeparators: true, allowPlusSign: false }).options).toStrictEqual({
      allowPlusSign: false,
      allowLeadingPoint: false,
      allowSeparators: true,
      allowRadixPrefixes: false,
      allowSpecialValues: false,
    });
  });

  it('is frozen, and so are its options', () => {
    const grammar = numberGrammar({ allowPlusSign: true });
    expect(Object.isFrozen(grammar)).toBe(true);
    expect(Object.isFrozen(grammar.options)).toBe(true);
    expect(Object.isFrozen(JSON_NUMBER_GRAMMAR)).toBe(true);
  });

  it('does not keep the object it was given', () => {
    const options = { allowPlusSign: true };
    const grammar = numberGrammar(options);
    options.allowPlusSign = false;
    expect(grammar.options.allowPlusSign).toBe(true);
    expect(grammar.tryParse('+1')).toBeDefined();
  });

  it('has entry points that read apart from it', () => {
    const {
      parse,
      tryParse,
      isValid,
      isHexFloat,
      tryParseHexFloat,
      tryParseRational,
      tryParseComplex,
    } = numberGrammar({ allowPlusSign: true });
    expect(parse('+1')).toStrictEqual({ kind: 'INTEGER', sign: 'PLUS', digits: '1' });
    expect(tryParse('+1')).toStrictEqual({ kind: 'INTEGER', sign: 'PLUS', digits: '1' });
    expect(isValid('+1')).toBe(true);
    expect(isHexFloat('+0x1p0')).toBe(true);
    expect(tryParseHexFloat('+0x1p0')).toBeDefined();
    expect(tryParseRational('+1/2')).toBeDefined();
    expect(tryParseComplex('+1i')).toBeDefined();
  });

  it('refuses a switch that is not a boolean, and options that are no object', () => {
    expect(() => numberGrammar({ allowPlusSign: 1 as unknown as boolean })).toThrow(
      new TypeError('allowPlusSign must be a boolean'),
    );
    expect(() => numberGrammar({ allowSpecialValues: 'yes' as unknown as boolean })).toThrow(
      new TypeError('allowSpecialValues must be a boolean'),
    );
    expect(() => numberGrammar({ allowSeparators: null as unknown as boolean })).toThrow(TypeError);
    expect(() => numberGrammar(null as unknown as object)).toThrow(
      new TypeError('options must be an object'),
    );
    expect(() => numberGrammar('all' as unknown as object)).toThrow(TypeError);
  });
});
