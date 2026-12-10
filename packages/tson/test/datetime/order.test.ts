import { describe, expect, it } from 'vitest';
import {
  compareDates,
  compareDateTimes,
  compareTimes,
  dateTimeInstant,
  parseDate,
  parseDateTime,
  parseTime,
  type OffsetDateTime,
  type OffsetTime,
  type PlainDate,
} from '../../src/datetime/index.js';
import { random } from './values.js';

describe('the order of dates', () => {
  it.each([
    ['2026-01-01', '2026-01-01', 0],
    ['2025-12-31', '2026-01-01', -1],
    ['2026-01-02', '2026-01-01', 1],
    ['2026-02-01', '2026-01-31', 1],
    ['0000-01-01', '9999-12-31', -1],
    ['1999-12-31', '2000-01-01', -1],
  ])('puts %s against %s as %i', (a, b, order) => {
    expect(compareDates(parseDate(a), parseDate(b))).toBe(order);
    expect(compareDates(parseDate(b), parseDate(a))).toBe(order === 0 ? 0 : -order);
  });
});

describe('the order of times', () => {
  it.each([
    ['10:00:00+01:00', '09:00:00Z', 0],
    ['12:00:00Z', '12:00:00-00:00', 0],
    ['09:00:00.000000001Z', '10:00:00+01:00', 1],
    ['08:59:59.999999999Z', '10:00:00+01:00', -1],
    // The offset carries a time across midnight either way.
    ['23:30:00-02:00', '02:00:00Z', -1],
    ['00:30:00-02:00', '02:00:00Z', 1],
    ['01:00:00+02:00', '22:00:00Z', 1],
    ['23:00:00+02:00', '22:00:00Z', -1],
    ['00:00:00+18:00', '06:00:00Z', 0],
    ['05:59:59-18:00', '23:59:59Z', 0],
    ['21:30:00+20:00', '01:30:00Z', 0],
    ['01:30:00-23:59', '01:29:00Z', 0],
    ['00:00:00Z', '23:59:59.999999999Z', -1],
  ])('puts %s against %s as %i', (a, b, order) => {
    expect(compareTimes(parseTime(a), parseTime(b))).toBe(order);
    expect(compareTimes(parseTime(b), parseTime(a))).toBe(order === 0 ? 0 : -order);
  });
});

describe('the order of date-times', () => {
  it.each([
    ['2026-01-01T01:00:00+01:00', '2026-01-01T00:00:00Z', 0],
    ['2025-12-31T14:00:00-10:00', '2026-01-01T00:00:00Z', 0],
    ['2025-12-31T14:00:00.1-10:00', '2026-01-01T00:00:00Z', 1],
    ['2025-12-31T23:59:59.999999999Z', '2026-01-01T01:00:00+01:00', -1],
    ['2026-01-01T20:00:00+20:00', '2026-01-01T00:00:00Z', 0],
    ['2025-12-31T00:02:00-23:59', '2026-01-01T00:01:00Z', 0],
    ['0000-01-01T00:00:00+20:00', '0000-01-01T00:00:00Z', -1],
    ['9999-12-31T23:00:00-20:00', '9999-12-31T23:59:59Z', 1],
    ['0000-01-01T00:00:00Z', '9999-12-31T23:59:59.999999999Z', -1],
    ['1969-12-31T23:59:59.5Z', '1970-01-01T00:00:00Z', -1],
  ])('puts %s against %s as %i', (a, b, order) => {
    expect(compareDateTimes(parseDateTime(a), parseDateTime(b))).toBe(order);
    expect(compareDateTimes(parseDateTime(b), parseDateTime(a))).toBe(order === 0 ? 0 : -order);
  });
});

