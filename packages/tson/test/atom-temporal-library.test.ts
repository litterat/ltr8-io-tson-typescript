import { describe, expect, it } from 'vitest';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../src/core/errors.js';
import type { AtomToken } from '../src/atom/contract.js';
import { createDateParser } from '../src/atom/temporal/date.js';
import { createDateTimeParser } from '../src/atom/temporal/datetime.js';
import { createDurationParser } from '../src/atom/temporal/duration.js';
import {
  compareDateTimeValues,
  epochSeconds,
  readDate,
  readDateTime,
  readDurationNanoseconds,
  readPeriodMonths,
  readTime,
  writeDurationNanoseconds,
  writePeriodMonths,
} from '../src/atom/temporal/host.js';
import { createPeriodParser } from '../src/atom/temporal/period.js';
import { createTimeParser } from '../src/atom/temporal/time.js';
import type { PlainDateTime, PlainTime } from '../src/value/types.js';

// The temporal atoms read and write through the datetime library (`src/datetime`). These are the
// answers that are this processor's and not the library's, each a step of `atom/temporal/host.ts`,
// what the atoms take from the library as it gives it, and what an atom does with a refusal of
// the library's.

const token = (text: string): AtomToken => ({ text, form: 'single-line' });

const utc = (hour: number, minute = 0, second = 0): PlainTime => ({
  hour,
  minute,
  second,
  nanosecond: 0,
  offset: { totalMinutes: 0 },
});

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (e) {
    return e;
  }
  throw new Error('nothing was thrown');
}

describe('§5.4 an offset is read as written, to ±23:59', () => {
  const time = createTimeParser('time', { kind: 'time_type' });
  const datetime = createDateTimeParser('datetime', { kind: 'datetime_type' });

  it.each([
    ['10:15:30+18:01', 1081],
    ['10:15:30-18:01', -1081],
    ['10:15:30+19:00', 1140],
    ['10:15:30-23:59', -1439],
    ['10:15:30+23:59', 1439],
  ])('the time %s is read at an offset of %d minutes, and written as it was', (text, minutes) => {
    expect(time.read(token(text)).offset).toEqual({ totalMinutes: minutes });
    expect(readTime(text)?.offset).toEqual({ totalMinutes: minutes });
    expect(time.write(time.read(token(text)))).toBe(text);
  });

  it.each([
    ['2026-01-01T10:15:30+18:01', 1081],
    ['2026-01-01T10:15:30-20:00', -1200],
  ])('the datetime %s is read at an offset of %d minutes', (text, minutes) => {
    expect(datetime.read(token(text)).time.offset).toEqual({ totalMinutes: minutes });
    expect(readDateTime(text)?.time.offset).toEqual({ totalMinutes: minutes });
    expect(datetime.write(datetime.read(token(text)))).toBe(text);
  });

  it('is the instant it names, which a bound judges', () => {
    const bounded = createTimeParser('time', {
      kind: 'time_type',
      max: { time: { hour: 2, minute: 0, second: 0, nanosecond: 0 }, offsetSeconds: 0 },
    });
    // 21:30+20:00 is 01:30Z, and 23:00+20:00 is 03:00Z.
    expect(bounded.read(token('21:30:00+20:00')).offset).toEqual({ totalMinutes: 1200 });
    expect(() => bounded.read(token('23:00:00+20:00'))).toThrow(TsonAtomValidationError);
    expect(
      compareDateTimeValues(
        datetime.read(token('2025-12-31T00:01:00-23:59')),
        datetime.read(token('2026-01-01T00:00:00Z')),
      ),
    ).toBe(0);
  });

  it('an offset of a day or more is no offset, read or written', () => {
    for (const text of ['10:15:30+24:00', '10:15:30-24:00', '10:15:30+23:60']) {
      expect(() => time.read(token(text))).toThrow(TsonAtomParseError);
      expect(readTime(text)).toBeUndefined();
    }
    const wide: PlainTime = { ...utc(10), offset: { totalMinutes: 1440 } };
    expect(() => time.write(wide)).toThrow(RangeError);
    expect(() => datetime.write({ date: { year: 2026, month: 1, day: 1 }, time: wide })).toThrow(
      RangeError,
    );
    expect(time.write({ ...utc(10), offset: { totalMinutes: -1439 } })).toBe('10:00:00-23:59');
  });
});

