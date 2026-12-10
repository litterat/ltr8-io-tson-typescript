import { describe, expect, it } from 'vitest';
import { NumberSyntaxError } from '../../src/number/index.js';
import type {
  ComplexForm,
  ExponentPart,
  HexFloatForm,
  NumberForm,
  NumberSign,
  RationalForm,
} from '../../src/number/index.js';
import { ALL_ON, everyString, seeded, show } from './grammars.js';

/**
 * The hand-written scanner against the grammar stated a second way, as regular expressions, held
 * here as an oracle and nowhere in the library.
 *
 * A scanner's mistakes live in the cases nobody thought of: a backtracking corner, a tie between
 * a longer and a shorter alternative, a separator at an edge. So both are run over the same
 * texts: every string up to length three over an alphabet of the characters the grammar gives a
 * meaning to, then longer random ones, then real numbers and their near misses. They are
 * compared over the whole form and not only over whether there is one, so a difference in a
 * part read fails too; and a refusal's index is the end of the longest prefix the patterns can
 * still match.
 *
 * Where a change to the grammar makes these disagree on purpose, the oracle is changed first.
 */
const DIGITS = '[0-9](?:_?[0-9])*';
const DECIMAL_NATURAL = '0|[1-9](?:_?[0-9])*';
const HEX_DIGITS = '[0-9A-Fa-f](?:_?[0-9A-Fa-f])*';
const OCTAL_DIGITS = '[0-7](?:_?[0-7])*';
const BINARY_DIGITS = '[01](?:_?[01])*';
const EXPONENT = `[eE](?<expsign>[+-])?(?<expdigits>${DIGITS})`;

function whole(pattern: string): RegExp {
  return new RegExp(`^(?:${pattern})$`);
}

const INTEGER = whole(`(?<sign>[+-])?(?<digits>${DECIMAL_NATURAL})`);
const HEX = whole(`(?<sign>[+-])?0x(?<digits>${HEX_DIGITS})`);
const OCTAL = whole(`(?<sign>[+-])?0o(?<digits>${OCTAL_DIGITS})`);
const BINARY = whole(`(?<sign>[+-])?0b(?<digits>${BINARY_DIGITS})`);
const FLOAT_POINT_WITH_INTEGER = whole(
  `(?<sign>[+-])?(?<intpart>${DECIMAL_NATURAL})\\.(?<frac>${DIGITS})(?:${EXPONENT})?`,
);
const FLOAT_POINT_NO_INTEGER = whole(`(?<sign>[+-])?\\.(?<frac>${DIGITS})(?:${EXPONENT})?`);
const FLOAT_EXPONENT_NO_POINT = whole(
  `(?<sign>[+-])?(?<intpart>${DECIMAL_NATURAL})(?:${EXPONENT})`,
);
const INFINITY = whole('(?<sign>[+-])?\\.(?:inf|infinity)');
const NAN = whole('\\.nan');
const HEX_EXPONENT = `[pP](?<expsign>[+-])?(?<expdigits>${DIGITS})`;
const HEX_FLOAT_WITH_INTEGER = whole(
  `(?<sign>[+-])?0x(?<intpart>${HEX_DIGITS})(?:\\.(?<frac>${HEX_DIGITS}))?${HEX_EXPONENT}`,
);
const HEX_FLOAT_NO_INTEGER = whole(`(?<sign>[+-])?0x\\.(?<frac>${HEX_DIGITS})${HEX_EXPONENT}`);
const RATIONAL = whole(`(?<sign>[+-])?(?<num>${DECIMAL_NATURAL})/(?<den>[1-9](?:_?[0-9])*)`);
// `decimal-natural` is an alternation, so it is wrapped before more is written after it: bare,
// its `0` would end the first alternative of the magnitude and nothing could follow a zero.
const MAGNITUDE =
  `(?:(?:${DECIMAL_NATURAL})(?:\\.${DIGITS})?(?:[eE][+-]?${DIGITS})?` +
  `|\\.${DIGITS}(?:[eE][+-]?${DIGITS})?)`;
