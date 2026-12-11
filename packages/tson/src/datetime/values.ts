/**
 * A calendar date in the proleptic Gregorian calendar, with no time of day and no offset: what
 * RFC 3339's `full-date` names. The fields are `Temporal.PlainDate`'s, with its meanings, so
 * `Temporal.PlainDate.from(date)` is the same date where the host has `Temporal`.
 *
 * A value is frozen plain data. One a caller makes is a date where each field is an integer in
 * its range; every function given one that is not refuses it, a field of another type with a
 * `TypeError` and a field out of its range with a `RangeError`.
 */
export interface PlainDate {
  /** 0 to 9999, the four digits the form writes. Year 0 is a leap year. */
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  /** 1 to the last day of the month in the year. */
  readonly day: number;
}

/**
 * A time of day with its offset from UTC: what RFC 3339's `full-time` names. No host type holds
 * one, with `Temporal` or without. The fields of the time are `Temporal.PlainTime`'s, with its
 * meanings: the fraction of a second is three fields of three digits each, so
 * `Temporal.PlainTime.from(time)` is the same local time where the host has `Temporal`.
 *
 * Two times are the same time of day where they are the same in UTC, whatever their offsets:
 * `10:00:00+01:00` and `09:00:00Z`. `compareTimes` is that order.
 */
export interface OffsetTime {
  /** 0 to 23. */
  readonly hour: number;
  /** 0 to 59. */
  readonly minute: number;
  /** 0 to 59. There is no second 60: a leap second is not a value. */
  readonly second: number;
  /** 0 to 999: the first three digits of the fraction of a second. */
  readonly millisecond: number;
  /** 0 to 999: the fourth to sixth digits of the fraction. */
  readonly microsecond: number;
  /** 0 to 999: the seventh to ninth digits of the fraction, and not the whole of it. */
  readonly nanosecond: number;
  /**
   * Minutes east of UTC, -1439 to 1439, as the offset is written: `+05:30` is 330, `-08:00` is
   * -480 and `+23:59` is 1439. `Z`, `+00:00` and `-00:00` are all 0, and never negative zero.
   */
  readonly offsetMinutes: number;
  /**
   * True where the offset is RFC 3339 section 4.3's unknown local offset, which is written
   * `-00:00`: the time is in UTC, and the offset of the place it was written in is not known.
   * `offsetMinutes` is then 0. A time read from `-00:00` holds it, and a time read from any other
   * offset, `Z` and `+00:00` among them, has no such field; in a value a caller makes, absent is
   * false. It is no part of the order of two times, nor of an instant.
   */
  readonly unknownOffset?: boolean;
}

/**
 * A date and a time of day with its offset from UTC: what RFC 3339's `date-time` names, which is
 * an instant and the offset it was written in. Its fields are those of {@link PlainDate} and
 * {@link OffsetTime}, so it is given wherever either is asked for, and
 * `Temporal.PlainDateTime.from(dateTime)` is the same local date and time where the host has
 * `Temporal`.
 *
 * Two date-times are the same instant whatever their offsets: `2026-01-01T10:00:00+01:00` and
 * `2026-01-01T09:00:00Z`. `compareDateTimes` is that order and `dateTimeInstant` the instant.
 */
export interface OffsetDateTime extends PlainDate, OffsetTime {}

/**
 * Elapsed time: a signed exact number of nanoseconds, of magnitude at most 2^63 - 1, about 292
 * years. A `bigint`, because a `number` is exact only to 2^53. Two durations are compared by
 * `nanoseconds`, with the host's own operators.
 */
export interface Duration {
  readonly nanoseconds: bigint;
}

/**
 * A calendar span: a signed whole number of months, -2147483648 to 2147483647, of which a year
 * is twelve. `Temporal.Duration.from(period)` is the same span where the host has `Temporal`.
 * Two periods are compared by `months`, with the host's own operators.
 */
export interface Period {
  readonly months: number;
}