describe('§5.4 a host value read', () => {
  it('has an offset of zero, and never negative zero, for -00:00', () => {
    const time = createTimeParser('time', { kind: 'time_type' }).read(token('12:00:00-00:00'));
    expect(Object.is(time.offset.totalMinutes, 0)).toBe(true);
    const datetime = createDateTimeParser('datetime', { kind: 'datetime_type' }).read(
      token('2026-01-01T12:00:00-00:00'),
    );
    expect(Object.is(datetime.time.offset.totalMinutes, 0)).toBe(true);
  });

  it('is the value Z reads to for -00:00, which the library tells from it, and is written Z', () => {
    const time = createTimeParser('time', { kind: 'time_type' });
    expect(time.read(token('12:00:00-00:00'))).toEqual(time.read(token('12:00:00Z')));
    expect(time.write(time.read(token('12:00:00-00:00')))).toBe('12:00:00Z');
    const datetime = createDateTimeParser('datetime', { kind: 'datetime_type' });
    expect(datetime.read(token('2026-01-01T12:00:00-00:00'))).toEqual(
      datetime.read(token('2026-01-01T12:00:00Z')),
    );
    expect(datetime.write(datetime.read(token('2026-01-01T12:00:00-00:00')))).toBe(
      '2026-01-01T12:00:00Z',
    );
    expect(readTime('12:00:00-00:00')).toEqual(readTime('12:00:00Z'));
  });

  it('is a fresh object, not frozen', () => {
    const date = createDateParser('date', { kind: 'date_type' }).read(token('2026-01-31'));
    const time = createTimeParser('time', { kind: 'time_type' }).read(token('12:00:00Z'));
    const datetime = createDateTimeParser('datetime', { kind: 'datetime_type' }).read(
      token('2026-01-31T12:00:00Z'),
    );
    const duration = createDurationParser('duration', { kind: 'duration_type' }).read(
      token('PT1S'),
    );
    for (const value of [date, time, time.offset, datetime, datetime.date, datetime.time]) {
      expect(Object.isFrozen(value)).toBe(false);
    }
    expect(Object.isFrozen(duration)).toBe(false);
    expect(readDate('2026-01-31')).toEqual({ year: 2026, month: 1, day: 31 });
    expect(Object.isFrozen(readDate('2026-01-31'))).toBe(false);
  });

  it('carries the fraction of a second as one count of nanoseconds', () => {
    expect(readTime('12:00:00.123456789+05:30')).toEqual({
      hour: 12,
      minute: 0,
      second: 0,
      nanosecond: 123_456_789,
      offset: { totalMinutes: 330 },
    });
    expect(readDateTime('2026-01-31T12:00:00.000000001Z')).toEqual({
      date: { year: 2026, month: 1, day: 31 },
      time: { hour: 12, minute: 0, second: 0, nanosecond: 1, offset: { totalMinutes: 0 } },
    });
  });
});

describe('§5.4 a host value that is none of its atom is not written', () => {
  it('a date', () => {
    const date = createDateParser('date', { kind: 'date_type' });
    expect(() => date.write({ year: 10_000, month: 1, day: 1 })).toThrow(RangeError);
    expect(() => date.write({ year: 2023, month: 2, day: 29 })).toThrow(RangeError);
    expect(date.write({ year: 9999, month: 12, day: 31 })).toBe('9999-12-31');
  });

  it('a time and a datetime', () => {
    const time = createTimeParser('time', { kind: 'time_type' });
    const datetime = createDateTimeParser('datetime', { kind: 'datetime_type' });
    expect(() => time.write(utc(23, 59, 60))).toThrow(RangeError);
    expect(() => time.write(utc(24))).toThrow(RangeError);
    expect(() => time.write({ ...utc(12), nanosecond: 1_000_000_000 })).toThrow(
      new RangeError('nanosecond is 1000000000, not an integer from 0 to 999999999'),
    );
    expect(() => datetime.write({ date: { year: 2026, month: 13, day: 1 }, time: utc(0) })).toThrow(
      RangeError,
    );
    expect(time.write({ ...utc(12), nanosecond: 999_999_999 })).toBe('12:00:00.999999999Z');
  });

  it('a duration past the magnitude', () => {
    const duration = createDurationParser('duration', { kind: 'duration_type' });
    expect(() => duration.write({ nanoseconds: 2n ** 63n })).toThrow(RangeError);
    expect(() => writeDurationNanoseconds(-(2n ** 63n))).toThrow(RangeError);
    expect(duration.write({ nanoseconds: 2n ** 63n - 1n })).toBe('PT2562047H47M16.854775807S');
  });
});