const COMPLEX_TWO_PART = whole(
  `(?<sign1>[+-])?(?<mag1>${MAGNITUDE})(?<sign2>[+-])(?<mag2>${MAGNITUDE})(?<unit>[ij])`,
);
const COMPLEX_IMAGINARY_ONLY = whole(`(?<sign1>[+-])?(?<mag1>${MAGNITUDE})(?<unit>[ij])`);

type Groups = Record<string, string | undefined>;

function groups(pattern: RegExp, text: string): Groups | undefined {
  return pattern.exec(text)?.groups;
}

function sign(written: string | undefined): { sign?: NumberSign } {
  return written === undefined ? {} : { sign: written === '+' ? 'PLUS' : 'MINUS' };
}

function exponent(found: Groups): { exponent?: ExponentPart } {
  const digits = found.expdigits;
  return digits === undefined ? {} : { exponent: { ...sign(found.expsign), digits } };
}

function oracleParse(text: string): NumberForm | undefined {
  if (NAN.test(text)) {
    return { kind: 'SPECIAL_VALUE', special: 'NAN' };
  }
  const infinity = groups(INFINITY, text);
  if (infinity !== undefined) {
    return { kind: 'SPECIAL_VALUE', ...sign(infinity.sign), special: 'INFINITY' };
  }
  for (const [pattern, radix] of [
    [HEX, 'HEX'],
    [OCTAL, 'OCTAL'],
    [BINARY, 'BINARY'],
  ] as const) {
    const based = groups(pattern, text);
    if (based !== undefined) {
      return { kind: 'BASED_INTEGER', ...sign(based.sign), radix, digits: based.digits ?? '' };
    }
  }
  const withInteger = groups(FLOAT_POINT_WITH_INTEGER, text);
  if (withInteger !== undefined) {
    return {
      kind: 'FLOAT',
      ...sign(withInteger.sign),
      integerPart: withInteger.intpart ?? '',
      fractionDigits: withInteger.frac ?? '',
      ...exponent(withInteger),
    };
  }
  const noInteger = groups(FLOAT_POINT_NO_INTEGER, text);
  if (noInteger !== undefined) {
    return {
      kind: 'FLOAT',
      ...sign(noInteger.sign),
      fractionDigits: noInteger.frac ?? '',
      ...exponent(noInteger),
    };
  }
  const noPoint = groups(FLOAT_EXPONENT_NO_POINT, text);
  if (noPoint !== undefined) {
    return {
      kind: 'FLOAT',
      ...sign(noPoint.sign),
      integerPart: noPoint.intpart ?? '',
      ...exponent(noPoint),
    };
  }
  const integer = groups(INTEGER, text);
  if (integer !== undefined) {
    return { kind: 'INTEGER', ...sign(integer.sign), digits: integer.digits ?? '' };
  }
  return undefined;
}

function oracleHexFloat(text: string): HexFloatForm | undefined {
  const found = groups(HEX_FLOAT_WITH_INTEGER, text) ?? groups(HEX_FLOAT_NO_INTEGER, text);
  if (found === undefined) {
    return undefined;
  }
  return {
    ...sign(found.sign),
    ...(found.intpart === undefined ? {} : { integerDigits: found.intpart }),
    ...(found.frac === undefined ? {} : { fractionDigits: found.frac }),
    exponent: { ...sign(found.expsign), digits: found.expdigits ?? '' },
  };
}

function oracleRational(text: string): RationalForm | undefined {
  const found = groups(RATIONAL, text);
  return found === undefined
    ? undefined
    : { ...sign(found.sign), numerator: found.num ?? '', denominator: found.den ?? '' };
}

function oracleComplex(text: string): ComplexForm | undefined {
  const two = groups(COMPLEX_TWO_PART, text);
  if (two !== undefined) {
    const real = sign(two.sign1).sign;
    const imaginary = sign(two.sign2).sign;
    return {
      ...(real === undefined ? {} : { realSign: real }),
      realMagnitude: two.mag1 ?? '',
      ...(imaginary === undefined ? {} : { imaginarySign: imaginary }),
      imaginaryMagnitude: two.mag2 ?? '',
    };
  }
  const only = groups(COMPLEX_IMAGINARY_ONLY, text);
  if (only !== undefined) {
    const imaginary = sign(only.sign1).sign;
    return {
      ...(imaginary === undefined ? {} : { imaginarySign: imaginary }),
      imaginaryMagnitude: only.mag1 ?? '',
    };
  }
  return undefined;
}