/**
 * An instant as the two counts the host's own instants are made from:
 * `new Date(epochMilliseconds)`, and `Temporal.Instant.fromEpochNanoseconds(epochNanoseconds)`
 * where the host has `Temporal`. Both count from 1970-01-01T00:00:00Z, leap seconds not counted.
 */
export interface EpochInstant {
  /** Whole milliseconds, rounded towards the past: before 1970 it is negative. */
  readonly epochMilliseconds: number;
  /** Nanoseconds, exactly. */
  readonly epochNanoseconds: bigint;
}

/** A duration's widest magnitude, the most a signed 64-bit count of nanoseconds holds. */
export const LONGEST_NANOSECONDS = 9_223_372_036_854_775_807n;
/** A period's range, that of a signed 32-bit integer. */
export const FEWEST_MONTHS = -2_147_483_648;
export const MOST_MONTHS = 2_147_483_647;

const LARGEST_YEAR = 9999;
/** One minute short of a day: the widest offset the form's two digits of hour and minute spell. */
const WIDEST_OFFSET_MINUTES = 23 * 60 + 59;
const SECONDS_PER_DAY = 86_400;
const NANOS_PER_SECOND = 1_000_000_000;
const NANOS_PER_DAY = SECONDS_PER_DAY * NANOS_PER_SECOND;

/** The proleptic Gregorian calendar's. */
export function lengthOfMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/**
 * The field of `value` named `field`, which must be a number.
 *
 * @throws TypeError if `value` is not an object, or the field is not a number
 */
function numberField(value: unknown, name: string, field: string): number {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const held: unknown = (value as Record<string, unknown>)[field];
  if (typeof held !== 'number') {
    throw new TypeError(`${name}.${field} must be a number`);
  }
  return held;
}

/** What is wrong with `held` as an integer from `least` to `most`, or undefined where nothing is. */
function outside(
  held: number,
  name: string,
  field: string,
  least: number,
  most: number,
): string | undefined {
  return Number.isInteger(held) && held >= least && held <= most
    ? undefined
    : `${name}.${field} is ${String(held)}, not an integer from ${String(least)} to ${String(most)}`;
}

/**
 * What keeps `value` from being a date, the first field out of its range, or undefined where it
 * is one. `name` is what a message calls the value.
 *
 * @throws TypeError if `value` is not an object, or a field is not a number
 */
export function dateFault(value: PlainDate, name: string): string | undefined {
  const year = numberField(value, name, 'year');
  const month = numberField(value, name, 'month');
  const day = numberField(value, name, 'day');
  return (
    outside(year, name, 'year', 0, LARGEST_YEAR) ??
    outside(month, name, 'month', 1, 12) ??
    outside(day, name, 'day', 1, lengthOfMonth(year, month))
  );
}

/** As {@link dateFault}, for a time. */
export function timeFault(value: OffsetTime, name: string): string | undefined {
  const hour = numberField(value, name, 'hour');
  const minute = numberField(value, name, 'minute');
  const second = numberField(value, name, 'second');
  const millisecond = numberField(value, name, 'millisecond');
  const microsecond = numberField(value, name, 'microsecond');
  const nanosecond = numberField(value, name, 'nanosecond');
  const offsetMinutes = numberField(value, name, 'offsetMinutes');
  const unknownOffset: unknown = value.unknownOffset;
  if (unknownOffset !== undefined && typeof unknownOffset !== 'boolean') {
    throw new TypeError(`${name}.unknownOffset must be a boolean`);
  }
  return (
    outside(hour, name, 'hour', 0, 23) ??
    outside(minute, name, 'minute', 0, 59) ??
    outside(second, name, 'second', 0, 59) ??
    outside(millisecond, name, 'millisecond', 0, 999) ??
    outside(microsecond, name, 'microsecond', 0, 999) ??
    outside(nanosecond, name, 'nanosecond', 0, 999) ??
    outside(offsetMinutes, name, 'offsetMinutes', -WIDEST_OFFSET_MINUTES, WIDEST_OFFSET_MINUTES) ??
    (unknownOffset === true && offsetMinutes !== 0
      ? `${name}.unknownOffset is set with offsetMinutes ${String(offsetMinutes)}, ` +
        'where the unknown local offset, -00:00, is 0'
      : undefined)
  );
}

