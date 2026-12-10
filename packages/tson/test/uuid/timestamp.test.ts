import { describe, expect, it } from 'vitest';
import {
  MAX_UUID,
  NIL_UUID,
  parseUuid,
  uuidEpochMilliseconds,
  uuidTimestamp,
  uuidTimestampField,
  uuidVersion,
  type Uuid,
  type UuidTimestamp,
} from '../../src/uuid/index.js';

/**
 * `uuidTimestampField`, `uuidEpochMilliseconds` and `uuidTimestamp` read each time-based layout
 * from its own bits, at both ends of its range and on both sides of each epoch, agree with one
 * another, and are `undefined` for every other version and for every other variant.
 */

/** 1582-10-15T00:00:00Z in milliseconds from 1970: 141,427 days of 86,400 seconds before it. */
const GREGORIAN_MILLISECONDS = -141_427 * 86_400_000;
const GREGORIAN_NANOSECONDS = BigInt(GREGORIAN_MILLISECONDS) * 1_000_000n;

/** 2^60 - 1 intervals after the Gregorian start, its last 0.6975 of a millisecond dropped. */
const LATEST_GREGORIAN_MILLISECONDS = 103_072_857_660_684;
const LATEST_GREGORIAN_NANOSECONDS = BigInt(LATEST_GREGORIAN_MILLISECONDS) * 1_000_000n + 697_500n;

/** 2^48 - 1 milliseconds after 1970. */
const LATEST_UNIX_MILLISECONDS = 281_474_976_710_655;

/** The Unix epoch in intervals of 100 nanoseconds after the Gregorian start. */
const UNIX_FIELD = 0x1b21dd213814000n;

/** Each of the three forms of one UUID's time, so that one assertion holds all three. */
interface Forms {
  readonly field: bigint | undefined;
  readonly milliseconds: number | undefined;
  readonly timestamp: UuidTimestamp | undefined;
}

const NONE: Forms = { field: undefined, milliseconds: undefined, timestamp: undefined };

function forms(uuid: Uuid): Forms {
  return {
    field: uuidTimestampField(uuid),
    milliseconds: uuidEpochMilliseconds(uuid),
    timestamp: uuidTimestamp(uuid),
  };
}

function formsOf(text: string): Forms {
  return forms(parseUuid(text));
}

function present(field: bigint, milliseconds: number, nanoseconds: bigint): Forms {
  return {
    field,
    milliseconds,
    timestamp: { epochMilliseconds: milliseconds, epochNanoseconds: nanoseconds },
  };
}

/** The nanoseconds from 1970 of `intervals` of 100 nanoseconds after the Gregorian start. */
function afterGregorian(intervals: bigint): bigint {
  return GREGORIAN_NANOSECONDS + intervals * 100n;
}

/** `nanoseconds` in whole milliseconds, rounded towards the past as a bigint division is not. */
function floorMilliseconds(nanoseconds: bigint): number {
  const quotient = nanoseconds / 1_000_000n;
  return Number(nanoseconds % 1_000_000n < 0n ? quotient - 1n : quotient);
}