/** Every character the grammar gives a meaning to, and one it gives none. */
const ALPHABET = [
  '0',
  '1',
  '7',
  '9',
  '_',
  '.',
  'x',
  'o',
  'b',
  'e',
  'E',
  '+',
  '-',
  'i',
  'n',
  'f',
  'a',
  '/',
  'p',
  'q',
];

/** One pattern for whether a text is of a form: the alternatives of its patterns, unnamed. */
function anyOf(patterns: readonly RegExp[]): RegExp {
  const alternatives = patterns.map((pattern) =>
    pattern.source.slice(1, -1).replace(/\?<[a-z0-9]+>/gu, '?:'),
  );
  return new RegExp(`^(?:${alternatives.join('|')})$`, 'u');
}

/**
 * A form as the oracle has it: whether a text is one, and the endings that complete every text
 * some text of the form begins with. A regular expression of this host does not say whether the
 * end of a text cut a match short, so each ending is tried: no ending makes a text of the form
 * out of one that none begins with, and the list is long enough where the tests below hold.
 */
interface Production {
  readonly pattern: RegExp;
  readonly endings: readonly string[];
}

const NUMBER_PRODUCTION: Production = {
  pattern: anyOf([
    NAN,
    INFINITY,
    HEX,
    OCTAL,
    BINARY,
    FLOAT_POINT_WITH_INTEGER,
    FLOAT_POINT_NO_INTEGER,
    FLOAT_EXPONENT_NO_POINT,
    INTEGER,
  ]),
  endings: ['', '0', 'an', 'n', 'nf', 'f', 'nity', 'ity', 'ty', 'y'],
};
const HEX_FLOAT_PRODUCTION: Production = {
  pattern: anyOf([HEX_FLOAT_WITH_INTEGER, HEX_FLOAT_NO_INTEGER]),
  endings: ['', '0', 'p0', '0p0', 'x0p0', '0x0p0'],
};
const RATIONAL_PRODUCTION: Production = {
  pattern: anyOf([RATIONAL]),
  endings: ['', '0', '1', '/1', '0/1'],
};
const COMPLEX_PRODUCTION: Production = {
  pattern: anyOf([COMPLEX_TWO_PART, COMPLEX_IMAGINARY_ONLY]),
  endings: ['', 'i', '0i'],
};

/** Whether some text of the production begins with `prefix`. */
function viable(production: Production, prefix: string): boolean {
  return production.endings.some((ending) => production.pattern.test(prefix + ending));
}

/**
 * The index a refusal of `text` names: the end of its longest prefix some text of the production
 * begins with. Every prefix of such a prefix is one, so it is found by halving.
 */
function expectedIndex(production: Production, text: string): number {
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = (low + high + 1) >>> 1;
    if (viable(production, text.slice(0, middle))) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
}

/** What a `parse...` answers: the form, or the reason and the index it refuses with. */
function parsed(parse: (text: string) => unknown, text: string): string {
  try {
    return show(parse(text));
  } catch (error) {
    if (!(error instanceof NumberSyntaxError)) {
      throw error;
    }
    return `${error.reason} at ${String(error.index)}`;
  }
}

/** What the oracle has a `parse...` answer. */
function expected(form: unknown, production: Production, text: string): string {
  if (form !== undefined) {
    return show(form);
  }
  const index = expectedIndex(production, text);
  return `${index === text.length ? 'END' : 'CHARACTER'} at ${String(index)}`;
}