/**
 * Whether the year alone keeps a date from being one: an integer outside 0 to 9999, which a
 * host's count of years holds and the form's four digits do not write.
 */
export function yearUnwritten(value: PlainDate): boolean {
  return Number.isInteger(value.year) && (value.year < 0 || value.year > LARGEST_YEAR);
}

/**
 * Whether the offset alone keeps a time from being one, by holding seconds: a number of minutes
 * that is not whole, within a day either way. Asked of a value whose fields are of their types.
 */
export function offsetSecondsUnwritten(value: OffsetTime, name: string): boolean {
  const offsetMinutes = value.offsetMinutes;
  return (
    Number.isFinite(offsetMinutes) &&
    !Number.isInteger(offsetMinutes) &&
    Math.abs(offsetMinutes) <= WIDEST_OFFSET_MINUTES &&
    timeFault({ ...timeCopy(value), offsetMinutes: 0, unknownOffset: false }, name) === undefined
  );
}

/** A copy of a time holding the fields of the type and no other. */
export function timeCopy(time: OffsetTime): OffsetTime {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    millisecond: time.millisecond,
    microsecond: time.microsecond,
    nanosecond: time.nanosecond,
    offsetMinutes: time.offsetMinutes,
    ...(time.unknownOffset === true ? { unknownOffset: true } : {}),
  };
}

/** As {@link dateFault}, for a date-time: its date is judged first. */
export function dateTimeFault(value: OffsetDateTime, name: string): string | undefined {
  const date = dateFault(value, name);
  const time = timeFault(value, name);
  return date ?? time;
}

/**
 * As {@link dateFault}, for a duration.
 *
 * @throws TypeError if `value` is not an object, or its `nanoseconds` is not a `bigint`
 */
