/**
 * The temporal atoms' host values (`value/types.ts`) from and to the datetime library's
 * (`datetime/index.ts`), which reads and writes every text of §5.4's `date`, `time`, `datetime`,
 * `duration` and `period`. Nothing here scans a token: the grammar is the library's.
 *
 * Two answers are this processor's and not the library's, each a step taken here on a value the
 * library has read:
 *
 * - **`-00:00` is the offset `Z` is.** §5.4 makes the offset a spelling and `-00:00` "the same
 *   instant as `Z`", and `UtcOffset` has one zero: the library's `unknownOffset`, which tells the
 *   two apart, is not carried, and a value read from `-00:00` is written `Z`.
 * - **`Z` is written as RFC 3339 first wrote it.** §5.4 reads RFC 3339 section 4.3 as first
 *   written, where `Z` is UTC, and not as RFC 9557 revises it, where `Z` is the unknown local
 *   offset. The library's writer takes the reading, {@link Z_READING}, so a zero offset is written
 *   `Z` and never `+00:00`.
 * - **A host value is not frozen.** A value read is a fresh object, as a caller may have come to
 *   rely on.
 *
 * An offset is the library's, to RFC 3339's `±23:59` as written (§5.4: "This notation preserves
 * the offset as written"), and so are a `duration`'s magnitude and a `period`'s range.
 */

import {
  dateText,
  dateTimeInstant,
  dateTimeText,
  durationText,
  periodText,
  timeText,
  tryParseDate,
  tryParseDateTime,
  tryParseDuration,
  tryParsePeriod,
  tryParseTime,
  type OffsetDateTime,
  type OffsetTextOptions,
  type OffsetTime,
} from '@ltr8/datetime';
import type { PlainDate, PlainDateTime, PlainTime } from '../../value/types.js';

const NANOS_PER_SECOND = 1_000_000_000;

/**
 * The reading of `Z` every temporal text is written under: RFC 3339's as first written, which
 * §5.4 cites, so that a zero offset, which `UtcOffset` holds as one value, is written `Z`.
 */
export const Z_READING: OffsetTextOptions = Object.freeze({ zReading: 'rfc3339' });

/** The library's time as the host's: the fraction of a second one count of nanoseconds. */
export function hostTime(time: OffsetTime): PlainTime {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    nanosecond: time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond,
    offset: { totalMinutes: time.offsetMinutes },
  };
}

/** The library's date-time as the host's. */
export function hostDateTime(dateTime: OffsetDateTime): PlainDateTime {
  return {
    date: { year: dateTime.year, month: dateTime.month, day: dateTime.day },
    time: hostTime(dateTime),
  };
}

/**
 * A time of day and an offset as the library's time. `offsetMinutes` is the offset in minutes,
 * whole or not: the library refuses one that is not whole.
 *
 * @throws RangeError if `nanosecond` is not an integer from 0 to 999999999, which the three
 *   fields the library spreads it over would misname
 */
export function libraryTime(
  time: {
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly nanosecond: number;
  },
  offsetMinutes: number,
): OffsetTime {
  const nano = time.nanosecond;
  if (!Number.isInteger(nano) || nano < 0 || nano >= NANOS_PER_SECOND) {
    throw new RangeError(`nanosecond is ${String(nano)}, not an integer from 0 to 999999999`);
  }
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    offsetMinutes,
  };
}

function fromHostTime(value: PlainTime): OffsetTime {
  return libraryTime(value, value.offset.totalMinutes);
}

function fromHostDateTime(value: PlainDateTime): OffsetDateTime {
  return { ...value.date, ...fromHostTime(value.time) };
}

/** The `date` a token names, or undefined where it names none (RFC 3339 `full-date`, §5.4). */
export function readDate(text: string): PlainDate | undefined {
  const date = tryParseDate(text);
  return date === undefined ? undefined : { year: date.year, month: date.month, day: date.day };
}

/**
 * The library's reading of a `time` token (RFC 3339 `full-time`, §5.4), or undefined where it
 * names none.
 */
export function readLibraryTime(text: string): OffsetTime | undefined {
  return tryParseTime(text);
}

/** As {@link readLibraryTime}, for a `datetime` token (RFC 3339 `date-time`, §5.4). */
export function readLibraryDateTime(text: string): OffsetDateTime | undefined {
  return tryParseDateTime(text);
}

