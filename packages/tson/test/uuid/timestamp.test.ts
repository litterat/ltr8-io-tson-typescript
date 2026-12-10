import { describe, expect, it } from 'vitest';
import {
  MAX_UUID,
  NIL_UUID,
  parseUuid,
  uuidTimestamp,
  type UuidTimestamp,
} from '../../src/uuid/index.js';

/**
 * `uuidTimestamp` reads each time-based layout from its own bits, at both ends of its range, and
 * is `undefined` for every other version and for every other variant.
 */

/** 1582-10-15T00:00:00Z in milliseconds from 1970, where the time of versions 1 and 6 counts from. */
const GREGORIAN_MILLISECONDS = -12_219_292_800_000;

function timestamp(text: string): UuidTimestamp | undefined {
  return uuidTimestamp(parseUuid(text));
}

/** The instant `nanoseconds` after the whole millisecond `milliseconds`. */
function at(milliseconds: number, nanoseconds = 0n): UuidTimestamp {
  return {
    epochMilliseconds: milliseconds,
    epochNanoseconds: BigInt(milliseconds) * 1_000_000n + nanoseconds,
  };
}

/** `intervals` of 100 nanoseconds after the Gregorian start: 10,000 of them are a millisecond. */
function afterGregorian(intervals: bigint): UuidTimestamp {
  return at(GREGORIAN_MILLISECONDS + Number(intervals / 10_000n), (intervals % 10_000n) * 100n);
}

/** 2^60 - 1 intervals after the Gregorian start, to the 100 nanoseconds. */
const LATEST_GREGORIAN = at(Date.parse('5236-03-31T21:21:00.684Z'), 697_500n);
/** 2^48 - 1 milliseconds after 1970. */
const LATEST_UNIX = at(Date.parse('+010889-08-02T05:31:50.655Z'));

describe('uuidTimestamp', () => {
  it('the Gregorian start is the millisecond the time counts from', () => {
    expect(Date.parse('1582-10-15T00:00:00Z')).toBe(GREGORIAN_MILLISECONDS);
  });

  it('the latest Gregorian time is the largest sixty-bit count', () => {
    expect(afterGregorian((1n << 60n) - 1n)).toEqual(LATEST_GREGORIAN);
  });

  it('the latest version 7 time is the largest forty-eight-bit count', () => {
    expect(LATEST_UNIX.epochMilliseconds).toBe(2 ** 48 - 1);
  });

  it('version 1 counts from the Gregorian start', () => {
    expect(timestamp('00000000-0000-1000-8000-000000000000')).toEqual(at(GREGORIAN_MILLISECONDS));
  });

  it('version 1 holds the largest count', () => {
    expect(timestamp('ffffffff-ffff-1fff-8000-000000000000')).toEqual(LATEST_GREGORIAN);
  });

  it('version 6 counts from the Gregorian start', () => {
    expect(timestamp('00000000-0000-6000-8000-000000000000')).toEqual(at(GREGORIAN_MILLISECONDS));
  });

  it('version 6 holds the largest count', () => {
    expect(timestamp('ffffffff-ffff-6fff-8000-000000000000')).toEqual(LATEST_GREGORIAN);
  });

  it('version 7 counts from 1970', () => {
    expect(timestamp('00000000-0000-7000-8000-000000000000')).toEqual(at(0));
  });

  it('version 7 holds the largest count', () => {
    expect(timestamp('ffffffff-ffff-7000-8000-000000000000')).toEqual(LATEST_UNIX);
  });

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
      expect(timestamp(text)).toEqual(afterGregorian(intervals));
    },
  );

  it.each([
    ['00000000-0000-6001-8000-000000000000', 1n],
    ['00000000-0000-6800-8000-000000000000', 1n << 11n],
    ['00000000-0001-6000-8000-000000000000', 1n << 12n],
    ['00000001-0000-6000-8000-000000000000', 1n << 28n],
    ['80000000-0000-6000-8000-000000000000', 1n << 59n],
  ])('version 6 holds the highest bits first: %s', (text, intervals) => {
    expect(timestamp(text)).toEqual(afterGregorian(intervals));
  });

  it.each([
    ['00000000-0001-7000-8000-000000000000', 1],
    ['00000001-0000-7000-8000-000000000000', 2 ** 16],
    ['80000000-0000-7000-8000-000000000000', 2 ** 47],
  ])('version 7 holds milliseconds in its first forty-eight bits: %s', (text, milliseconds) => {
    expect(timestamp(text)).toEqual(at(milliseconds));
  });

  it('the milliseconds of a time before 1970 are rounded towards the past', () => {
    // One interval after the Gregorian start, and one interval before 1970: each is part of the
    // way through a millisecond, which is the millisecond answered.
    const beforeUnix = 122_192_928_000_000_000n - 1n;
    const text = beforeUnix.toString(16).padStart(15, '0');
    const versionSix = `${text.slice(0, 8)}-${text.slice(8, 12)}-6${text.slice(12)}-8000-000000000000`;
    expect([timestamp('00000001-0000-1000-8000-000000000000'), timestamp(versionSix)]).toEqual([
      { epochMilliseconds: GREGORIAN_MILLISECONDS, epochNanoseconds: -12_219_292_799_999_999_900n },
      { epochMilliseconds: -1, epochNanoseconds: -100n },
    ]);
  });

  it.each(['00000000-0000-1000-bfff-ffffffffffff', '00000000-0000-6000-bfff-ffffffffffff'])(
    'the clock sequence and node are no part of the Gregorian time: %s',
    (text) => {
      expect(timestamp(text)).toEqual(at(GREGORIAN_MILLISECONDS));
    },
  );

  it('the bits after the version 7 time are not read', () => {
    expect(timestamp('00000000-0000-7fff-bfff-ffffffffffff')).toEqual(at(0));
  });

  it.each(['8', '9', 'a', 'b'])('the variant digit %s, of the RFC, carries the time', (digit) => {
    expect(timestamp(`00000000-0000-7000-${digit}000-000000000000`)).toEqual(at(0));
  });

  it.each([0, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15])(
    'version %i carries no time',
    (version) => {
      expect(
        timestamp(`01234567-89ab-${version.toString(16)}def-8123-456789abcdef`),
      ).toBeUndefined();
    },
  );

  it.each(['0', '1', '2', '3', '4', '5', '6', '7', 'c', 'd', 'e', 'f'])(
    'the variant digit %s carries no time',
    (digit) => {
      expect(
        ['1', '6', '7'].map((version) =>
          timestamp(`01234567-89ab-${version}def-${digit}123-456789abcdef`),
        ),
      ).toEqual([undefined, undefined, undefined]);
    },
  );

  it('nil and max carry no time', () => {
    expect([uuidTimestamp(NIL_UUID), uuidTimestamp(MAX_UUID)]).toEqual([undefined, undefined]);
  });

  it('the time answered cannot be changed', () => {
    expect(Object.isFrozen(timestamp('00000000-0000-7000-8000-000000000000'))).toBe(true);
  });
});
