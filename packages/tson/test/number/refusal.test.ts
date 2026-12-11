import { describe, expect, it } from 'vitest';
import {
  JSON_NUMBER_GRAMMAR,
  NumberConstraintError,
  type NumberConstraintOptions,
  type NumberGrammar,
  type NumberParser,
  numberParser,
  type NumberRefusal,
  NumberSyntaxError,
  type NumberSyntaxRefusal,
} from '../../src/number/index.js';
import { ALL_ON, fuzz, grammarOf, seeded, show } from './grammars.js';

/**
 * A refusal answered as data is the refusal thrown: the same reason and index, or the same
 * constraint, and nothing of a text that is read.
 */

/** What a raising read threw, as the data a refusal function answers, or `undefined` if it read. */
function thrownBy(read: () => unknown): NumberRefusal | undefined {
  try {
    read();
  } catch (e) {
    if (e instanceof NumberSyntaxError) {
      return { reason: e.reason, index: e.index };
    }
    if (e instanceof NumberConstraintError) {
      return { constraint: e.constraint };
    }
    throw e;
  }
  return undefined;
}

/** An exponent of four digits or more, which a read to a `bigint` may write out in full. */
const LONG_EXPONENT = /[eE][+-]?[0-9_]{4,}/;

/** Texts near a number, with those every reason is refused for among them. */
function texts(seed: number, count: number): string[] {
  const random = seeded(seed);
  const out = [
    '',
    '-',
    '0',
    '-0',
    '7',
    '12',
    '1.0',
    '1.5',
    '1e3',
    '100e-2',
    '1e-1',
    '0.25',
    '.5',
    '+3',
    '1_000',
    '0x1F',
    '.nan',
    '-.inf',
    '9007199254740992',
    '9223372036854775808',
    '-9223372036854775809',
    '1e400',
    '-1e400',
    '1e-400',
    '0.10000000000000001',
    '1x',
    '1.',
    '1e+',
    '٠',
    '1😀',
  ];
  while (out.length < count) {
    const text = fuzz(random);
    if (!LONG_EXPONENT.test(text)) out.push(text);
  }
  return out;
}

const DECIMALS = numberParser({ grammar: JSON_NUMBER_GRAMMAR });

const BOUNDS: readonly NumberConstraintOptions[] = [
  {},
  { min: DECIMALS.parseDecimal('0') },
  { exclusiveMax: DECIMALS.parseDecimal('10') },
  { multipleOf: DECIMALS.parseDecimal('0.5') },
  {
    exclusiveMin: DECIMALS.parseDecimal('-1'),
    max: DECIMALS.parseDecimal('100'),
    multipleOf: DECIMALS.parseDecimal('3'),
  },
];

const PARSERS: readonly NumberParser[] = [JSON_NUMBER_GRAMMAR, ALL_ON].flatMap((grammar) =>
  [false, true].flatMap((allowIntegralDecimals) =>
    BOUNDS.map((bounds) => numberParser({ grammar, allowIntegralDecimals, ...bounds })),
  ),
);

/** One question of a text: its raising read, its quiet read, and the refusal answered as data. */
interface Asked {
  readonly raising: (text: string) => unknown;
  readonly accepts: (text: string) => boolean;
  readonly refusal: (text: string) => NumberRefusal | undefined;
}

function typedReads(parser: NumberParser): Readonly<Record<string, Asked>> {
  return {
    safeIntegerRefusal: {
      raising: parser.parseSafeInteger,
      accepts: (text) => parser.tryParseSafeInteger(text) !== undefined,
      refusal: parser.safeIntegerRefusal,
    },
    int64Refusal: {
      raising: parser.parseInt64,
      accepts: (text) => parser.tryParseInt64(text) !== undefined,
      refusal: parser.int64Refusal,
    },
    numberRefusal: {
      raising: parser.parseNumber,
      accepts: (text) => parser.tryParseNumber(text) !== undefined,
      refusal: parser.numberRefusal,
    },
    bigIntRefusal: {
      raising: parser.parseBigInt,
      accepts: (text) => parser.tryParseBigInt(text) !== undefined,
      refusal: parser.bigIntRefusal,
    },
    decimalRefusal: {
      raising: parser.parseDecimal,
      accepts: (text) => parser.tryParseDecimal(text) !== undefined,
      refusal: parser.decimalRefusal,
    },
  };
}

function formReads(grammar: NumberGrammar): Readonly<Record<string, Asked>> {
  return {
    refusal: { raising: grammar.parse, accepts: grammar.isValid, refusal: grammar.refusal },
    hexFloatRefusal: {
      raising: grammar.parseHexFloat,
      accepts: grammar.isHexFloat,
      refusal: grammar.hexFloatRefusal,
    },
    binary32Refusal: {
      raising: grammar.parseBinary32,
      accepts: grammar.isBinary32,
      refusal: grammar.binary32Refusal,
    },
    rationalRefusal: {
      raising: grammar.parseRational,
      accepts: grammar.isRational,
      refusal: grammar.rationalRefusal,
    },
    complexRefusal: {
      raising: grammar.parseComplex,
      accepts: grammar.isComplex,
      refusal: grammar.complexRefusal,
    },
    scanRefusal: {
      raising: (text) => grammar.scan(text),
      accepts: (text) => grammar.tryScan(text) !== undefined,
      refusal: (text) => grammar.scanRefusal(text),
    },
  };
}