describe('§5.4 a T with no component after it', () => {
  const duration = createDurationParser('duration', { kind: 'duration_type' });

  it.each(['P1DT', 'P0DT', '-P1DT', 'P106751DT'])('the duration %s is not of the atom', (text) => {
    expect(() => duration.read(token(text))).toThrow(TsonAtomParseError);
    expect(readDurationNanoseconds(text)).toBeUndefined();
  });

  it('is a parse error and not a magnitude refused, whatever the days', () => {
    expect(() => duration.read(token('P400000DT'))).toThrow(TsonAtomParseError);
    expect(() => duration.read(token('P400000D'))).toThrow(TsonAtomValidationError);
  });

  it('is a parse error and not a facet refused, whatever the facets', () => {
    const bounded = createDurationParser('duration', {
      kind: 'duration_type',
      max: 3_600_000_000_000n,
    });
    expect(() => bounded.read(token('P1DT'))).toThrow(TsonAtomParseError);
    expect(() => bounded.read(token('P1D'))).toThrow(TsonAtomValidationError);
  });

  it('a day with a component after its T is read', () => {
    expect(duration.read(token('P1DT1H'))).toEqual({ nanoseconds: 90_000_000_000_000n });
    expect(readDurationNanoseconds('P1DT0S')).toBe(86_400_000_000_000n);
  });
});

describe('§5.4 a duration the library refuses', () => {
  const duration = createDurationParser('duration', { kind: 'duration_type' });

  it('is a parse error where it is not of the form', () => {
    for (const text of ['PT', '-PT', 'P1WT', 'P1M', 'PT1.5H', 'PT0.1234567890S']) {
      expect(() => duration.read(token(text))).toThrow(TsonAtomParseError);
    }
  });

  it('is a validation error where it is of the form and past the magnitude', () => {
    for (const text of ['P106752D', '-P106752D', 'PT9223372036.854775808S', 'P15251W']) {
      expect(() => duration.read(token(text))).toThrow(TsonAtomValidationError);
      expect(readDurationNanoseconds(text)).toBeUndefined();
    }
    expect(readDurationNanoseconds('PT9223372036.854775807S')).toBe(2n ** 63n - 1n);
  });

  it('is judged on the grid, then by its bounds, then by its step', () => {
    const all = createDurationParser('duration', {
      kind: 'duration_type',
      min: 3_600_000_000_000n,
      fractionDigits: 0n,
      multipleOf: 900_000_000_000n,
    });
    const refusal = (text: string): string =>
      (thrownBy(() => all.read(token(text))) as TsonAtomValidationError).expected;
    expect(refusal('PT1M0.5S')).toBe('on the fraction-digits-0 grid');
    expect(refusal('PT1M')).toBe('>= PT1H');
    expect(refusal('PT61M')).toBe('a multiple of PT15M');
    expect(all.read(token('PT75M'))).toEqual({ nanoseconds: 4_500_000_000_000n });
  });
});

describe('§5.4 a period is a signed 32-bit number of months', () => {
  const period = createPeriodParser('period');

  it.each([
    ['P2147483647M', 2_147_483_647n],
    ['-P2147483648M', -2_147_483_648n],
    ['P178956970Y7M', 2_147_483_647n],
    ['-P178956970Y8M', -2_147_483_648n],
    ['P00000000000000000000002147483647M', 2_147_483_647n],
    ['P0M', 0n],
  ])('%s is read as %d months', (text, months) => {
    expect(period.read(token(text))).toEqual({ months });
    expect(readPeriodMonths(text)).toBe(months);
  });

  it.each([
    'P2147483648M',
    '-P2147483649M',
    'P178956970Y8M',
    'P178956971Y',
    '-P178956971Y',
    'P99999999999999999999Y',
    'P1Y99999999999999999999M',
    'P00000000000000000000004294967296M',
  ])('%s is of the form and outside the range: a validation error', (text) => {
    const refused = thrownBy(() => period.read(token(text)));
    expect(refused).toBeInstanceOf(TsonAtomValidationError);
    // The end of the range the text is past, by its sign, as the reference's PeriodRangeTest.
    expect((refused as TsonAtomValidationError).expected).toBe(
      text.startsWith('-') ? '>= -P2147483648M' : '<= P2147483647M',
    );
    expect(readPeriodMonths(text)).toBeUndefined();
  });

  it.each([
    [2_147_483_647n, 'P178956970Y7M'],
    [-2_147_483_648n, '-P178956970Y8M'],
    [18n, 'P1Y6M'],
    [0n, 'P0M'],
  ])('%d months are written as %s, which reads back', (months, text) => {
    expect(period.write({ months })).toBe(text);
    expect(writePeriodMonths(months)).toBe(text);
    expect(period.read(token(text))).toEqual({ months });
  });

  it.each([2_147_483_648n, -2_147_483_649n, 2n ** 53n + 1n, -(2n ** 80n)])(
    '%d months are no period and are not written',
    (months) => {
      expect(() => period.write({ months })).toThrow(RangeError);
      expect(() => writePeriodMonths(months)).toThrow(RangeError);
    },
  );

  it('is judged by the range before a bound, and by bounds and a step within it', () => {
    const bounded = createPeriodParser('period', {
      kind: 'period_type',
      max: 2_000_000_000n,
      multipleOf: 3n,
    });
    expect(bounded.read(token('P1999999998M'))).toEqual({ months: 1_999_999_998n });
    const expected = (text: string): string =>
      (thrownBy(() => bounded.read(token(text))) as TsonAtomValidationError).expected;
    expect(expected('P166666667Y')).toBe('<= P166666666Y8M');
    expect(expected('P1999999999M')).toBe('a multiple of P3M');
    expect(expected('P2147483648M')).toBe('<= P2147483647M');
  });

  it('is a parse error where it is not of the form, whatever its digits', () => {
    for (const text of ['P99999999999999999999', 'P99999999999999999999D', 'P1M99999999999Y']) {
      expect(() => period.read(token(text))).toThrow(TsonAtomParseError);
      expect(readPeriodMonths(text)).toBeUndefined();
    }
  });
});