/** A generator of 32-bit numbers from a fixed seed, so that a failure repeats. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return (mixed ^ (mixed >>> 14)) >>> 0;
  };
}

const EDGES: readonly (readonly [string, Forms])[] = [
  // The Gregorian start itself, and the intervals either side of its first millisecond's end.
  [
    '00000000-0000-1000-8000-000000000000',
    present(0n, GREGORIAN_MILLISECONDS, GREGORIAN_NANOSECONDS),
  ],
  [
    '00000000-0000-6000-8000-000000000000',
    present(0n, GREGORIAN_MILLISECONDS, GREGORIAN_NANOSECONDS),
  ],
  [
    '00000001-0000-1000-8000-000000000000',
    present(1n, GREGORIAN_MILLISECONDS, GREGORIAN_NANOSECONDS + 100n),
  ],
  [
    '0000270f-0000-1000-8000-000000000000',
    present(9_999n, GREGORIAN_MILLISECONDS, GREGORIAN_NANOSECONDS + 999_900n),
  ],
  [
    '00002710-0000-1000-8000-000000000000',
    present(10_000n, GREGORIAN_MILLISECONDS + 1, GREGORIAN_NANOSECONDS + 1_000_000n),
  ],
  // Either side of the Unix epoch, in each Gregorian layout.
  ['13813fff-1dd2-11b2-8000-000000000000', present(UNIX_FIELD - 1n, -1, -100n)],
  ['13814000-1dd2-11b2-8000-000000000000', present(UNIX_FIELD, 0, 0n)],
  ['13814001-1dd2-11b2-8000-000000000000', present(UNIX_FIELD + 1n, 0, 100n)],
  ['1b21dd21-3813-6fff-8000-000000000000', present(UNIX_FIELD - 1n, -1, -100n)],
  ['1b21dd21-3814-6000-8000-000000000000', present(UNIX_FIELD, 0, 0n)],
  ['1b21dd21-3814-6001-8000-000000000000', present(UNIX_FIELD + 1n, 0, 100n)],
  // 10,001 intervals before the Unix epoch fall in the millisecond two before it.
  ['138118ef-1dd2-11b2-8000-000000000000', present(UNIX_FIELD - 10_001n, -2, -1_000_100n)],
  // The largest count of each layout.
  [
    'ffffffff-ffff-1fff-8000-000000000000',
    present((1n << 60n) - 1n, LATEST_GREGORIAN_MILLISECONDS, LATEST_GREGORIAN_NANOSECONDS),
  ],
  [
    'ffffffff-ffff-6fff-8000-000000000000',
    present((1n << 60n) - 1n, LATEST_GREGORIAN_MILLISECONDS, LATEST_GREGORIAN_NANOSECONDS),
  ],
  ['00000000-0000-7000-8000-000000000000', present(0n, 0, 0n)],
  [
    'ffffffff-ffff-7000-8000-000000000000',
    present(
      (1n << 48n) - 1n,
      LATEST_UNIX_MILLISECONDS,
      BigInt(LATEST_UNIX_MILLISECONDS) * 1_000_000n,
    ),
  ],
];

/**
 * Every UUID of the edges, then random bits under each time-based version and the RFC's variant.
 * A tenth of the 60-bit range is before 1970, so the sample crosses it.
 */
function timed(): readonly Uuid[] {
  const next = seeded(9562);
  const uuids = EDGES.map(([text]) => parseUuid(text));
  for (const version of ['1', '6', '7']) {
    for (let i = 0; i < 1_000; i++) {
      let digits = '';
      for (let word = 0; word < 4; word++) {
        digits += next().toString(16).padStart(8, '0');
      }
      const variant = '89ab'.charAt(next() & 3);
      uuids.push(
        parseUuid(
          `${digits.slice(0, 8)}-${digits.slice(8, 12)}-${version}${digits.slice(13, 16)}-` +
            `${variant}${digits.slice(17, 20)}-${digits.slice(20)}`,
        ),
      );
    }
  }
  return uuids;
}

