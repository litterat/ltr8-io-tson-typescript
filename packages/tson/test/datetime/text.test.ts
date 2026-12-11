import { describe, expect, it } from 'vitest';
import {
  dateText,
  dateTimeText,
  DateTimeTextError,
  durationText,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  periodText,
  SpanTextError,
  timeText,
  type Duration,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
} from '../../src/datetime/index.js';
import {
  date,
  dateTime,
  duration,
  LONGEST,
  NANOS_PER_DAY,
  NANOS_PER_HOUR,
  NANOS_PER_MINUTE,
  NANOS_PER_SECOND,
  period,
  random,
  time,
} from './values.js';

const DATES: readonly (readonly [PlainDate, string])[] = [
  [date(2026, 1, 1), '2026-01-01'],
  [date(0, 1, 1), '0000-01-01'],
  [date(1, 2, 3), '0001-02-03'],
  [date(9999, 12, 31), '9999-12-31'],
];

const TIMES: readonly (readonly [OffsetTime, string])[] = [
  [time(10, 15, 0, 0, 0), '10:15:00Z'],
  [time(0, 0, 0, 0, 0), '00:00:00Z'],
  [time(10, 15, 0, 0, 330), '10:15:00+05:30'],
  [time(10, 15, 30, 0, -480), '10:15:30-08:00'],
  [time(10, 15, 30, 0, -1080), '10:15:30-18:00'],
  [time(10, 15, 30, 0, -1), '10:15:30-00:01'],
  [time(10, 15, 30, 0, 1200), '10:15:30+20:00'],
  [time(10, 15, 30, 0, -1439), '10:15:30-23:59'],
  [time(12, 0, 0, 500_000_000, 0), '12:00:00.5Z'],
  [time(12, 0, 0, 123_000_000, 0), '12:00:00.123Z'],
  [time(12, 0, 0, 123_400_000, 0), '12:00:00.1234Z'],
  [time(12, 0, 0, 123_456_000, 0), '12:00:00.123456Z'],
  [time(12, 0, 0, 123_456_789, 0), '12:00:00.123456789Z'],
  [time(12, 0, 0, 1, 0), '12:00:00.000000001Z'],
  [time(12, 0, 0, 10_000_000, 0), '12:00:00.01Z'],
  [time(23, 59, 59, 120_000_000, 330), '23:59:59.12+05:30'],
];

const DATE_TIMES: readonly (readonly [OffsetDateTime, string])[] = [
  [dateTime(2026, 1, 1, 0, 0, 0, 0, 0), '2026-01-01T00:00:00Z'],
  [dateTime(2026, 1, 1, 0, 0, 0, 0, -480), '2026-01-01T00:00:00-08:00'],
  [dateTime(2026, 6, 30, 12, 0, 0, 500_000_000, 330), '2026-06-30T12:00:00.5+05:30'],
  [dateTime(1, 1, 1, 9, 5, 7, 123_456_789, 0), '0001-01-01T09:05:07.123456789Z'],
  [dateTime(9999, 12, 31, 23, 59, 59, 999_999_999, 0), '9999-12-31T23:59:59.999999999Z'],
  [dateTime(0, 1, 1, 0, 0, 0, 0, 1200), '0000-01-01T00:00:00+20:00'],
];

const DURATIONS: readonly (readonly [bigint, string])[] = [
  [0n, 'PT0S'],
  [90n * NANOS_PER_MINUTE, 'PT1H30M'],
  [21n * NANOS_PER_DAY, 'PT504H'],
  [9n * NANOS_PER_DAY + NANOS_PER_HOUR, 'PT217H'],
  [3630n * NANOS_PER_SECOND, 'PT1H30S'],
  [61n * NANOS_PER_SECOND, 'PT1M1S'],
  [-NANOS_PER_HOUR, '-PT1H'],
  [500_000_000n, 'PT0.5S'],
  [-1_500_000_000n, '-PT1.5S'],
  [1n, 'PT0.000000001S'],
  [-10n, '-PT0.00000001S'],
  [10_120_000_000n, 'PT10.12S'],
  [100n * NANOS_PER_HOUR + 1n, 'PT100H0.000000001S'],
  [LONGEST, 'PT2562047H47M16.854775807S'],
  [-LONGEST, '-PT2562047H47M16.854775807S'],
];

