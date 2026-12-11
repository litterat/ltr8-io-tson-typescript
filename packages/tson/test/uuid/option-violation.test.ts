import { describe, expect, it } from 'vitest';
import {
  uuidOptionViolations,
  uuidParser,
  type UuidOptionViolation,
  type UuidParserOptions,
  type UuidVariant,
} from '../../src/uuid/index.js';

/**
 * `uuidOptionViolations`: every violation of the options, in the order it documents, with the
 * rule, the option, the other option, the index of the entry at fault and the words; and
 * `uuidParser` refusing exactly where it reports one, in the words of the first.
 */
const PAST_32_BITS = 2_147_483_648;

function range(value: number, index: number): UuidOptionViolation {
  return {
    rule: 'OUT_OF_RANGE',
    option: 'versions',
    index,
    message: `versions holds ${String(value)}, outside 0-15, the versions a UUID can have`,
  };
}

function empty(option: 'variants' | 'versions'): UuidOptionViolation {
  return {
    rule: 'EMPTY',
    option,
    message: `${option} is empty, so the parser would admit nothing`,
  };
}

function conflict(variants: readonly UuidVariant[]): UuidOptionViolation {
  return {
    rule: 'CONFLICT',
    option: 'versions',
    other: 'variants',
    message:
      `versions is set and variants [${variants.join(', ')}] does not hold IETF, the only ` +
      'variant in which a UUID has a version, so the parser would admit nothing',
  };
}

type OptionSet = readonly [
  name: string,
  options: UuidParserOptions,
  expected: readonly UuidOptionViolation[],
];

const OPTION_SETS: readonly OptionSet[] = [
  ['none', {}, []],
  ['variants alone', { variants: ['NCS_COMPATIBLE'] }, []],
  ['versions alone, each of the field', { versions: [0, 4, 15] }, []],
  [
    'versions alone, outside the field',
    { versions: [-1, 4, 16, PAST_32_BITS, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER] },
    [
      range(-1, 0),
      range(16, 2),
      range(PAST_32_BITS, 3),
      range(Number.MAX_SAFE_INTEGER, 4),
      range(Number.MIN_SAFE_INTEGER, 5),
    ],
  ],
  [
    'versions alone, numbers that are no whole number',
    {
      versions: [4.5, 7, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 15.000001],
    },
    [
      range(4.5, 0),
      range(Number.NaN, 2),
      range(Number.POSITIVE_INFINITY, 3),
      range(Number.NEGATIVE_INFINITY, 4),
      range(15.000001, 5),
    ],
  ],
  [
    'versions alone, one outside the field twice',
    { versions: [99, 99] },
    [range(99, 0), range(99, 1)],
  ],
  ['variants empty', { variants: [] }, [empty('variants')]],
  ['versions empty', { versions: [] }, [empty('versions')]],
  ['both empty', { variants: [], versions: [] }, [empty('variants'), empty('versions')]],
  [
    'versions empty beside variants without the RFC',
    { variants: ['NCS_COMPATIBLE'], versions: [] },
    [empty('versions')],
  ],
  [
    'variants empty beside versions outside the field',
    { variants: [], versions: [16] },
    [empty('variants'), range(16, 0)],
  ],
  ['both, with the RFC', { variants: ['NCS_COMPATIBLE', 'IETF'], versions: [7] }, []],
  [
    'both, without the RFC',
    { variants: ['NCS_COMPATIBLE', 'RESERVED_FUTURE'], versions: [4] },
    [conflict(['NCS_COMPATIBLE', 'RESERVED_FUTURE'])],
  ],
  [
    'both, without the RFC and outside the field',
    { variants: ['MICROSOFT_COMPATIBLE'], versions: [16, 4, -3] },
    [range(16, 0), range(-3, 2), conflict(['MICROSOFT_COMPATIBLE'])],
  ],
];

function refusalOf(build: () => unknown): unknown {
  try {
    build();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('uuidOptionViolations', () => {
  it.each(OPTION_SETS)('reports every violation in order: %s', (_name, options, expected) => {
    expect(uuidOptionViolations(options)).toEqual(expected);
  });

  it.each(OPTION_SETS)(
    'uuidParser refuses exactly where a violation is reported, with the first: %s',
    (_name, options, expected) => {
      const [first] = expected;
      expect(refusalOf(() => uuidParser(options))).toEqual(
        first === undefined ? undefined : new RangeError(first.message),
      );
    },
  );

  it('options left out have no violation', () => {
    expect([uuidOptionViolations(), uuidOptionViolations({})]).toEqual([[], []]);
  });

  it('zero is a version whichever its sign', () => {
    expect([
      uuidOptionViolations({ versions: [-0] }),
      uuidParser({ versions: [-0] }).isValid('919108f7-52d1-0320-9bac-f847db4148a8'),
    ]).toEqual([[], true]);
  });

  it('the list and each violation cannot be changed', () => {
    const violations = uuidOptionViolations({ variants: ['NCS_COMPATIBLE'], versions: [16] });
    expect([
      Object.isFrozen(violations),
      ...violations.map((each) => Object.isFrozen(each)),
    ]).toEqual([true, true, true]);
  });

  it.each<readonly [string, unknown, string]>([
    ['null options', null, 'options must be an object'],
    ['variants that are no array', { variants: 'IETF' }, 'variants must be an array'],
    ['a variant unknown', { variants: ['RFC_9562'] }, 'variants must hold only variants of a UUID'],
    ['versions that are no array', { versions: 7 }, 'versions must be an array'],
    ['a version that is text', { versions: ['7'] }, 'versions must hold only numbers'],
  ])('%s are a TypeError and no violation', (_name, options, message) => {
    expect(refusalOf(() => uuidOptionViolations(options as UuidParserOptions))).toEqual(
      new TypeError(message),
    );
  });
});
