/**
 * The temporal atoms' host values (`value/types.ts`) from and to the datetime library's
 * (`datetime/index.ts`), which reads and writes every text of §5.4's `date`, `time`, `datetime`,
 * `duration` and `period`. Nothing here scans a token: the grammar is the library's.
 *
 * Five answers are this processor's and not the library's, each a step taken here on a text or
 * on a value the library has read:
 *
 * - **`-00:00` is the offset `Z` is.** §5.4 makes the offset a spelling and `-00:00` "the same
 *   instant as `Z`", and `UtcOffset` has one zero: the library's `unknownOffset`, which tells the
 *   two apart, is not carried, and a value read from `-00:00` is written `Z`.
 * - **A `duration`'s `T` is followed by a component.** §5.4 names RFC 3339 Appendix A's
 *   `dur-time`, `"T" (dur-hour / dur-minute / dur-second)`, so `P1DT` is no token of the atom,
 *   where the library reads a `T` that ends the text after a day as the day alone.
 * - **An offset is within ±18:00.** `UtcOffset.totalMinutes` is -1080 to 1080, so a `time` or a
 *   `datetime` written in a wider offset, which the library reads as written, is no value here
 *   and its token is not of the atom.
 * - **A `period` is any whole number of months** (§5.4 states no range), where the library holds
 *   a signed 32-bit count. A token the library refuses for its range alone is of the form, so its
 *   months are summed here, and a count past the library's is written here.
 * - **A host value is not frozen.** A value read is a fresh object, as a caller may have come to
 *   rely on.
 */

import {
  dateText,
  dateTimeInstant,
  dateTimeText,
  durationText,
  periodRefusal,
  periodText,
  timeText,
  tryParseDate,
  tryParseDateTime,
  tryParseDuration,
  tryParsePeriod,
  tryParseTime,
  type OffsetDateTime,
  type OffsetTime,
} from '../../datetime/index.js';
import type { PlainDate, PlainDateTime, PlainTime } from '../../value/types.js';

/** ±18:00 in minutes, the range of `UtcOffset.totalMinutes`. */
const WIDEST_OFFSET_MINUTES = 1080;
const NANOS_PER_SECOND = 1_000_000_000;
const MONTHS_PER_YEAR = 12n;
/** The months the library holds a period to, a signed 32-bit count. */
const FEWEST_LIBRARY_MONTHS = -2_147_483_648n;
const MOST_LIBRARY_MONTHS = 2_147_483_647n;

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

function withinOffset(time: OffsetTime): boolean {
  return Math.abs(time.offsetMinutes) <= WIDEST_OFFSET_MINUTES;
}

/** The `date` a token names, or undefined where it names none (RFC 3339 `full-date`, §5.4). */
export function readDate(text: string): PlainDate | undefined {
  const date = tryParseDate(text);
  return date === undefined ? undefined : { year: date.year, month: date.month, day: date.day };
}

/**
 * The library's reading of a `time` token (RFC 3339 `full-time`, §5.4), or undefined where it
 * names none here: one the library refuses, or one in an offset beyond ±18:00.
 */
export function readLibraryTime(text: string): OffsetTime | undefined {
  const time = tryParseTime(text);
  return time !== undefined && withinOffset(time) ? time : undefined;
}

/** As {@link readLibraryTime}, for a `datetime` token (RFC 3339 `date-time`, §5.4). */
export function readLibraryDateTime(text: string): OffsetDateTime | undefined {
  const dateTime = tryParseDateTime(text);
  return dateTime !== undefined && withinOffset(dateTime) ? dateTime : undefined;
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
 * @throws RangeError if `value` is no time: a field out of its range, or an offset beyond ±18:00
 * @throws TypeError if a field is not a number
 */
export function writeTime(value: PlainTime): string {
  return timeText(writable(fromHostTime(value)));
}

/**
 * The token of a `datetime`: RFC 3339 `date-time`, with an upper-case `T`.
 *
 * @throws RangeError if `value` is no datetime: a field out of its range, or an offset beyond
 *   ±18:00
 * @throws TypeError if a field is not a number
 */
export function writeDateTime(value: PlainDateTime): string {
  return dateTimeText(writable(fromHostDateTime(value)));
}

/** What is written is what is read back, so an offset no token is read in is not written. */
function writable<T extends OffsetTime>(time: T): T {
  if (!withinOffset(time)) {
    throw new RangeError(
      `offset.totalMinutes is ${String(time.offsetMinutes)}, not an integer from -1080 to 1080`,
    );
  }
  return time;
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
 * Whether a token ends in the `T` of a duration's time part with no component after it, which no
 * `duration` does (§5.4, RFC 3339 Appendix A `dur-time`). A text of the library's form that ends
 * in `T` is a day and that `T`, `P1DT`, which the library reads as the day alone; every other
 * text that ends in `T` the library refuses too.
 */
export function endsInBareT(text: string): boolean {
  return text.endsWith('T');
}

/**
 * The nanoseconds a `duration` token names (§5.4), or undefined where it names none: one not of
 * the form, a `T` with no component after it among them, or one whose magnitude is past 2^63 - 1
 * nanoseconds.
 */
export function readDurationNanoseconds(text: string): bigint | undefined {
  return endsInBareT(text) ? undefined : tryParseDuration(text)?.nanoseconds;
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
 * The months a `period` token names (§5.4), or undefined where it is not of the form. The library
 * judges the form before the range, so a token it refuses for the range alone is of the form: an
 * optional `-`, `P`, and digits before a `Y`, an `M`, or both in that order.
 */
export function readPeriodMonths(text: string): bigint | undefined {
  const period = tryParsePeriod(text);
  if (period !== undefined) return BigInt(period.months);
  // The library is asked why only once it has refused, and makes no error.
  if (periodRefusal(text)?.reason !== 'MONTHS_RANGE') return undefined;
  const negative = text.startsWith('-');
  const start = negative ? 2 : 1;
  const year = text.indexOf('Y');
  const years = year < 0 ? 0n : BigInt(text.slice(start, year));
  const rest = text.slice(year < 0 ? start : year + 1, -1);
  const months = years * MONTHS_PER_YEAR + (rest === '' ? 0n : BigInt(rest));
  return negative ? -months : months;
}

/**
 * The token of a period of `months`: `P` with the whole years and the months left over, whichever
 * are not zero, `P0M` for zero.
 */
export function writePeriodMonths(months: bigint): string {
  if (months >= FEWEST_LIBRARY_MONTHS && months <= MOST_LIBRARY_MONTHS) {
    return periodText({ months: Number(months) });
  }
  const magnitude = months < 0n ? -months : months;
  const years = magnitude / MONTHS_PER_YEAR;
  const rest = magnitude % MONTHS_PER_YEAR;
  return `${months < 0n ? '-' : ''}P${years.toString()}Y${rest === 0n ? '' : `${rest.toString()}M`}`;
}