/**
 * Each way the refusal answered of `text` is not the refusal thrown: another reason, index or
 * constraint, an answer where the text is read or none where it is not, or data not frozen.
 */
function differences(named: string, asked: Asked, text: string): string[] {
  const answered = asked.refusal(text);
  const thrown = thrownBy(() => asked.raising(text));
  const out: string[] = [];
  if (show(answered) !== show(thrown)) {
    out.push(`${named} ${JSON.stringify(text)}: answered ${show(answered)}, threw ${show(thrown)}`);
  }
  if ((answered === undefined) !== asked.accepts(text)) {
    out.push(`${named} ${JSON.stringify(text)}: answered ${show(answered)} of a text accepted`);
  }
  if (answered !== undefined && !Object.isFrozen(answered)) {
    out.push(`${named} ${JSON.stringify(text)}: the answer is not frozen`);
  }
  return out;
}

describe("a grammar's refusals", () => {
  it('answer what each parse and scan throws, and nothing where it reads', () => {
    const wrong: string[] = [];
    const drawn = texts(1, 800);
    for (let mask = 0; mask < 32; mask++) {
      for (const [name, asked] of Object.entries(formReads(grammarOf(mask)))) {
        for (const text of drawn) {
          wrong.push(...differences(`grammar ${String(mask)} ${name}`, asked, text));
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('answer the end of a text that stops short, and the first character out of place', () => {
    expect(ALL_ON.refusal('1e+')).toEqual({ reason: 'END', index: 3 });
    expect(ALL_ON.refusal('1__0')).toEqual({ reason: 'CHARACTER', index: 2 });
    expect(ALL_ON.rationalRefusal('1/0')).toEqual({ reason: 'CHARACTER', index: 2 });
    expect(ALL_ON.complexRefusal('1+2')).toEqual({ reason: 'END', index: 3 });
    expect(ALL_ON.hexFloatRefusal('0x1.8')).toEqual({ reason: 'END', index: 5 });
    expect(ALL_ON.refusal('12')).toBeUndefined();
  });

  it('count an index in the units of the string', () => {
    // The character refused is the first that is out of place, so every one before it is ASCII.
    expect(JSON_NUMBER_GRAMMAR.refusal('1😀')).toEqual({ reason: 'CHARACTER', index: 1 });
    expect(JSON_NUMBER_GRAMMAR.scanRefusal('😀-', 2)).toEqual({
      reason: 'END',
      index: 3,
    });
  });

  it('answer a scan from a place by the index of the whole text, as scan throws it', () => {
    const wrong: string[] = [];
    const random = seeded(2);
    const before = ['', 'x', '9.', '[1,', '😀'];
    for (let mask = 0; mask < 32; mask += 5) {
      const grammar = grammarOf(mask);
      for (const text of texts(3, 800)) {
        const lead = before[Math.floor(random() * before.length)] ?? '';
        const buffer = lead + text;
        const from = lead.length;
        const asked: Asked = {
          raising: () => grammar.scan(buffer, from),
          accepts: () => grammar.tryScan(buffer, from) !== undefined,
          refusal: () => grammar.scanRefusal(buffer, from),
        };
        wrong.push(
          ...differences(`grammar ${String(mask)} scan from ${String(from)}`, asked, text),
        );
      }
    }
    expect(wrong).toEqual([]);
    expect(ALL_ON.scanRefusal('[1.x', 1)).toEqual({ reason: 'CHARACTER', index: 3 });
    expect(ALL_ON.scanRefusal('[12,', 1)).toBeUndefined();
  });

  it('throw for what is no text, and for a place that is none, as the raising reads do', () => {
    const none = 42 as unknown as string;
    expect(() => ALL_ON.refusal(none)).toThrow(TypeError);
    expect(() => ALL_ON.hexFloatRefusal(none)).toThrow(TypeError);
    expect(() => ALL_ON.rationalRefusal(none)).toThrow(TypeError);
    expect(() => ALL_ON.complexRefusal(none)).toThrow(TypeError);
    expect(() => ALL_ON.scanRefusal(none)).toThrow(TypeError);
    expect(() => ALL_ON.scanRefusal('1', 0.5)).toThrow(TypeError);
    expect(() => ALL_ON.scanRefusal('1', 2)).toThrow(RangeError);
    expect(() => ALL_ON.scanRefusal('1', -1)).toThrow(RangeError);
    expect(() => ALL_ON.scanRefusal('1', 2)).not.toThrow(NumberSyntaxError);
  });

  it('are asked apart from their grammar', () => {
    const { refusal, scanRefusal, rationalRefusal } = ALL_ON;
    expect(refusal('1.')).toEqual({ reason: 'END', index: 2 });
    expect(scanRefusal('1.')).toEqual({ reason: 'END', index: 2 });
    expect(rationalRefusal('1/2')).toBeUndefined();
  });
});

describe("a parser's refusals", () => {
  it('answer what each parse throws, and nothing where it reads', () => {
    const wrong: string[] = [];
    const drawn = texts(4, 1200);
    for (const parser of PARSERS) {
      const { grammar, allowIntegralDecimals, ...bounds } = parser.options;
      const named = [
        grammar === ALL_ON ? 'ALL_ON' : 'JSON',
        allowIntegralDecimals ? 'integral decimals' : 'no integral decimal',
        ...Object.keys(bounds),
      ].join(' ');
      for (const [name, asked] of Object.entries(typedReads(parser))) {
        for (const text of drawn) {
          wrong.push(...differences(`${named} ${name}`, asked, text));
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('tell a text not of the grammar, a value the target does not hold, and an option', () => {
    const parser = numberParser({ grammar: ALL_ON, max: DECIMALS.parseDecimal('10') });
    const syntax: NumberSyntaxRefusal = { reason: 'CHARACTER', index: 1 };
    expect(parser.int64Refusal('1x')).toEqual(syntax);
    expect(parser.int64Refusal('1e')).toEqual({ reason: 'END', index: 2 });
    expect(parser.int64Refusal('1.5')).toEqual({ reason: 'DECIMAL', index: 1 });
    expect(parser.int64Refusal('15e-1')).toEqual({ reason: 'DECIMAL', index: 2 });
    expect(parser.int64Refusal('.nan')).toEqual({ reason: 'SPECIAL_VALUE', index: 0 });
    expect(parser.int64Refusal('9223372036854775808')).toEqual({ reason: 'RANGE', index: 0 });
    expect(parser.safeIntegerRefusal('9007199254740992')).toEqual({ reason: 'RANGE', index: 0 });
    expect(parser.numberRefusal('1e400')).toEqual({ reason: 'RANGE', index: 0 });
    expect(parser.decimalRefusal('1e2147483649')).toEqual({ reason: 'RANGE', index: 0 });
    expect(parser.bigIntRefusal('.inf')).toEqual({ reason: 'SPECIAL_VALUE', index: 0 });
    expect(parser.int64Refusal('11')).toEqual({ constraint: 'MAX' });
    expect(parser.numberRefusal('.inf')).toEqual({ constraint: 'MAX' });
    expect(parser.decimalRefusal('10.5')).toEqual({ constraint: 'MAX' });
    expect(parser.int64Refusal('10')).toBeUndefined();
  });

  it('answer a constraint with no reason and no index', () => {
    const refused = numberParser({
      grammar: JSON_NUMBER_GRAMMAR,
      multipleOf: DECIMALS.parseDecimal('2'),
    }).bigIntRefusal('3');
    expect(refused).toEqual({ constraint: 'MULTIPLE_OF' });
    expect(refused === undefined ? [] : Object.keys(refused)).toEqual(['constraint']);
    expect(Object.isFrozen(refused)).toBe(true);
  });

  it('answer every reason with its index, frozen', () => {
    const parser = numberParser({ grammar: ALL_ON });
    for (const text of ['', '1x', '1.5', '.nan', '99999999999999999999']) {
      const refused = parser.int64Refusal(text);
      expect(refused !== undefined && 'reason' in refused && 'index' in refused, text).toBe(true);
      expect(Object.isFrozen(refused), text).toBe(true);
    }
  });

  it('refuse a hostile exponent by a bound, as the read does, with no integer built', () => {
    const parser = numberParser({
      grammar: JSON_NUMBER_GRAMMAR,
      allowIntegralDecimals: true,
      max: DECIMALS.parseDecimal('1000'),
    });
    expect(parser.bigIntRefusal('1e100000000')).toEqual({ constraint: 'MAX' });
    expect(parser.decimalRefusal('1e100000000')).toEqual({ constraint: 'MAX' });
    expect(parser.numberRefusal('1e100000000')).toEqual({ reason: 'RANGE', index: 0 });
  });

  it('throw a TypeError for what is no text, as each parse does', () => {
    const parser = numberParser({ grammar: ALL_ON });
    const nones: readonly unknown[] = [undefined, null, 42, 1n, {}, ['1']];
    for (const none of nones) {
      const text = none as string;
      expect(() => parser.safeIntegerRefusal(text)).toThrow(TypeError);
      expect(() => parser.int64Refusal(text)).toThrow(TypeError);
      expect(() => parser.numberRefusal(text)).toThrow(TypeError);
      expect(() => parser.bigIntRefusal(text)).toThrow(TypeError);
      expect(() => parser.decimalRefusal(text)).toThrow(TypeError);
    }
  });

  it('are asked apart from their parser', () => {
    const { int64Refusal, decimalRefusal } = numberParser({ grammar: ALL_ON });
    expect(int64Refusal('1.5')).toEqual({ reason: 'DECIMAL', index: 1 });
    expect(decimalRefusal('1.5')).toBeUndefined();
  });
});