export function durationFault(value: Duration, name: string): string | undefined {
  if (typeof value !== 'object' || (value as unknown) === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const nanoseconds: unknown = value.nanoseconds;
  if (typeof nanoseconds !== 'bigint') {
    throw new TypeError(`${name}.nanoseconds must be a bigint`);
  }
  return nanoseconds > LONGEST_NANOSECONDS || nanoseconds < -LONGEST_NANOSECONDS
    ? `${name}.nanoseconds is ${nanoseconds.toString()}, of a magnitude past 2^63 - 1`
    : undefined;
}

/** As {@link dateFault}, for a period. */
export function periodFault(value: Period, name: string): string | undefined {
  return outside(numberField(value, name, 'months'), name, 'months', FEWEST_MONTHS, MOST_MONTHS);
}

/**
 * Refuses a value that is not one of its type.
 *
 * @throws TypeError if a field is of the wrong type
 * @throws RangeError if a field is out of its range
 */
export function required<T>(
  value: T,
  name: string,
  fault: (value: T, name: string) => string | undefined,
): void {
  const found = fault(value, name);
  if (found !== undefined) {
    throw new RangeError(found);
  }
}

/** The fraction of a second in nanoseconds, 0 to 999999999. */
export function nanoOfSecond(time: OffsetTime): number {
  return time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond;
}

/** The order of two dates as numbers: their fields from the year down. */
export function dateOrder(a: PlainDate, b: PlainDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/**
 * The time of day in UTC in nanoseconds from midnight, 0 to one short of a day: the offset
 * carries a time across midnight either way, so the result wraps. Exact in a `number`, being
 * less than 2^53.
 */
function utcNanoOfDay(time: OffsetTime): number {
  const local =
    (time.hour * 3600 + time.minute * 60 + time.second) * NANOS_PER_SECOND + nanoOfSecond(time);
  const utc = (local - time.offsetMinutes * 60 * NANOS_PER_SECOND) % NANOS_PER_DAY;
  return utc < 0 ? utc + NANOS_PER_DAY : utc;
}

/** The order of two times as numbers: their times of day in UTC. */
export function timeOrder(a: OffsetTime, b: OffsetTime): number {
  return utcNanoOfDay(a) - utcNanoOfDay(b);
}

/**
 * Days from 1970-01-01 to the date, negative before it, by the count of days in the 400-year
 * cycle of the proleptic Gregorian calendar, a year taken to start in March so that the leap day
 * is its last.
 */
function epochDay(date: PlainDate): number {
  const year = date.month <= 2 ? date.year - 1 : date.year;
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const monthFromMarch = date.month > 2 ? date.month - 3 : date.month + 9;
  const dayOfYear = Math.floor((153 * monthFromMarch + 2) / 5) + date.day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

/** Whole seconds from 1970-01-01T00:00:00Z to the date-time's second, leap seconds not counted. */
function epochSecond(dateTime: OffsetDateTime): number {
  return (
    epochDay(dateTime) * SECONDS_PER_DAY +
    dateTime.hour * 3600 +
    dateTime.minute * 60 +
    dateTime.second -
    dateTime.offsetMinutes * 60
  );
}

/** The order of two date-times as numbers: their instants. */
export function dateTimeOrder(a: OffsetDateTime, b: OffsetDateTime): number {
  return epochSecond(a) - epochSecond(b) || nanoOfSecond(a) - nanoOfSecond(b);
}

function sign(order: number): number {
  return order < 0 ? -1 : order > 0 ? 1 : 0;
}

/**
 * Orders two dates by the calendar: -1 where `a` is before `b`, 1 where it is after, and 0 where
 * they are the same date.
 *
 * @throws TypeError if either is not a date by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareDates(a: PlainDate, b: PlainDate): number {
  required(a, 'a', dateFault);
  required(b, 'b', dateFault);
  return sign(dateOrder(a, b));
}

/**
 * Orders two times by their time of day in UTC, on 00:00:00 to 24:00:00: -1 where `a` is before
 * `b`, 1 where it is after, and 0 where they are the same time of day, in whatever offsets. The
 * offset is a spelling, and can carry a time past midnight either way: `23:30:00-02:00` is
 * `01:30:00Z`, which is before `02:00:00Z`.
 *
 * @throws TypeError if either is not a time by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareTimes(a: OffsetTime, b: OffsetTime): number {
  required(a, 'a', timeFault);
  required(b, 'b', timeFault);
  return sign(timeOrder(a, b));
}

/**
 * Orders two date-times by their instant: -1 where `a` is before `b`, 1 where it is after, and 0
 * where they are the same instant, in whatever offsets.
 *
 * @throws TypeError if either is not a date-time by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareDateTimes(a: OffsetDateTime, b: OffsetDateTime): number {
  required(a, 'a', dateTimeFault);
  required(b, 'b', dateTimeFault);
  return sign(dateTimeOrder(a, b));
}

/**
 * The instant a date-time names, which its offset is taken out of: two date-times of one instant
 * answer the same counts.
 *
 * @throws TypeError if `dateTime` is not a date-time by its types
 * @throws RangeError if a field of it is out of its range
 */
export function dateTimeInstant(dateTime: OffsetDateTime): EpochInstant {
  required(dateTime, 'dateTime', dateTimeFault);
  const second = epochSecond(dateTime);
  return Object.freeze({
    // The fraction is never negative, so the millisecond it falls in is the one towards the past.
    epochMilliseconds: second * 1000 + dateTime.millisecond,
    epochNanoseconds: BigInt(second) * 1_000_000_000n + BigInt(nanoOfSecond(dateTime)),
  });
}
