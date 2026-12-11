import { describe, expect, it } from 'vitest';
import {
  JSON_NUMBER_GRAMMAR,
  NumberConstraintError,
  numberOptionViolations,
  numberParser,
  NumberSyntaxError,
  type Decimal,
  type NumberConstraint,
  type NumberConstraintOptions,
  type NumberParser,
} from '../../src/number/index.js';
import { ALL_ON, seeded } from './grammars.js';

/**
 * A parser's bounds and step judge the exact value a text writes, whatever the read's target,
 * and options that cannot hold together make no parser.
 */

const DECIMALS = numberParser({ grammar: JSON_NUMBER_GRAMMAR });

/** A decimal from its text. */
function d(text: string): Decimal {
  return DECIMALS.parseDecimal(text);
}

function all(options: NumberConstraintOptions): NumberParser {
  return numberParser({ grammar: ALL_ON, allowIntegralDecimals: true, ...options });
}

type Target = 'SAFE_INTEGER' | 'INT64' | 'NUMBER' | 'BIGINT' | 'DECIMAL';

const TARGETS: readonly Target[] = ['SAFE_INTEGER', 'INT64', 'NUMBER', 'BIGINT', 'DECIMAL'];
const WIDE: readonly Target[] = ['NUMBER', 'BIGINT', 'DECIMAL'];
const FRACTIONAL: readonly Target[] = ['NUMBER', 'DECIMAL'];

type Reads = readonly [(text: string) => unknown, (text: string) => unknown];

const READS: Readonly<Record<Target, (parser: NumberParser) => Reads>> = {
  SAFE_INTEGER: (parser) => [parser.parseSafeInteger, parser.tryParseSafeInteger],
  INT64: (parser) => [parser.parseInt64, parser.tryParseInt64],
  NUMBER: (parser) => [parser.parseNumber, parser.tryParseNumber],
  BIGINT: (parser) => [parser.parseBigInt, parser.tryParseBigInt],
  DECIMAL: (parser) => [parser.parseDecimal, parser.tryParseDecimal],
};

/** What a read answers: `admitted`, the constraint it breaks, or the reason it refuses with. */
function verdict(parser: NumberParser, target: Target, text: string): string {
  const [parse, tryParse] = READS[target](parser);
  let answer: string;
  try {
    parse(text);
    answer = 'admitted';
  } catch (error) {
    if (error instanceof NumberConstraintError) {
      answer = error.constraint;
    } else if (error instanceof NumberSyntaxError) {
      answer = `${error.reason} at ${String(error.index)}`;
    } else {
      throw error;
    }
  }
  // The read that does not throw refuses exactly where the other does.
  expect(tryParse(text) !== undefined, `${target} ${text}`).toBe(answer === 'admitted');
  return answer;
}

function expectBroken(
  parser: NumberParser,
  text: string,
  constraint: NumberConstraint,
  targets: readonly Target[] = TARGETS,
): void {
  for (const target of targets) {
    expect(verdict(parser, target, text), `${target} ${text}`).toBe(constraint);
  }
}

function expectAdmitted(
  parser: NumberParser,
  text: string,
  targets: readonly Target[] = TARGETS,
): void {
  for (const target of targets) {
    expect(verdict(parser, target, text), `${target} ${text}`).toBe('admitted');
  }
}