describe('the time a UUID carries', () => {
  it('the Gregorian start is the millisecond the time counts from', () => {
    expect(Date.parse('1582-10-15T00:00:00Z')).toBe(GREGORIAN_MILLISECONDS);
  });

  it('the latest Gregorian time is the largest sixty-bit count', () => {
    expect([
      afterGregorian((1n << 60n) - 1n),
      Date.parse('5236-03-31T21:21:00.684Z'),
      floorMilliseconds(LATEST_GREGORIAN_NANOSECONDS),
    ]).toEqual([
      LATEST_GREGORIAN_NANOSECONDS,
      LATEST_GREGORIAN_MILLISECONDS,
      LATEST_GREGORIAN_MILLISECONDS,
    ]);
  });

  it('the latest version 7 time is the largest forty-eight-bit count', () => {
    expect([Date.parse('+010889-08-02T05:31:50.655Z'), 2 ** 48 - 1]).toEqual([
      LATEST_UNIX_MILLISECONDS,
      LATEST_UNIX_MILLISECONDS,
    ]);
  });

  it('the Unix epoch is 141,427 days of intervals after the Gregorian start', () => {
    expect(UNIX_FIELD).toBe(141_427n * 864_000_000_000n);
  });

  it.each(EDGES)(
    '%s, at an edge of its range or beside an epoch, is read in all three forms',
    (text, expected) => {
      expect(formsOf(text)).toEqual(expected);
    },
  );

  it.each([
    ['00000001-0000-1000-8000-000000000000', 1n],
    ['80000000-0000-1000-8000-000000000000', 1n << 31n],
    ['00000000-0001-1000-8000-000000000000', 1n << 32n],
    ['00000000-8000-1000-8000-000000000000', 1n << 47n],
    ['00000000-0000-1001-8000-000000000000', 1n << 48n],
    ['00000000-0000-1800-8000-000000000000', 1n << 59n],
  ])(
    'version 1 holds the lowest bits first, then the middle, then the highest: %s',
    (text, intervals) => {
      const read = formsOf(text);
      expect([read.field, read.timestamp?.epochNanoseconds]).toEqual([
        intervals,
        afterGregorian(intervals),
      ]);
    },
  );

  it.each([
    ['00000000-0000-6001-8000-000000000000', 1n],
    ['00000000-0000-6800-8000-000000000000', 1n << 11n],
    ['00000000-0001-6000-8000-000000000000', 1n << 12n],
    ['00000001-0000-6000-8000-000000000000', 1n << 28n],
    ['80000000-0000-6000-8000-000000000000', 1n << 59n],
  ])('version 6 holds the highest bits first: %s', (text, intervals) => {
    const read = formsOf(text);
    expect([read.field, read.timestamp?.epochNanoseconds]).toEqual([
      intervals,
      afterGregorian(intervals),
    ]);
  });

  it.each([
    ['00000000-0001-7000-8000-000000000000', 1],
    ['00000001-0000-7000-8000-000000000000', 2 ** 16],
    ['80000000-0000-7000-8000-000000000000', 2 ** 47],
  ])('version 7 holds milliseconds in its first forty-eight bits: %s', (text, milliseconds) => {
    expect(formsOf(text)).toEqual(
      present(BigInt(milliseconds), milliseconds, BigInt(milliseconds) * 1_000_000n),
    );
  });

  it.each(['00000000-0000-1000-bfff-ffffffffffff', '00000000-0000-6000-bfff-ffffffffffff'])(
    'the clock sequence and node are no part of the Gregorian time: %s',
    (text) => {
      expect(formsOf(text)).toEqual(present(0n, GREGORIAN_MILLISECONDS, GREGORIAN_NANOSECONDS));
    },
  );

  it('the bits after the version 7 time are not read', () => {
    expect(formsOf('00000000-0000-7fff-bfff-ffffffffffff')).toEqual(present(0n, 0, 0n));
  });

  it.each(['8', '9', 'a', 'b'])('the variant digit %s, of the RFC, carries the time', (digit) => {
    expect(formsOf(`00000000-0000-7000-${digit}000-000000000000`)).toEqual(present(0n, 0, 0n));
  });

  it('the milliseconds are those of the nanoseconds, rounded towards the past', () => {
    const disagreeing = timed().filter((uuid) => {
      const timestamp = uuidTimestamp(uuid);
      const floored =
        timestamp === undefined ? undefined : floorMilliseconds(timestamp.epochNanoseconds);
      return (
        floored === undefined ||
        floored !== timestamp?.epochMilliseconds ||
        floored !== uuidEpochMilliseconds(uuid)
      );
    });
    expect(disagreeing).toEqual([]);
  });

  it('the field counts to the nanoseconds', () => {
    const disagreeing = timed().filter((uuid) => {
      const field = uuidTimestampField(uuid);
      const counted =
        field === undefined
          ? undefined
          : uuidVersion(uuid) === 7
            ? field * 1_000_000n
            : afterGregorian(field);
      return counted === undefined || counted !== uuidTimestamp(uuid)?.epochNanoseconds;
    });
    expect(disagreeing).toEqual([]);
  });

  it('the sample of random UUIDs holds times on both sides of 1970', () => {
    const before = timed().filter((uuid) => (uuidEpochMilliseconds(uuid) ?? 0) < 0).length;
    expect([before > 100, before < 3_000]).toEqual([true, true]);
  });

  it.each([0, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15])(
    'version %i carries no time',
    (version) => {
      expect(formsOf(`01234567-89ab-${version.toString(16)}def-8123-456789abcdef`)).toEqual(NONE);
    },
  );

  it.each(['0', '1', '2', '3', '4', '5', '6', '7', 'c', 'd', 'e', 'f'])(
    'the variant digit %s carries no time',
    (digit) => {
      expect(
        ['1', '6', '7'].map((version) =>
          formsOf(`01234567-89ab-${version}def-${digit}123-456789abcdef`),
        ),
      ).toEqual([NONE, NONE, NONE]);
    },
  );

  it('nil and max carry no time', () => {
    expect([forms(NIL_UUID), forms(MAX_UUID)]).toEqual([NONE, NONE]);
  });

  it('the time answered cannot be changed', () => {
    expect(Object.isFrozen(uuidTimestamp(parseUuid('00000000-0000-7000-8000-000000000000')))).toBe(
      true,
    );
  });
});
