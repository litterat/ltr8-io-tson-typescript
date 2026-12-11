import { describe, expect, it } from 'vitest';
import {
  compareDateTimes,
  compareTimes,
  dateTimeInstant,
  dateTimeParser,
  dateTimeText,
  parseDateTime,
  parseTime,
  timeParser,
  timeText,
  tryParseTime,
} from '../../src/datetime/index.js';
import { dateTime, time } from './values.js';

/** RFC 3339 section 4.3: `-00:00` is UTC with the local offset unknown. */
describe('the unknown local offset, -00:00', () => {
  it('reads to an offset of zero that says it is unknown', () => {
    expect(parseTime('21:30:00-00:00')).toEqual({ ...time(21, 30, 0, 0, 0), unknownOffset: true });
    expect(tryParseTime('21:30:00-00:00')).toEqual({
      ...time(21, 30, 0, 0, 0),
      unknownOffset: true,
    });
    expect(parseDateTime('2026-12-31t21:30:00.5-00:00')).toEqual({
      ...dateTime(2026, 12, 31, 21, 30, 0, 500_000_000, 0),
      unknownOffset: true,
    });
    expect(Object.is(parseTime('21:30:00-00:00').offsetMinutes, 0)).toBe(true);
    expect(Object.isFrozen(parseTime('21:30:00-00:00'))).toBe(true);
  });

  it('is said of no other offset, a known zero among them', () => {
    for (const text of ['21:30:00Z', '21:30:00z', '21:30:00+00:00', '21:30:00-00:01']) {
      expect('unknownOffset' in parseTime(text)).toBe(false);
    }
    expect(parseTime('21:30:00+00:00')).toEqual(time(21, 30, 0, 0, 0));
  });

  it('is written back as -00:00, and a known zero as Z', () => {
    expect(timeText(parseTime('21:30:00-00:00'))).toBe('21:30:00-00:00');
    expect(dateTimeText(parseDateTime('2026-12-31T21:30:00-00:00'))).toBe(
      '2026-12-31T21:30:00-00:00',
    );
    expect(timeText({ ...time(21, 30, 0, 0, 0), unknownOffset: true })).toBe('21:30:00-00:00');
    expect(timeText({ ...time(21, 30, 0, 0, 0), unknownOffset: false })).toBe('21:30:00Z');
    expect(timeText(time(21, 30, 0, 0, 0))).toBe('21:30:00Z');
  });

  it('is the same time of day and the same instant as Z', () => {
    expect(compareTimes(parseTime('21:30:00-00:00'), parseTime('21:30:00Z'))).toBe(0);
    const unknown = parseDateTime('2026-12-31T21:30:00-00:00');
    const utc = parseDateTime('2026-12-31T21:30:00Z');
    expect(compareDateTimes(unknown, utc)).toBe(0);
    expect(dateTimeInstant(unknown)).toEqual(dateTimeInstant(utc));
  });

  it('is kept by a bound a parser holds, and judged as Z is', () => {
    const times = timeParser({ min: parseTime('21:30:00-00:00') });
    expect(times.options.min).toEqual({ ...time(21, 30, 0, 0, 0), unknownOffset: true });
    expect(times.isValid('21:30:00Z')).toBe(true);
    expect(times.isValid('21:29:59-00:00')).toBe(false);
    const known = timeParser({ min: { ...time(21, 30, 0, 0, 0), unknownOffset: false } });
    expect(known.options.min).toEqual(time(21, 30, 0, 0, 0));
    const dateTimes = dateTimeParser({ max: parseDateTime('2026-01-01T00:00:00-00:00') });
    expect(dateTimes.options.max).toEqual({
      ...dateTime(2026, 1, 1, 0, 0, 0, 0, 0),
      unknownOffset: true,
    });
    expect(dateTimes.parse('2026-01-01T00:00:00-00:00').unknownOffset).toBe(true);
  });

  it('is of an offset of zero alone', () => {
    expect(() => timeText({ ...time(21, 30, 0, 0, 60), unknownOffset: true })).toThrow(RangeError);
    expect(() =>
      compareTimes({ ...time(21, 30, 0, 0, -60), unknownOffset: true }, time(0, 0, 0, 0, 0)),
    ).toThrow(RangeError);
    expect(() => timeParser({ min: { ...time(21, 30, 0, 0, 60), unknownOffset: true } })).toThrow(
      RangeError,
    );
  });
});