describe('a bound', () => {
  it('admits the value equal to it where inclusive and refuses it where exclusive', () => {
    for (const text of ['5', '5.0', '50e-1', '0x5', '+5', '5_0e-1']) {
      expectAdmitted(all({ min: d('5') }), text);
      expectAdmitted(all({ max: d('5.000') }), text);
      expectBroken(all({ exclusiveMin: d('5') }), text, 'EXCLUSIVE_MIN');
      expectBroken(all({ exclusiveMax: d('5e0') }), text, 'EXCLUSIVE_MAX');
    }
  });

  it('refuses what is beyond it', () => {
    const bounded = all({ min: d('-2.5'), max: d('10') });
    expectAdmitted(bounded, '-2');
    expectAdmitted(bounded, '-2.5', FRACTIONAL);
    expectBroken(bounded, '-2.50000000000000000000000001', 'MIN', FRACTIONAL);
    expectBroken(bounded, '-3', 'MIN');
    expectAdmitted(bounded, '10');
    expectBroken(bounded, '10.000000000000000000000001', 'MAX', FRACTIONAL);
    expectBroken(bounded, '11', 'MAX');
  });

  it("is a bound like any other at a target's own edge", () => {
    const least = '-9223372036854775808';
    const greatest = '9223372036854775807';
    const inclusive = all({ min: d(least), max: d(greatest) });
    expect(inclusive.parseInt64(least)).toBe(-(2n ** 63n));
    expect(inclusive.parseInt64(greatest)).toBe(2n ** 63n - 1n);
    expectBroken(inclusive, '-9223372036854775809', 'MIN', ['BIGINT', 'DECIMAL']);
    expectBroken(inclusive, '9223372036854775808', 'MAX', ['BIGINT', 'DECIMAL']);
    const exclusive = all({ exclusiveMin: d(least), exclusiveMax: d(greatest) });
    expectBroken(exclusive, least, 'EXCLUSIVE_MIN', ['INT64', 'BIGINT', 'DECIMAL']);
    expectBroken(exclusive, greatest, 'EXCLUSIVE_MAX', ['INT64', 'BIGINT', 'DECIMAL']);
    expect(exclusive.parseInt64('9223372036854775806')).toBe(2n ** 63n - 2n);
  });

  it("refuses every value of a target, or none, where it is outside the target's range", () => {
    const above = all({ min: d('1e30') });
    expectBroken(above, '9223372036854775807', 'MIN', ['INT64', 'NUMBER', 'BIGINT', 'DECIMAL']);
    expectBroken(above, '1', 'MIN');
    expectAdmitted(above, '1e30', WIDE);
    expectBroken(all({ max: d('-1e30') }), '-9223372036854775808', 'MAX', ['INT64', 'BIGINT']);
    const wide = all({ min: d('-1e30'), max: d('1e30') });
    expectAdmitted(wide, '-9223372036854775808', ['INT64', 'NUMBER', 'BIGINT', 'DECIMAL']);
    const pastNumbers = all({ max: d('1e400') });
    expectAdmitted(pastNumbers, '1e308', WIDE);
    expectAdmitted(pastNumbers, '1e399', ['DECIMAL']);
    expectBroken(pastNumbers, '1e401', 'MAX', ['DECIMAL']);
    expectBroken(pastNumbers, '.inf', 'MAX', ['NUMBER']);
    expectBroken(all({ min: d('1e400') }), '1e308', 'MIN', WIDE);
    expectBroken(all({ min: d('-1e400') }), '-.inf', 'MIN', ['NUMBER']);
    const fraction = all({ min: d('0.2'), max: d('0.8') });
    expectBroken(fraction, '0', 'MIN');
    expectBroken(fraction, '1', 'MAX');
    expectAdmitted(fraction, '0.5', FRACTIONAL);
  });

  it('takes a negative zero as zero', () => {
    const exclusive = all({ exclusiveMax: d('0') });
    const inclusive = all({ min: d('0') });
    for (const text of ['-0', '-0.0', '-0e5', '-0x0']) {
      expectBroken(exclusive, text, 'EXCLUSIVE_MAX');
      expectAdmitted(inclusive, text);
    }
    expect(inclusive.parseNumber('-0.0')).toBe(-0);
    expectBroken(all({ exclusiveMin: d('0') }), '-0', 'EXCLUSIVE_MIN');
  });
});