function disagreements(texts: Iterable<string>): string[] {
  const wrong: string[] = [];
  for (const text of texts) {
    const forms = [
      ['', oracleParse(text), NUMBER_PRODUCTION, ALL_ON.parse, ALL_ON.tryParse, ALL_ON.isValid],
      [
        'HexFloat',
        oracleHexFloat(text),
        HEX_FLOAT_PRODUCTION,
        ALL_ON.parseHexFloat,
        ALL_ON.tryParseHexFloat,
        ALL_ON.isHexFloat,
      ],
      [
        'Rational',
        oracleRational(text),
        RATIONAL_PRODUCTION,
        ALL_ON.parseRational,
        ALL_ON.tryParseRational,
        ALL_ON.isRational,
      ],
      [
        'Complex',
        oracleComplex(text),
        COMPLEX_PRODUCTION,
        ALL_ON.parseComplex,
        ALL_ON.tryParseComplex,
        ALL_ON.isComplex,
      ],
    ] as const;
    for (const [name, form, production, parse, tryParse, is] of forms) {
      if (show(form) !== show(tryParse(text))) {
        wrong.push(`tryParse${name}("${text}")`);
      }
      if ((form !== undefined) !== is(text)) {
        wrong.push(`is${name}("${text}")`);
      }
      const answer = parsed(parse, text);
      const oracle = expected(form, production, text);
      if (answer !== oracle) {
        wrong.push(`parse${name}("${text}") is ${answer}, and the oracle has ${oracle}`);
      }
    }
  }
  return wrong;
}

describe('the scanner and the grammar as regular expressions', () => {
  it('agree on every string of up to three characters of the grammar', () => {
    const texts = everyString(ALPHABET, 3);
    expect(texts).toHaveLength(8421);
    expect(disagreements(texts)).toEqual([]);
  });

  it('agree on longer random strings', () => {
    const random = seeded(20260824);
    const texts: string[] = [];
    for (let i = 0; i < 25_000; i++) {
      const length = 4 + Math.floor(random() * 10);
      let text = '';
      for (let c = 0; c < length; c++) {
        text += ALPHABET[Math.floor(random() * ALPHABET.length)] ?? '';
      }
      texts.push(text);
    }
    expect(disagreements(texts)).toEqual([]);
  }, 60_000);

  it('has endings enough for every text a form begins with', () => {
    const begun: readonly (readonly [Production, readonly string[]])[] = [
      [
        NUMBER_PRODUCTION,
        ['', '-', '+.', '.i', '.infi', '.infinit', '.n', '.na', '0x', '1_', '1.', '1e-'],
      ],
      [
        HEX_FLOAT_PRODUCTION,
        ['', '+', '0', '0x', '0x.', '0x1_', '0x1.', '0xe', '0x1p', '0x1p-', '0x1p1_'],
      ],
      [RATIONAL_PRODUCTION, ['', '-', '1', '1_', '1/', '1/1_', '0']],
      [
        COMPLEX_PRODUCTION,
        ['', '-', '.', '1', '1.', '1e', '1e+', '1_', '1+', '1-.', '1+1e-', '1+1_'],
      ],
    ];
    for (const [production, prefixes] of begun) {
      for (const prefix of prefixes) {
        expect(viable(production, prefix), prefix).toBe(true);
      }
    }
    expect(viable(NUMBER_PRODUCTION, '00')).toBe(false);
    expect(viable(HEX_FLOAT_PRODUCTION, '0X')).toBe(false);
    expect(viable(RATIONAL_PRODUCTION, '1/0')).toBe(false);
    expect(viable(COMPLEX_PRODUCTION, '1i1')).toBe(false);
  });

  it('agree on real numbers and on the texts one character away from them', () => {
    const seeds = [
      ...['0', '-0', '+0', '255', '1_000', '0xFF', '0Xff', '0o777', '0b1010', '-0x1_F'],
      ...['.5', '0.5', '1.', '1.5e3', '1.5E+3', '1e10', '1e+10', '1e-10', '3e', '1_0.2_5e1_0'],
      ...['.inf', '-.inf', '.infinity', '+.infinity', '.nan', '+.nan', '-.nan', '.INF', '.Inf'],
      ...['0x1.8p3', '0x.8p3', '-0x1p-2', '0x1p', '1/2', '-3/4', '1/0', '0/1', '1/01', '1/'],
      ...['3+4i', '3-4i', '-3+4i', '4i', '-4j', '1e+5i', '1e+5+2i', '3.5-2e1j', '3++4i', '3+4'],
      ...['01', '0_1', '1__2', '_1', '1_', '1._5', '1.5_', '00', '0x', '0o8', '0b2', '0xG'],
    ];
    const texts: string[] = [];
    for (const seed of seeds) {
      texts.push(seed);
      for (const character of ALPHABET) {
        texts.push(seed + character, character + seed);
      }
    }
    expect(disagreements(texts)).toEqual([]);
  });
});
