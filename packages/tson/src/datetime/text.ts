/**
 * The text of a value: what the scanners read back to it, each fraction in the fewest digits
 * that state it. The `write` functions are given a value that is one of its type and refuse
 * nothing; the `require` functions judge a caller's value first, and say why one has no text.
 */

import { DateTimeTextError, SpanTextError, type DateTimeTextReason } from './errors.js';
import {
  dateFault,
  durationFault,
  nanoOfSecond,
  offsetSecondsUnwritten,
  periodFault,
  timeFault,
  yearUnwritten,
  type Duration,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
} from './values.js';

const NANO_DIGITS = 9;
const NANOS_PER_SECOND = 1_000_000_000n;
const NANOS_PER_MINUTE = 60n * NANOS_PER_SECOND;
const NANOS_PER_HOUR = 60n * NANOS_PER_MINUTE;
const MONTHS_PER_YEAR = 12;

/**
 * Refuses a value that has no text as a date.
 *
 * @throws TypeError if a field is of the wrong type
 * @throws DateTimeTextError if its year is an integer outside 0 to 9999
 * @throws RangeError if a field is otherwise out of its range
 */
export function requireDateText(date: PlainDate, name: string): void {
  refuse(dateFault(date, name), () => (yearUnwritten(date) ? 'YEAR' : undefined));
}

/**
 * Refuses a value that has no text as a time.
 *
 * @throws TypeError if a field is of the wrong type
 * @throws DateTimeTextError if its offset is not a whole number of minutes
 * @throws RangeError if a field is otherwise out of its range
 */
export function requireTimeText(time: OffsetTime, name: string): void {
  refuse(timeFault(time, name), () =>
    offsetSecondsUnwritten(time, name) ? 'OFFSET_SECONDS' : undefined,
  );
}

/**
 * Refuses a value that has no text as a date-time: its date is judged first.
 *
 * @throws TypeError if a field is of the wrong type
 * @throws DateTimeTextError if its year is an integer outside 0 to 9999, or its offset is not a
 *   whole number of minutes
 * @throws RangeError if a field is otherwise out of its range
 */
export function requireDateTimeText(dateTime: OffsetDateTime, name: string): void {
  const inDate = dateFault(dateTime, name);
  const inTime = timeFault(dateTime, name);
  refuse(inDate, () => (yearUnwritten(dateTime) ? 'YEAR' : undefined));
  refuse(inTime, () => (offsetSecondsUnwritten(dateTime, name) ? 'OFFSET_SECONDS' : undefined));
}

/**
 * Refuses a value that has no text as a duration.
 *
 * @throws TypeError if `nanoseconds` is not a `bigint`
 * @throws SpanTextError if its magnitude is past 2^63 - 1 nanoseconds
 */
export function requireDurationText(duration: Duration, name: string): void {
  const fault = durationFault(duration, name);
  if (fault !== undefined) {
    throw new SpanTextError('MAGNITUDE', fault);
  }
}

/**
 * Refuses a value that has no text as a period.
 *
 * @throws TypeError if `months` is not a number
 * @throws SpanTextError if its months are an integer outside -2147483648 to 2147483647
 * @throws RangeError if its months are no integer
 */
export function requirePeriodText(period: Period, name: string): void {
  const fault = periodFault(period, name);
  if (fault === undefined) {
    return;
  }
  if (Number.isInteger(period.months)) {
    throw new SpanTextError('MONTHS_RANGE', fault);
  }
  throw new RangeError(fault);
}

/** Throws for `fault`, as the form's own refusal where `reason` names what it does not write. */
function refuse(fault: string | undefined, reason: () => DateTimeTextReason | undefined): void {
  if (fault === undefined) {
    return;
  }
  const unwritten = reason();
  if (unwritten !== undefined) {
    throw new DateTimeTextError(unwritten, fault);
  }
  throw new RangeError(fault);
}

export function writeDate(date: PlainDate): string {
  return `${padded(date.year, 4)}-${padded(date.month, 2)}-${padded(date.day, 2)}`;
}

export function writeTime(time: OffsetTime): string {
  const clock = `${padded(time.hour, 2)}:${padded(time.minute, 2)}:${padded(time.second, 2)}`;
  return clock + fraction(nanoOfSecond(time)) + offset(time.offsetMinutes, time.unknownOffset);
}

export function writeDateTime(dateTime: OffsetDateTime): string {
  return `${writeDate(dateTime)}T${writeTime(dateTime)}`;
}

export function writeDuration(duration: Duration): string {
  const nanos = duration.nanoseconds;
  if (nanos === 0n) {
    return 'PT0S';
  }
  const magnitude = nanos < 0n ? -nanos : nanos;
  const hours = magnitude / NANOS_PER_HOUR;
  const minutes = (magnitude % NANOS_PER_HOUR) / NANOS_PER_MINUTE;
  const seconds = (magnitude % NANOS_PER_MINUTE) / NANOS_PER_SECOND;
  const nano = Number(magnitude % NANOS_PER_SECOND);
  let text = nanos < 0n ? '-PT' : 'PT';
  if (hours !== 0n) {
    text += `${hours.toString()}H`;
  }
  if (minutes !== 0n) {
    text += `${minutes.toString()}M`;
  }
  if (seconds !== 0n || nano !== 0) {
    text += `${seconds.toString()}${fraction(nano)}S`;
  }
  return text;
}

export function writePeriod(period: Period): string {
  const months = period.months;
  if (months === 0) {
    return 'P0M';
  }
  const magnitude = Math.abs(months);
  const years = Math.trunc(magnitude / MONTHS_PER_YEAR);
  const rest = magnitude % MONTHS_PER_YEAR;
  let text = months < 0 ? '-P' : 'P';
  if (years !== 0) {
    text += `${String(years)}Y`;
  }
  if (rest !== 0) {
    text += `${String(rest)}M`;
  }
  return text;
}

function padded(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** The fewest digits that state `nano`: `.500` is `.5`, and a whole second has none. */
function fraction(nano: number): string {
  if (nano === 0) {
    return '';
  }
  const digits = padded(nano, NANO_DIGITS);
  let end = NANO_DIGITS;
  while (digits.charCodeAt(end - 1) === 0x30) {
    end--;
  }
  return `.${digits.slice(0, end)}`;
}

/**
 * An offset of zero is `Z`, and `-00:00` where it is RFC 3339 section 4.3's unknown local
 * offset.
 */
function offset(minutes: number, unknown: boolean | undefined): string {
  if (minutes === 0) {
    return unknown === true ? '-00:00' : 'Z';
  }
  const magnitude = Math.abs(minutes);
  const sign = minutes < 0 ? '-' : '+';
  return `${sign}${padded(Math.trunc(magnitude / 60), 2)}:${padded(magnitude % 60, 2)}`;
}