const PERIODS: readonly (readonly [number, string])[] = [
  [0, 'P0M'],
  [12, 'P1Y'],
  [18, 'P1Y6M'],
  [6, 'P6M'],
  [-3, '-P3M'],
  [-18, '-P1Y6M'],
  [2_147_483_647, 'P178956970Y7M'],
  [-2_147_483_648, '-P178956970Y8M'],
];

describe('the text of a value', () => {
  it.each(DATES)('of the date %j is %s, which is read back to it', (value, text) => {
    expect(dateText(value)).toBe(text);
    expect(parseDate(text)).toEqual(value);
  });

  it.each(TIMES)('of the time %j is %s, which is read back to it', (value, text) => {
    expect(timeText(value)).toBe(text);
    expect(parseTime(text)).toEqual(value);
  });

  it.each(DATE_TIMES)('of the date-time %j is %s, which is read back to it', (value, text) => {
    expect(dateTimeText(value)).toBe(text);
    expect(parseDateTime(text)).toEqual(value);
  });

  it.each(DURATIONS)('of the duration of %d nanoseconds is %s', (nanoseconds, text) => {
    expect(durationText(duration(nanoseconds))).toBe(text);
    expect(parseDuration(text)).toEqual(duration(nanoseconds));
  });

  it.each(PERIODS)('of the period of %d months is %s', (months, text) => {
    expect(periodText(period(months))).toBe(text);
    expect(parsePeriod(text)).toEqual(period(months));
  });

  it('is the shortest spelling of a text read', () => {
    expect(timeText(parseTime('12:00:00.500z'))).toBe('12:00:00.5Z');
    expect(timeText(parseTime('12:00:00.000000000-00:00'))).toBe('12:00:00-00:00');
    expect(timeText(parseTime('12:00:00+00:00'))).toBe('12:00:00Z');
    expect(dateTimeText(parseDateTime('2026-01-01t20:00:00.10+00:00'))).toBe(
      '2026-01-01T20:00:00.1Z',
    );
    expect(durationText(parseDuration('P1DT1H'))).toBe('PT25H');
    expect(durationText(parseDuration('P2W'))).toBe('PT336H');
    expect(durationText(parseDuration('PT90M'))).toBe('PT1H30M');
    expect(durationText(parseDuration('-PT0.500S'))).toBe('-PT0.5S');
    expect(durationText(parseDuration('-PT0S'))).toBe('PT0S');
    expect(periodText(parsePeriod('P18M'))).toBe('P1Y6M');
    expect(periodText(parsePeriod('-P0Y0M'))).toBe('P0M');
  });

  it('keeps an offset beyond eighteen hours as it is written', () => {
    expect(timeText(parseTime('21:30:00+20:00'))).toBe('21:30:00+20:00');
    expect(dateTimeText(parseDateTime('2026-01-01t20:00:00+20:00'))).toBe(
      '2026-01-01T20:00:00+20:00',
    );
    expect(dateTimeText(parseDateTime('9999-12-31T23:00:00-20:00'))).toBe(
      '9999-12-31T23:00:00-20:00',
    );
  });

  it('is written from a value with more fields than its type has', () => {
    const moment = dateTime(2026, 6, 30, 12, 0, 0, 500_000_000, 330);
    expect(dateText(moment)).toBe('2026-06-30');
    expect(timeText(moment)).toBe('12:00:00.5+05:30');
  });
});

/** What `write` threw, which is the form's own refusal of a value: its class and its reason. */
function unwritten(write: () => string): { type: unknown; reason: unknown; message: string } {
  try {
    write();
  } catch (e) {
    if (e instanceof DateTimeTextError || e instanceof SpanTextError) {
      return { type: e.constructor, reason: e.reason, message: e.message };
    }
    // A value that is none of its type: no refusal of the form's, and so no reason.
    if (e instanceof RangeError) {
      return { type: e.constructor, reason: undefined, message: e.message };
    }
    throw e;
  }
  throw new Error('nothing was refused');
}