describe('§5.7 facets that admit no value are refused before a reader is built', () => {
  const noon = { time: { hour: 12, minute: 0, second: 0, nanosecond: 0 }, offsetSeconds: 0 };
  const one = { time: { hour: 1, minute: 0, second: 0, nanosecond: 0 }, offsetSeconds: 0 };

  it.each([
    [
      'a date range that is empty',
      () =>
        createDateParser('date', {
          kind: 'date_type',
          min: { year: 2026, month: 1, day: 2 },
          max: { year: 2026, month: 1, day: 1 },
        }),
    ],
    [
      'a time range that is empty in UTC',
      () => createTimeParser('time', { kind: 'time_type', min: noon, max: one }),
    ],
    [
      'fraction_digits past nine',
      () => createTimeParser('time', { kind: 'time_type', fractionDigits: 10n }),
    ],
    [
      'a time bound whose offset is not whole minutes',
      () => createTimeParser('time', { kind: 'time_type', min: { ...noon, offsetSeconds: 30 } }),
    ],
    [
      'a datetime bound that is no datetime',
      () =>
        createDateTimeParser('datetime', {
          kind: 'datetime_type',
          max: { date: { year: 2026, month: 2, day: 30 }, ...noon },
        }),
    ],
    [
      'a duration step of zero',
      () => createDurationParser('duration', { kind: 'duration_type', multipleOf: 0n }),
    ],
    [
      'a duration bound past the magnitude',
      () => createDurationParser('duration', { kind: 'duration_type', max: 2n ** 63n }),
    ],
  ])('%s is an invariant broken, not a parser', (_label, build) => {
    const thrown = thrownBy(build);
    expect(thrown).toBeInstanceOf(TsonInternalError);
    expect((thrown as TsonInternalError).message).toContain(
      'reached a reader without its coherence check',
    );
  });
});

describe('§5.4 a datetime is its instant', () => {
  const at = (text: string): PlainDateTime => {
    const value = readDateTime(text);
    if (value === undefined) throw new Error(`${text} is no datetime`);
    return value;
  };

  it('orders two spellings of one instant as the same', () => {
    expect(compareDateTimeValues(at('2026-01-01T10:00:00+01:00'), at('2026-01-01T09:00:00Z'))).toBe(
      0,
    );
    expect(
      compareDateTimeValues(at('2025-12-31T23:59:59.999999999Z'), at('2026-01-01T00:00:00Z')),
    ).toBe(-1);
    expect(compareDateTimeValues(at('2026-01-01T00:00:00-18:00'), at('2026-01-01T17:59:59Z'))).toBe(
      1,
    );
  });

  it('answers NaN for a value that is no datetime, and throws nothing', () => {
    const good = at('2026-01-01T00:00:00Z');
    const none: readonly unknown[] = [
      { date: { year: 2026, month: 2, day: 30 }, time: good.time },
      { date: good.date, time: { ...good.time, second: 60 } },
      { date: good.date, time: { ...good.time, nanosecond: 1_000_000_000 } },
      { date: 'tuesday', time: good.time },
      { date: good.date, time: '12:00:00Z' },
      { date: good.date, time: { hour: 12, minute: 0 } },
    ];
    for (const value of none) {
      expect(compareDateTimeValues(value as PlainDateTime, good)).toBeNaN();
      expect(compareDateTimeValues(good, value as PlainDateTime)).toBeNaN();
      expect(epochSeconds(value as PlainDateTime)).toBeNaN();
    }
  });

  it('counts whole seconds from 1970, the same for two spellings', () => {
    expect(epochSeconds(at('1970-01-01T00:00:00Z'))).toBe(0);
    expect(epochSeconds(at('1969-12-31T23:59:59.5Z'))).toBe(-1);
    expect(epochSeconds(at('2026-01-01T00:00:00.999Z'))).toBe(1_767_225_600);
    expect(epochSeconds(at('2026-01-01T05:30:00+05:30'))).toBe(1_767_225_600);
    expect(epochSeconds(at('0000-01-01T00:00:00Z'))).toBe(-62_167_219_200);
  });
});
