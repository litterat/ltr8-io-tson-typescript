/**
 * The text of a value that is one of its type: what the scanners read back to it, each fraction
 * in the fewest digits that state it. The callers judge the value first, so nothing here
 * refuses.
 */

import {
  nanoOfSecond,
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

export function writeDate(date: PlainDate): string {
  return `${padded(date.year, 4)}-${padded(date.month, 2)}-${padded(date.day, 2)}`;
}

export function writeTime(time: OffsetTime): string {
  const clock = `${padded(time.hour, 2)}:${padded(time.minute, 2)}:${padded(time.second, 2)}`;
  return clock + fraction(nanoOfSecond(time)) + offset(time.offsetMinutes);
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
 * An offset of zero is `Z`: `-00:00` is RFC 3339 section 4.3's unknown offset, which a value
 * never is.
 */
function offset(minutes: number): string {
  if (minutes === 0) {
    return 'Z';
  }
  const magnitude = Math.abs(minutes);
  const sign = minutes < 0 ? '-' : '+';
  return `${sign}${padded(Math.trunc(magnitude / 60), 2)}:${padded(magnitude % 60, 2)}`;
}