describe('a value whose fields hold what the form does not write', () => {
  it.each([
    [date(-1, 12, 31), 'date.year is -1, not an integer from 0 to 9999'],
    [date(10_000, 1, 1), 'date.year is 10000, not an integer from 0 to 9999'],
    [date(-5, 13, 40), 'date.year is -5, not an integer from 0 to 9999'],
  ])('refuses the date %j for its year', (value, message) => {
    expect(unwritten(() => dateText(value))).toEqual({
      type: DateTimeTextError,
      reason: 'YEAR',
      message,
    });
  });

  it.each([
    [time(12, 0, 0, 0, 0.5), 'time.offsetMinutes is 0.5, not an integer from -1439 to 1439'],
    [time(10, 0, 0, 0, 60.5), 'time.offsetMinutes is 60.5, not an integer from -1439 to 1439'],
    [
      time(12, 0, 0, 0, -3601 / 60),
      `time.offsetMinutes is ${String(-3601 / 60)}, not an integer from -1439 to 1439`,
    ],
  ])('the time %j, its offset no whole number of minutes, is no time', (value, message) => {
    // An offset is whole minutes, as RFC 3339's is: one that is not is out of its range, and
    // no value the form leaves unwritten.
    expect(unwritten(() => timeText(value))).toEqual({
      type: RangeError,
      reason: undefined,
      message,
    });
  });

  it('refuses a date-time for its year before the offset is judged', () => {
    expect(unwritten(() => dateTimeText(dateTime(10_000, 1, 1, 12, 0, 0, 0, 0.5))).reason).toBe(
      'YEAR',
    );
    expect(unwritten(() => dateTimeText(dateTime(-5, 1, 1, 12, 0, 0, 0, 0))).reason).toBe('YEAR');
    expect(unwritten(() => dateTimeText(dateTime(2026, 1, 31, 12, 0, 0, 0, 0.5)))).toMatchObject({
      type: RangeError,
      reason: undefined,
    });
  });

  it.each([LONGEST + 1n, -LONGEST - 1n, 400_000n * NANOS_PER_DAY, -(2n ** 63n)])(
    'refuses the duration of %d nanoseconds for its magnitude',
    (nanoseconds) => {
      expect(unwritten(() => durationText(duration(nanoseconds)))).toEqual({
        type: SpanTextError,
        reason: 'MAGNITUDE',
        message: `duration.nanoseconds is ${nanoseconds.toString()}, of a magnitude past 2^63 - 1`,
      });
    },
  );

  it.each([2_147_483_648, -2_147_483_649, 2 ** 53])(
    'refuses the period of %d months for their range',
    (months) => {
      expect(unwritten(() => periodText(period(months)))).toEqual({
        type: SpanTextError,
        reason: 'MONTHS_RANGE',
        message: `period.months is ${String(months)}, not an integer from -2147483648 to 2147483647`,
      });
    },
  );

  it('is a RangeError, with a name of its own and no index', () => {
    const year = (() => {
      try {
        return dateText(date(10_000, 1, 1));
      } catch (e) {
        return e;
      }
    })();
    expect(year).toBeInstanceOf(RangeError);
    expect((year as Error).name).toBe('DateTimeTextError');
    expect('index' in (year as object)).toBe(false);
    const magnitude = (() => {
      try {
        return durationText(duration(LONGEST + 1n));
      } catch (e) {
        return e;
      }
    })();
    expect(magnitude).toBeInstanceOf(RangeError);
    expect((magnitude as Error).name).toBe('SpanTextError');
    expect('index' in (magnitude as object)).toBe(false);
  });
});

/** What `write` threw, which is a plain `RangeError` and no refusal of the form's own. */
function notAValue(write: () => string): string {
  try {
    write();
  } catch (e) {
    if (e instanceof RangeError && e.constructor === RangeError) {
      return e.message;
    }
    throw e;
  }
  throw new Error('nothing was refused');
}