describe('the instant of a date-time', () => {
  it.each([
    ['1970-01-01T00:00:00Z', 0, 0n],
    ['1970-01-01T00:00:00.000000001Z', 0, 1n],
    ['1970-01-01T00:00:00.001Z', 1, 1_000_000n],
    ['1970-01-01T01:00:00+01:00', 0, 0n],
    ['1969-12-31T23:59:59.5Z', -500, -500_000_000n],
    ['1969-12-31T23:59:59.999999999Z', -1, -1n],
    ['1969-12-31T23:59:59.9995Z', -1, -500_000n],
    ['2026-01-01T00:00:00Z', 1_767_225_600_000, 1_767_225_600_000_000_000n],
    ['2016-12-31T23:59:59Z', 1_483_228_799_000, 1_483_228_799_000_000_000n],
    ['2000-02-29T12:00:00.123456789+05:30', 951_805_800_123, 951_805_800_123_456_789n],
    ['0000-01-01T00:00:00Z', -62_167_219_200_000, -62_167_219_200_000_000_000n],
    ['0000-01-01T00:00:00+20:00', -62_167_291_200_000, -62_167_291_200_000_000_000n],
    ['9999-12-31T23:59:59.999999999Z', 253_402_300_799_999, 253_402_300_799_999_999_999n],
    ['9999-12-31T23:00:00-20:00', 253_402_369_200_000, 253_402_369_200_000_000_000n],
  ])('of %s is %d milliseconds and %d nanoseconds', (text, milliseconds, nanoseconds) => {
    const instant = dateTimeInstant(parseDateTime(text));
    expect(instant).toEqual({ epochMilliseconds: milliseconds, epochNanoseconds: nanoseconds });
    expect(Object.isFrozen(instant)).toBe(true);
  });

  it('is the one the host reads from the same text', () => {
    const next = random(9562);
    const below = (n: number): number => Math.floor(next() * n);
    const two = (n: number): string => String(n).padStart(2, '0');
    for (let n = 0; n < 5_000; n++) {
      // Years of four digits from 0100, which the host's own reading of the form admits as written.
      const year = 100 + below(9_900);
      const month = 1 + below(12);
      const day = 1 + below(28);
      const millis = below(1000);
      // Within fourteen hours, the widest offset in use, which every host reads.
      const offset = below(2 * 840 + 1) - 840;
      const magnitude = Math.abs(offset);
      const text =
        `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}` +
        `T${two(below(24))}:${two(below(60))}:${two(below(60))}.${String(millis).padStart(3, '0')}` +
        `${offset < 0 ? '-' : '+'}${two(Math.trunc(magnitude / 60))}:${two(magnitude % 60)}`;
      const instant = dateTimeInstant(parseDateTime(text));
      expect(instant.epochMilliseconds).toBe(Date.parse(text));
      expect(instant.epochNanoseconds).toBe(BigInt(Date.parse(text)) * 1_000_000n);
    }
  });
});

describe('a value given to be ordered', () => {
  it('is refused where it is not one of the type', () => {
    const aDate = parseDate('2026-01-01');
    const aTime = parseTime('12:00:00Z');
    const aDateTime = parseDateTime('2026-01-01T12:00:00Z');
    expect(() => compareDates(null as unknown as PlainDate, aDate)).toThrow(
      new TypeError('a must be an object'),
    );
    expect(() => compareDates(aDate, { year: 2026, month: 1 } as unknown as PlainDate)).toThrow(
      new TypeError('b.day must be a number'),
    );
    expect(() => compareDates(aDate, { year: 2026, month: 2, day: 29 })).toThrow(
      new RangeError('b.day is 29, not an integer from 1 to 28'),
    );
    expect(() => compareTimes(undefined as unknown as OffsetTime, aTime)).toThrow(
      new TypeError('a must be an object'),
    );
    expect(() => compareTimes(aTime, { ...aTime, offsetMinutes: 1440 })).toThrow(
      new RangeError('b.offsetMinutes is 1440, not an integer from -1439 to 1439'),
    );
    expect(() => compareDateTimes(aDate as OffsetDateTime, aDateTime)).toThrow(
      new TypeError('a.hour must be a number'),
    );
    expect(() => compareDateTimes(aDateTime, { ...aDateTime, month: 13 })).toThrow(
      new RangeError('b.month is 13, not an integer from 1 to 12'),
    );
    expect(() => dateTimeInstant(null as unknown as OffsetDateTime)).toThrow(
      new TypeError('dateTime must be an object'),
    );
    expect(() => dateTimeInstant({ ...aDateTime, nanosecond: 1000 })).toThrow(
      new RangeError('dateTime.nanosecond is 1000, not an integer from 0 to 999'),
    );
  });
});