/** The `time` a token names, or undefined where it names none. */
export function readTime(text: string): PlainTime | undefined {
  const time = readLibraryTime(text);
  return time === undefined ? undefined : hostTime(time);
}

/** The `datetime` a token names, or undefined where it names none. */
export function readDateTime(text: string): PlainDateTime | undefined {
  const dateTime = readLibraryDateTime(text);
  return dateTime === undefined ? undefined : hostDateTime(dateTime);
}

/**
 * The token of a `date`: RFC 3339 `full-date`.
 *
 * @throws RangeError if `value` is no date: a field out of its range, a year past 9999 among
 *   them, or a day its month does not have
 * @throws TypeError if a field is not a number
 */
export function writeDate(value: PlainDate): string {
  return dateText(value);
}

/**
 * The token of a `time`: RFC 3339 `full-time`, the fraction in the fewest digits that state it
 * and an offset of zero written `Z`.
 *
 * @throws RangeError if `value` is no time: a field out of its range, an offset beyond ±23:59
 *   among them
 * @throws TypeError if a field is not a number
 */
export function writeTime(value: PlainTime): string {
  return timeText(fromHostTime(value), Z_READING);
}

/**
 * The token of a `datetime`: RFC 3339 `date-time`, with an upper-case `T`.
 *
 * @throws RangeError if `value` is no datetime: a field out of its range, a year past 9999 or
 *   an offset beyond ±23:59 among them
 * @throws TypeError if a field is not a number
 */
export function writeDateTime(value: PlainDateTime): string {
  return dateTimeText(fromHostDateTime(value), Z_READING);
}

/**
 * The datetime's instant, or undefined where `value` is no datetime: equality is asked of any two
 * host values that carry a `date` and a `time`, and answers for each.
 */
function instantOf(value: PlainDateTime): ReturnType<typeof dateTimeInstant> | undefined {
  try {
    return dateTimeInstant(fromHostDateTime(value));
  } catch (e) {
    if (e instanceof RangeError || e instanceof TypeError) return undefined;
    throw e;
  }
}

/**
 * Orders two datetimes by their instant on the UTC timeline (§5.4: "equality, ordering and bounds
 * compare the instant"): -1, 0 or 1 as `a` is before, the same as or after `b`, and `NaN` where
 * either is no datetime, so that such a value is the same as none and nothing is thrown.
 */
export function compareDateTimeValues(a: PlainDateTime, b: PlainDateTime): number {
  const left = instantOf(a)?.epochNanoseconds;
  const right = instantOf(b)?.epochNanoseconds;
  if (left === undefined || right === undefined) return Number.NaN;
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * The whole seconds from 1970-01-01T00:00:00Z to the datetime's instant, its fraction of a second
 * left out: the same for two spellings of one instant. `NaN` where `value` is no datetime.
 */
export function epochSeconds(value: PlainDateTime): number {
  const instant = instantOf(value);
  return instant === undefined ? Number.NaN : Math.floor(instant.epochMilliseconds / 1000);
}

/**
 * The nanoseconds a `duration` token names (§5.4), or undefined where it names none: one not of
 * the form, or one whose magnitude is past 2^63 - 1 nanoseconds.
 */
export function readDurationNanoseconds(text: string): bigint | undefined {
  return tryParseDuration(text)?.nanoseconds;
}

/**
 * The token of a duration of `nanoseconds`: `PT` with the hours, minutes and seconds that are not
 * zero, `PT0S` for zero.
 *
 * @throws RangeError if the magnitude is past 2^63 - 1 nanoseconds, which no duration has (§5.4)
 */
export function writeDurationNanoseconds(nanoseconds: bigint): string {
  return durationText({ nanoseconds });
}

/**
 * The months a `period` token names (§5.4), or undefined where it names none: one not of the
 * form, or one whose months are outside a signed 32-bit count.
 */
export function readPeriodMonths(text: string): bigint | undefined {
  const period = tryParsePeriod(text);
  return period === undefined ? undefined : BigInt(period.months);
}

/**
 * The token of a period of `months`: `P` with the whole years and the months left over, whichever
 * are not zero, `P0M` for zero.
 *
 * @throws RangeError if the months are outside a signed 32-bit count, which no period has (§5.4)
 */
export function writePeriodMonths(months: bigint): string {
  // A count past 2^53 is rounded to a number that is past the range still.
  return periodText({ months: Number(months) });
}