describe('a value that is none of its type', () => {
  it.each([
    [date(2026, 13, 1), 'date.month is 13, not an integer from 1 to 12'],
    [date(2026, 0, 1), 'date.month is 0, not an integer from 1 to 12'],
    [date(2023, 2, 29), 'date.day is 29, not an integer from 1 to 28'],
    [date(2026, 4, 31), 'date.day is 31, not an integer from 1 to 30'],
    [date(2026, 1, 1.5), 'date.day is 1.5, not an integer from 1 to 31'],
    [date(Number.NaN, 1, 1), 'date.year is NaN, not an integer from 0 to 9999'],
    [date(2026.5, 1, 1), 'date.year is 2026.5, not an integer from 0 to 9999'],
  ])('refuses the date %j', (value, message) => {
    expect(notAValue(() => dateText(value))).toBe(message);
  });

  it.each([
    [time(24, 0, 0, 0, 0), 'time.hour is 24, not an integer from 0 to 23'],
    [time(0, 60, 0, 0, 0), 'time.minute is 60, not an integer from 0 to 59'],
    [time(23, 59, 60, 0, 0), 'time.second is 60, not an integer from 0 to 59'],
    [
      { ...time(0, 0, 0, 0, 0), millisecond: 1000 },
      'time.millisecond is 1000, not an integer from 0 to 999',
    ],
    [
      { ...time(0, 0, 0, 0, 0), microsecond: -1 },
      'time.microsecond is -1, not an integer from 0 to 999',
    ],
    [
      { ...time(0, 0, 0, 0, 0), nanosecond: 500_000_000 },
      'time.nanosecond is 500000000, not an integer from 0 to 999',
    ],
    [time(10, 0, 0, 0, 1440), 'time.offsetMinutes is 1440, not an integer from -1439 to 1439'],
    [time(10, 0, 0, 0, 1439.5), 'time.offsetMinutes is 1439.5, not an integer from -1439 to 1439'],
    [time(10, 0, 0, 0, Number.NaN), 'time.offsetMinutes is NaN, not an integer from -1439 to 1439'],
    // An offset with seconds is the form's refusal only of a value that is otherwise a time.
    [time(24, 0, 0, 0, 0.5), 'time.hour is 24, not an integer from 0 to 23'],
    [
      { ...time(10, 0, 0, 0, 60), unknownOffset: true },
      'time.unknownOffset is set with offsetMinutes 60, where the unknown local offset, -00:00, is 0',
    ],
  ])('refuses the time %j', (value, message) => {
    expect(notAValue(() => timeText(value))).toBe(message);
  });

  it('refuses a date-time for its date before its time', () => {
    expect(notAValue(() => dateTimeText(dateTime(2026, 2, 30, 24, 0, 0, 0, 0)))).toBe(
      'dateTime.day is 30, not an integer from 1 to 28',
    );
    expect(notAValue(() => dateTimeText(dateTime(2026, 2, 30, 12, 0, 0, 0, 0.5)))).toBe(
      'dateTime.day is 30, not an integer from 1 to 28',
    );
    expect(notAValue(() => dateTimeText(dateTime(2026, 1, 1, 24, 0, 0, 0, 0)))).toBe(
      'dateTime.hour is 24, not an integer from 0 to 23',
    );
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses the period of %d months',
    (months) => {
      expect(notAValue(() => periodText(period(months)))).toBe(
        `period.months is ${String(months)}, not an integer from -2147483648 to 2147483647`,
      );
    },
  );

  it('is a TypeError where the value is not one by its types', () => {
    expect(() => dateText(null as unknown as PlainDate)).toThrow(
      new TypeError('date must be an object'),
    );
    expect(() => dateText('2026-01-01' as unknown as PlainDate)).toThrow(
      new TypeError('date must be an object'),
    );
    expect(() => dateText({ year: 2026, month: 1 } as unknown as PlainDate)).toThrow(
      new TypeError('date.day must be a number'),
    );
    expect(() => dateText({ year: '2026', month: 1, day: 1 } as unknown as PlainDate)).toThrow(
      new TypeError('date.year must be a number'),
    );
    expect(() => timeText(undefined as unknown as OffsetTime)).toThrow(
      new TypeError('time must be an object'),
    );
    expect(() =>
      timeText({ hour: 1, minute: 2, second: 3, offsetMinutes: 0 } as unknown as OffsetTime),
    ).toThrow(new TypeError('time.millisecond must be a number'));
    expect(() => dateTimeText(null as unknown as OffsetDateTime)).toThrow(
      new TypeError('dateTime must be an object'),
    );
    expect(() => dateTimeText(date(2026, 1, 1) as unknown as OffsetDateTime)).toThrow(
      new TypeError('dateTime.hour must be a number'),
    );
    expect(() => durationText(null as unknown as Duration)).toThrow(
      new TypeError('duration must be an object'),
    );
    expect(() => durationText({ nanoseconds: 1 } as unknown as Duration)).toThrow(
      new TypeError('duration.nanoseconds must be a bigint'),
    );
    expect(() => periodText(null as unknown as Period)).toThrow(
      new TypeError('period must be an object'),
    );
    expect(() => periodText({ months: 1n } as unknown as Period)).toThrow(
      new TypeError('period.months must be a number'),
    );
    expect(() =>
      timeText({ ...time(1, 2, 3, 0, 0), unknownOffset: 'yes' } as unknown as OffsetTime),
    ).toThrow(new TypeError('time.unknownOffset must be a boolean'));
  });
});

describe('a value in range', () => {
  const POWERS = [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1e9];
  const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  it('is read back from its text, whatever its fields', () => {
    const next = random(3339);
    const below = (n: number): number => Math.floor(next() * n);
    for (let n = 0; n < 20_000; n++) {
      const year = below(10_000);
      const month = 1 + below(12);
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      const length = month === 2 && leap ? 29 : (LENGTHS[month - 1] ?? 0);
      const day = 1 + below(length);
      const digits = below(10);
      const nano = below(POWERS[digits] ?? 0) * (POWERS[9 - digits] ?? 0);
      const offset = below(4) === 0 ? 0 : below(2 * 1439 + 1) - 1439;
      const aDate = date(year, month, day);
      const aTime = time(below(24), below(60), below(60), nano, offset);
      const aDateTime = { ...aDate, ...aTime };
      expect(parseDate(dateText(aDate))).toEqual(aDate);
      expect(parseTime(timeText(aTime))).toEqual(aTime);
      expect(parseDateTime(dateTimeText(aDateTime))).toEqual(aDateTime);
    }
  });

  it('is read back from its text, whatever the duration in the magnitude', () => {
    const next = random(1278);
    const below = (n: number): bigint => BigInt(Math.floor(next() * n));
    for (let n = 0; n < 20_000; n++) {
      let nanos: bigint;
      switch (n % 4) {
        case 0:
          nanos = (below(2 ** 31) << 32n) | below(2 ** 32);
          break;
        case 1:
          nanos = below(1_000_000_000_000);
          break;
        case 2:
          nanos = below(10_000_000) * NANOS_PER_SECOND;
          break;
        default:
          nanos = below(1_000_000) * 10n ** below(10);
      }
      const value = duration(next() < 0.5 ? -nanos : nanos);
      expect(parseDuration(durationText(value))).toEqual(value);
    }
  });

  it('is read back from its text, whatever the period of a 32-bit number of months', () => {
    const next = random(3339);
    for (let n = 0; n < 20_000; n++) {
      const months =
        n % 2 === 0
          ? Math.floor(next() * 2 ** 32) - 2 ** 31
          : (Math.floor(next() * 2_000_001) - 1_000_000) * 12 + Math.floor(next() * 2_001) - 1_000;
      const value = period(months);
      expect(parsePeriod(periodText(value))).toEqual(value);
    }
  });
});