describe('multipleOf', () => {
  it('is exact on the decimal written', () => {
    const tenth = all({ multipleOf: d('0.1') });
    expectAdmitted(tenth, '0.3', FRACTIONAL);
    expect(tenth.parseNumber('0.3')).toBe(0.3);
    expectAdmitted(tenth, '3');
    expectAdmitted(tenth, '-123.4', FRACTIONAL);
    expectBroken(tenth, '0.35', 'MULTIPLE_OF', FRACTIONAL);
    expectBroken(tenth, '0.30000000000000004', 'MULTIPLE_OF', FRACTIONAL);
    expectBroken(tenth, '1e-400', 'MULTIPLE_OF', FRACTIONAL);
    expectAdmitted(tenth, '1e400', ['BIGINT', 'DECIMAL']);
    const quarter = all({ multipleOf: d('0.25') });
    expectAdmitted(quarter, '0.75', FRACTIONAL);
    expectAdmitted(quarter, '-3');
    expectBroken(quarter, '0.7', 'MULTIPLE_OF', FRACTIONAL);
    const twoAndAHalf = all({ multipleOf: d('2.5') });
    expectAdmitted(twoAndAHalf, '5');
    expectAdmitted(twoAndAHalf, '-7.5', FRACTIONAL);
    expectBroken(twoAndAHalf, '6', 'MULTIPLE_OF');
    const three = all({ multipleOf: d('3') });
    expectAdmitted(three, '-9');
    expectAdmitted(three, '0x1b');
    expectAdmitted(three, '9223372036854775806', ['INT64', 'NUMBER', 'BIGINT', 'DECIMAL']);
    expectBroken(three, '10', 'MULTIPLE_OF');
    expectBroken(three, '9223372036854775807', 'MULTIPLE_OF', ['INT64', 'BIGINT', 'DECIMAL']);
    const pastInt64 = all({ multipleOf: d('9223372036854775808') });
    expectAdmitted(pastInt64, '0');
    expectAdmitted(pastInt64, '-9223372036854775808', ['INT64', 'BIGINT', 'DECIMAL']);
    expectBroken(pastInt64, '9223372036854775807', 'MULTIPLE_OF', ['INT64', 'BIGINT']);
    const thousand = all({ multipleOf: d('1e3') });
    expectAdmitted(thousand, '5000');
    expectAdmitted(thousand, '5e3');
    expectBroken(thousand, '500', 'MULTIPLE_OF');
    expectAdmitted(all({ multipleOf: d('1.50') }), '4.5', FRACTIONAL);
  });

  // Every value and step of a few digits and a small exponent, against the division done whole.
  it('agrees with the division of the two as integers', () => {
    const random = seeded(20261211);
    const wrong: string[] = [];
    for (let i = 0; i < 4_000; i++) {
      const step = { unscaled: BigInt(1 + Math.floor(random() * 60)), exponent: small(random) };
      const value = {
        unscaled: BigInt(Math.floor(random() * 4_000) - 2_000),
        exponent: small(random),
      };
      const parser = numberParser({ grammar: JSON_NUMBER_GRAMMAR, multipleOf: step });
      const expected = units(value) % units(step) === 0n ? undefined : 'MULTIPLE_OF';
      if (parser.violation(value) !== expected) {
        wrong.push(`${shown(value)} of ${shown(step)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

function small(random: () => number): number {
  return Math.floor(random() * 7) - 3;
}

/** A decimal of an exponent of -3 or more, counted in thousandths. */
function units(value: Decimal): bigint {
  return value.unscaled * 10n ** BigInt(value.exponent + 3);
}

function shown(value: Decimal): string {
  return `${String(value.unscaled)}e${String(value.exponent)}`;
}

describe('a special value', () => {
  it('lies within no bound on its side, and is no multiple', () => {
    const number: readonly Target[] = ['NUMBER'];
    expectBroken(all({ min: d('0') }), '.nan', 'MIN', number);
    expectBroken(all({ max: d('0') }), '.nan', 'MAX', number);
    expectBroken(all({ multipleOf: d('1') }), '.nan', 'MULTIPLE_OF', number);
    expect(all({ min: d('0') }).parseNumber('+.inf')).toBe(Number.POSITIVE_INFINITY);
    expectBroken(all({ max: d('1e300') }), '.inf', 'MAX', number);
    expect(all({ max: d('0') }).parseNumber('-.infinity')).toBe(Number.NEGATIVE_INFINITY);
    expectBroken(all({ exclusiveMin: d('0') }), '-.inf', 'EXCLUSIVE_MIN', number);
    expectBroken(all({ multipleOf: d('1') }), '-.inf', 'MULTIPLE_OF', number);
    expectBroken(all({ min: d('0'), max: d('1') }), '.nan', 'MIN', number);
    for (const target of ['SAFE_INTEGER', 'INT64', 'BIGINT', 'DECIMAL'] as const) {
      expect(verdict(all({ min: d('0') }), target, '.nan')).toBe('SPECIAL_VALUE at 0');
    }
  });
});

describe('a read of a number', () => {
  it('is judged on its text and not on the binary64 it rounds to', () => {
    const tenth = all({ max: d('0.1') });
    expect(tenth.parseNumber('0.1')).toBe(0.1);
    expectBroken(tenth, '0.10000000000000001', 'MAX', ['NUMBER']);
    expect(tenth.parseNumber('0.09999999999999999')).toBe(0.09999999999999999);
    expect(all({ exclusiveMin: d('0') }).parseNumber('1e-400')).toBe(0);
    expectBroken(all({ exclusiveMin: d('1e-400') }), '1e-400', 'EXCLUSIVE_MIN', ['NUMBER']);
    expect(all({ exclusiveMin: d('1e-401') }).parseNumber('1e-400')).toBe(0);
    expect(all({ exclusiveMin: d('0') }).parseNumber('1e-99999999999')).toBe(0);
    expect(all({ exclusiveMin: d('0') }).parseNumber('1e-99999999999999999999999')).toBe(0);
    expectBroken(all({ max: d('0') }), '1e-99999999999', 'MAX', ['NUMBER']);
    expectBroken(all({ max: d('0') }), '1e-99999999999999999999999', 'MAX', ['NUMBER']);
    expect(all({ max: d('1.7976931348623158e308') }).parseNumber('1.7976931348623158e308')).toBe(
      Number.MAX_VALUE,
    );
    expectBroken(all({ max: d('1.7976931348623157e308') }), '1.7976931348623158e308', 'MAX', [
      'NUMBER',
    ]);
    expect(all({ max: d('16') }).parseNumber('0x10')).toBe(16);
    expectBroken(all({ exclusiveMax: d('16') }), '0x10', 'EXCLUSIVE_MAX', ['NUMBER']);
    expectBroken(all({ exclusiveMax: d('0.3') }), '0.30000000000000004', 'EXCLUSIVE_MAX', [
      'NUMBER',
    ]);
  });
});

describe('the constraints', () => {
  it('are judged the lower bound first, then the upper, then the step', () => {
    const parser = all({ min: d('5'), max: d('20'), multipleOf: d('2') });
    expectBroken(parser, '3', 'MIN');
    expectBroken(parser, '21', 'MAX');
    expectBroken(parser, '7', 'MULTIPLE_OF');
    expectAdmitted(parser, '8');
  });

  it("come after the text's own refusal", () => {
    const bounded = numberParser({ grammar: JSON_NUMBER_GRAMMAR, min: d('10'), max: d('20') });
    expect(verdict(bounded, 'INT64', '1.5')).toBe('DECIMAL at 1');
    expect(verdict(bounded, 'SAFE_INTEGER', '1.5')).toBe('DECIMAL at 1');
    expect(verdict(bounded, 'INT64', '9223372036854775808')).toBe('RANGE at 0');
    expect(verdict(bounded, 'SAFE_INTEGER', '9007199254740992')).toBe('RANGE at 0');
    expect(verdict(bounded, 'INT64', '9007199254740992')).toBe('MAX');
    expect(verdict(bounded, 'NUMBER', '1e400')).toBe('RANGE at 0');
    expect(verdict(bounded, 'DECIMAL', '1e2147483649')).toBe('RANGE at 0');
    expect(verdict(bounded, 'INT64', '1x')).toBe('CHARACTER at 1');
  });

  // Each of these would take minutes, or the host's whole memory, were its exponent written out.
  it('refuse a hostile exponent before it is multiplied out', () => {
    const bounded = all({ min: d('-100'), max: d('100') });
    expectBroken(bounded, '1e100000000', 'MAX', ['BIGINT', 'DECIMAL']);
    expectBroken(bounded, '-1e100000000', 'MIN', ['BIGINT', 'DECIMAL']);
    expectBroken(bounded, '1e99999999999', 'MAX', ['BIGINT']);
    expect(verdict(bounded, 'INT64', '1e100000000')).toBe('RANGE at 0');
    expect(verdict(bounded, 'SAFE_INTEGER', '1e100000000')).toBe('RANGE at 0');
    const tenth = all({ multipleOf: d('0.1') });
    expectAdmitted(tenth, '1e100000000', ['DECIMAL']);
    expectBroken(tenth, '1e-100000000', 'MULTIPLE_OF', FRACTIONAL);
    expectBroken(all({ max: d('1e2000000000') }), '1e2100000000', 'MAX', ['DECIMAL']);
    expectAdmitted(all({ multipleOf: d('7e-2000000000') }), '7e2000000000', ['DECIMAL']);
    expectBroken(all({ multipleOf: d('7e-2000000000') }), '1e2000000000', 'MULTIPLE_OF', [
      'DECIMAL',
    ]);
  });
});

describe('NumberConstraintError', () => {
  it('is a RangeError that names the option, apart from a refusal of the text', () => {
    const parser = all({ min: d('0') });
    let thrown: unknown;
    try {
      parser.parseDecimal('-1.5');
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(NumberConstraintError);
    expect(thrown).toBeInstanceOf(RangeError);
    expect(thrown).not.toBeInstanceOf(NumberSyntaxError);
    const error = thrown as NumberConstraintError;
    expect(error.name).toBe('NumberConstraintError');
    expect(error.constraint).toBe('MIN');
    expect(error.message).toBe('"-1.5" is less than min');
    // A value refused is refused whole: the error names no place in the text.
    expect('index' in error).toBe(false);
    expect('reason' in error).toBe(false);
  });

  it('words each constraint, and quotes the text as a refusal of it does', () => {
    const message = (options: NumberConstraintOptions, text: string): string => {
      try {
        all(options).parseDecimal(text);
      } catch (error) {
        return error instanceof Error ? error.message : '';
      }
      return 'admitted';
    };
    expect(message({ exclusiveMin: d('0') }, '0')).toBe('"0" is not greater than exclusiveMin');
    expect(message({ max: d('1') }, '2')).toBe('"2" is greater than max');
    expect(message({ exclusiveMax: d('1') }, '1')).toBe('"1" is not less than exclusiveMax');
    expect(message({ multipleOf: d('2') }, '3')).toBe('"3" is not a multiple of multipleOf');
    expect(message({ max: d('1') }, `1${'0'.repeat(60)}`)).toBe(
      `"1${'0'.repeat(39)}..." is greater than max`,
    );
  });
});

describe('violation', () => {
  it('answers the first option a value already held breaks', () => {
    const parser = all({ min: d('0'), exclusiveMax: d('10'), multipleOf: d('0.5') });
    expect(parser.violation(5n)).toBeUndefined();
    expect(parser.violation(-1n)).toBe('MIN');
    expect(parser.violation(10n)).toBe('EXCLUSIVE_MAX');
    expect(parser.violation(d('9.5'))).toBeUndefined();
    expect(parser.violation(d('9.25'))).toBe('MULTIPLE_OF');
    expect(parser.violation({ unscaled: 95n, exponent: -1 })).toBeUndefined();
    expect(parser.violation(2.5)).toBeUndefined();
    expect(parser.violation(-0)).toBeUndefined();
    expect(parser.violation(Number.NaN)).toBe('MIN');
    expect(parser.violation(Number.POSITIVE_INFINITY)).toBe('EXCLUSIVE_MAX');
    expect(parser.violation(Number.NEGATIVE_INFINITY)).toBe('MIN');
    expect(all({}).violation(Number.NaN)).toBeUndefined();
    expect(all({ multipleOf: d('1') }).violation(Number.POSITIVE_INFINITY)).toBe('MULTIPLE_OF');
  });

  it('judges a number as the value its bits hold', () => {
    const tenth = all({ max: d('0.1') });
    expect(tenth.violation(0.1)).toBe('MAX');
    expect(tenth.violation(d('0.1'))).toBeUndefined();
    expect(all({ multipleOf: d('0.1') }).violation(0.3)).toBe('MULTIPLE_OF');
    expect(all({ multipleOf: d('0.25') }).violation(0.75)).toBeUndefined();
  });

  it('refuses what is no number, bigint or decimal', () => {
    const parser = all({ min: d('0') });
    for (const value of ['1', undefined, null, {}, { unscaled: 1, exponent: 0 }]) {
      expect(() => parser.violation(value as unknown as bigint)).toThrow(TypeError);
    }
    expect(() => parser.violation({ unscaled: 1n, exponent: 0.5 })).toThrow(TypeError);
  });

  it('is asked apart from its parser', () => {
    const { violation } = all({ max: d('1') });
    expect(violation(2n)).toBe('MAX');
  });
});

describe('options that cannot hold together', () => {
  function rules(options: NumberConstraintOptions): string[] {
    return numberOptionViolations(options).map((v) =>
      v.other === undefined
        ? `${v.rule} of ${v.option}`
        : `${v.rule} of ${v.option} with ${v.other}`,
    );
  }

  function refusal(options: NumberConstraintOptions): string {
    try {
      numberParser({ grammar: JSON_NUMBER_GRAMMAR, ...options });
    } catch (error) {
      expect(error).toBeInstanceOf(RangeError);
      expect(error).not.toBeInstanceOf(NumberConstraintError);
      return error instanceof Error ? error.message : '';
    }
    return 'a parser';
  }

  it('are a bound of one side set twice', () => {
    expect(rules({ min: d('1'), exclusiveMin: d('0') })).toEqual([
      'CONFLICT of exclusiveMin with min',
    ]);
    expect(refusal({ min: d('1'), exclusiveMin: d('0') })).toBe(
      'min 1 and exclusiveMin 0 are both set, and a lower bound is one or the other',
    );
    expect(rules({ max: d('1'), exclusiveMax: d('2') })).toEqual([
      'CONFLICT of exclusiveMax with max',
    ]);
    expect(refusal({ max: d('1'), exclusiveMax: d('2') })).toBe(
      'max 1 and exclusiveMax 2 are both set, and an upper bound is one or the other',
    );
  });

  it('are a step that is not greater than zero', () => {
    expect(rules({ multipleOf: d('0') })).toEqual(['OUT_OF_RANGE of multipleOf']);
    expect(rules({ multipleOf: d('-0.5') })).toEqual(['OUT_OF_RANGE of multipleOf']);
    expect(refusal({ multipleOf: d('-0.5') })).toBe(
      'multipleOf -5e-1 is not greater than zero, and a step is',
    );
    expect(rules({ multipleOf: d('0.000') })).toEqual(['OUT_OF_RANGE of multipleOf']);
  });

  it('are bounds that leave nothing between them', () => {
    expect(rules({ min: d('2'), max: d('1.5') })).toEqual(['CONFLICT of min with max']);
    expect(refusal({ min: d('2'), max: d('1.5') })).toBe(
      'min 2 and max 15e-1 leave nothing between them: the lower is greater than the upper',
    );
    expect(rules({ exclusiveMin: d('2'), exclusiveMax: d('1') })).toEqual([
      'CONFLICT of exclusiveMin with exclusiveMax',
    ]);
    expect(rules({ exclusiveMin: d('1'), max: d('1.0') })).toEqual([
      'CONFLICT of exclusiveMin with max',
    ]);
    expect(rules({ min: d('1'), exclusiveMax: d('1') })).toEqual([
      'CONFLICT of exclusiveMax with min',
    ]);
    expect(refusal({ min: d('1'), exclusiveMax: d('1') })).toBe(
      'min 1 and exclusiveMax 1 leave nothing between them: they are one value, which an exclusive bound excludes',
    );
    expect(rules({ min: d('1'), max: d('1.00') })).toEqual([]);
    expect(
      numberParser({ grammar: JSON_NUMBER_GRAMMAR, min: d('1'), max: d('1.00') }).parseInt64('1'),
    ).toBe(1n);
  });

  it('are bounds that hold no multiple of the step', () => {
    const none = ['CONFLICT of multipleOf with min'];
    const noneExclusive = ['CONFLICT of multipleOf with exclusiveMin'];
    expect(rules({ min: d('0.1'), max: d('0.9'), multipleOf: d('1') })).toEqual(none);
    expect(refusal({ min: d('0.1'), max: d('0.9'), multipleOf: d('1') })).toBe(
      'min 1e-1 and max 9e-1 leave no multiple of multipleOf 1 between them',
    );
    expect(rules({ exclusiveMin: d('0'), exclusiveMax: d('1'), multipleOf: d('1') })).toEqual(
      noneExclusive,
    );
    expect(rules({ min: d('-0.9'), max: d('-0.1'), multipleOf: d('1') })).toEqual(none);
    expect(rules({ min: d('1'), max: d('1'), multipleOf: d('1') })).toEqual([]);
    expect(rules({ exclusiveMin: d('0'), exclusiveMax: d('1'), multipleOf: d('0.5') })).toEqual([]);
    expect(rules({ min: d('-1'), max: d('-0.5'), multipleOf: d('1') })).toEqual([]);
    expect(rules({ exclusiveMin: d('-1'), exclusiveMax: d('1'), multipleOf: d('7') })).toEqual([]);
    expect(rules({ exclusiveMin: d('0'), max: d('7'), multipleOf: d('7') })).toEqual([]);
    expect(rules({ exclusiveMin: d('0'), exclusiveMax: d('7'), multipleOf: d('7') })).toEqual(
      noneExclusive,
    );
    expect(rules({ exclusiveMin: d('7'), exclusiveMax: d('14'), multipleOf: d('7') })).toEqual(
      noneExclusive,
    );
    expect(rules({ exclusiveMin: d('7'), max: d('14'), multipleOf: d('7') })).toEqual([]);
  });

  it('are every reason at once, a side set twice having no bound to hold against the other', () => {
    expect(
      rules({
        min: d('5'),
        exclusiveMin: d('6'),
        max: d('1'),
        exclusiveMax: d('2'),
        multipleOf: d('0'),
      }),
    ).toEqual([
      'CONFLICT of exclusiveMin with min',
      'CONFLICT of exclusiveMax with max',
      'OUT_OF_RANGE of multipleOf',
    ]);
    const found = numberOptionViolations({ min: d('5'), max: d('1'), multipleOf: d('-1') });
    expect(found.every((violation) => Object.isFrozen(violation))).toBe(true);
    expect(rules({ min: d('5'), max: d('1'), multipleOf: d('-1') })).toEqual([
      'OUT_OF_RANGE of multipleOf',
      'CONFLICT of min with max',
    ]);
  });

  it('are none where the bounds admit only fractions, or one side alone is set', () => {
    expect(rules({ min: d('0.2'), max: d('0.8') })).toEqual([]);
    expect(rules({})).toEqual([]);
    expect(numberOptionViolations()).toEqual([]);
    expect(rules({ min: d('5'), multipleOf: d('100') })).toEqual([]);
    expect(rules({ exclusiveMax: d('-5'), multipleOf: d('100') })).toEqual([]);
  });

  // Every pair of bounds and step of a few digits and a small exponent, against a count of the
  // multiples between the bounds as integers.
  it('agree with a count of the multiples between the bounds', () => {
    const random = seeded(20261211);
    const wrong: string[] = [];
    for (let i = 0; i < 6_000; i++) {
      const a = { unscaled: BigInt(Math.floor(random() * 400) - 200), exponent: small(random) };
      const b = { unscaled: BigInt(Math.floor(random() * 400) - 200), exponent: small(random) };
      const [lower, upper] = units(a) <= units(b) ? [a, b] : [b, a];
      const step = { unscaled: BigInt(1 + Math.floor(random() * 40)), exponent: small(random) };
      const lowerExclusive = random() < 0.5;
      const upperExclusive = random() < 0.5;
      if (units(lower) === units(upper) && (lowerExclusive || upperExclusive)) {
        continue;
      }
      const first = units(lower) + (lowerExclusive ? 1n : 0n);
      const last = units(upper) - (upperExclusive ? 1n : 0n);
      // The greatest multiple at or below `last`, by a division that rounds down.
      const stepUnits = units(step);
      const remainder = ((last % stepUnits) + stepUnits) % stepUnits;
      const holds = last - remainder >= first;
      const options = {
        ...(lowerExclusive ? { exclusiveMin: lower } : { min: lower }),
        ...(upperExclusive ? { exclusiveMax: upper } : { max: upper }),
        multipleOf: step,
      };
      const found = rules(options);
      if (found.length !== (holds ? 0 : 1)) {
        wrong.push(
          `${lowerExclusive ? '(' : '['}${shown(lower)}, ${shown(upper)}${upperExclusive ? ')' : ']'} by ${shown(step)}: ${found.join()}`,
        );
      }
    }
    expect(wrong).toEqual([]);
  });

  // No quotient of these is ever formed: each is of more digits than a host holds.
  it('are judged whatever the exponents, at the cost of the digits', () => {
    const none = ['CONFLICT of multipleOf with min'];
    const far = 9_000_000_000_000_000;
    const at = (unscaled: bigint, exponent: number): Decimal => ({ unscaled, exponent });
    expect(rules({ min: at(1n, far), max: at(1n, far), multipleOf: d('3') })).toEqual(none);
    expect(rules({ min: at(3n, far), max: at(3n, far), multipleOf: d('3') })).toEqual([]);
    expect(rules({ min: at(1n, far), max: at(1n, far), multipleOf: d('2.5') })).toEqual([]);
    expect(rules({ min: at(1n, far), max: at(2n, far), multipleOf: d('3') })).toEqual([]);
    expect(rules({ min: d('1'), max: at(1n, far), multipleOf: d('3') })).toEqual([]);
    expect(rules({ min: d('1'), max: at(1n, far), multipleOf: at(1n, far) })).toEqual([]);
    expect(rules({ min: d('1'), exclusiveMax: at(1n, far), multipleOf: at(1n, far) })).toEqual(
      none,
    );
    expect(rules({ min: d('1'), max: d('2'), multipleOf: at(1n, far) })).toEqual(none);
    expect(rules({ min: at(-2n, far), max: at(-1n, far), multipleOf: at(7n, -far) })).toEqual([]);
    expect(rules({ min: at(1n, -far), max: at(2n, -far), multipleOf: at(7n, -far) })).toEqual(none);
    expect(rules({ min: at(1n, -far), max: at(7n, -far), multipleOf: at(7n, -far) })).toEqual([]);
    expect(rules({ min: at(1n, -far), max: at(1n, far) })).toEqual([]);
    expect(rules({ min: at(1n, far), max: at(1n, -far) })).toEqual(['CONFLICT of min with max']);
  });

  it('refuse a bound that is no decimal', () => {
    for (const bound of [1, 1n, '1', null, {}, { unscaled: 1, exponent: 0 }]) {
      expect(() => numberOptionViolations({ min: bound as unknown as Decimal })).toThrow(TypeError);
      expect(() =>
        numberParser({ grammar: JSON_NUMBER_GRAMMAR, multipleOf: bound as unknown as Decimal }),
      ).toThrow(TypeError);
    }
    expect(() => numberOptionViolations({ max: { unscaled: 1n, exponent: 0.5 } })).toThrow(
      new TypeError('max must be a decimal whose exponent is a safe integer'),
    );
    expect(() => numberOptionViolations(null as unknown as NumberConstraintOptions)).toThrow(
      new TypeError('options must be an object'),
    );
  });
});

describe("a parser's options", () => {
  it('state each bound that was set, and no other', () => {
    const parser = numberParser({
      grammar: JSON_NUMBER_GRAMMAR,
      exclusiveMin: d('0'),
      max: d('1.50'),
      multipleOf: d('0.25'),
    });
    expect(parser.options).toStrictEqual({
      grammar: JSON_NUMBER_GRAMMAR,
      allowIntegralDecimals: false,
      exclusiveMin: { unscaled: 0n, exponent: 0 },
      max: { unscaled: 150n, exponent: -2 },
      multipleOf: { unscaled: 25n, exponent: -2 },
    });
    expect('min' in parser.options).toBe(false);
    expect(Object.isFrozen(parser.options)).toBe(true);
    expect(Object.isFrozen(parser.options.max)).toBe(true);
  });

  it('are copies: changing what was given changes no parser', () => {
    const max = { unscaled: 10n, exponent: 0 };
    const options = { grammar: JSON_NUMBER_GRAMMAR, max };
    const parser = numberParser(options);
    max.unscaled = 1n;
    options.max = { unscaled: 0n, exponent: 0 };
    expect(parser.parseInt64('10')).toBe(10n);
    expect(parser.options.max).toStrictEqual({ unscaled: 10n, exponent: 0 });
  });
});
