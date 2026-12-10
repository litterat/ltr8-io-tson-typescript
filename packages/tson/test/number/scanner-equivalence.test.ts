import { describe, expect, it } from 'vitest';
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
 * part read fails too.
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

function disagreements(texts: Iterable<string>): string[] {
  const wrong: string[] = [];
  for (const text of texts) {
    if (show(oracleParse(text)) !== show(ALL_ON.tryParse(text))) {
      wrong.push(`tryParse("${text}")`);
    }
    const hexFloat = oracleHexFloat(text);
    if (show(hexFloat) !== show(ALL_ON.tryParseHexFloat(text))) {
      wrong.push(`tryParseHexFloat("${text}")`);
    }
    if ((hexFloat !== undefined) !== ALL_ON.isHexFloat(text)) {
      wrong.push(`isHexFloat("${text}")`);
    }
    if (show(oracleRational(text)) !== show(ALL_ON.tryParseRational(text))) {
      wrong.push(`tryParseRational("${text}")`);
    }
    if (show(oracleComplex(text)) !== show(ALL_ON.tryParseComplex(text))) {
      wrong.push(`tryParseComplex("${text}")`);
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
    for (let i = 0; i < 120_000; i++) {
      const length = 4 + Math.floor(random() * 10);
      let text = '';
      for (let c = 0; c < length; c++) {
        text += ALPHABET[Math.floor(random() * ALPHABET.length)] ?? '';
      }
      texts.push(text);
    }
    expect(disagreements(texts)).toEqual([]);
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
