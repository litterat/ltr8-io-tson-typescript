import type {
  Duration,
  OffsetDateTime,
  OffsetTime,
  Period,
  PlainDate,
} from '../../src/datetime/index.js';

/** A date from its fields. */
export function date(year: number, month: number, day: number): PlainDate {
  return { year, month, day };
}

/** A time from its fields, the fraction of a second given whole, in nanoseconds. */
export function time(
  hour: number,
  minute: number,
  second: number,
  nano: number,
  offsetMinutes: number,
): OffsetTime {
  return {
    hour,
    minute,
    second,
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    offsetMinutes,
  };
}

/** A date-time from its fields, the fraction of a second given whole, in nanoseconds. */
export function dateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  nano: number,
  offsetMinutes: number,
): OffsetDateTime {
  return { year, month, day, ...time(hour, minute, second, nano, offsetMinutes) };
}

export function duration(nanoseconds: bigint): Duration {
  return { nanoseconds };
}

export function period(months: number): Period {
  return { months };
}

export const NANOS_PER_SECOND = 1_000_000_000n;
export const NANOS_PER_MINUTE = 60n * NANOS_PER_SECOND;
export const NANOS_PER_HOUR = 60n * NANOS_PER_MINUTE;
export const NANOS_PER_DAY = 24n * NANOS_PER_HOUR;
export const LONGEST = 9_223_372_036_854_775_807n;

/** A generator of the same numbers on every run and every host, each from 0 to below 1. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x1_0000_0000;
  };
}

/** What is neither a string nor a `Uint8Array`, given where a text is asked for. */
export const NOT_STRINGS: readonly unknown[] = [
  undefined,
  null,
  20260101,
  {},
  ['2026-01-01'],
  new Uint16Array([0x32]),
  new ArrayBuffer(10),
];

/** What a read that throws says of what is no text. */
export const NOT_A_TEXT = 'text must be a string or a Uint8Array';

/** Whether every UTF-16 unit of `text` is printable ASCII, which a line of a log holds as written. */
export function isPrintableAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x20 || unit > 0x7e) {
      return false;
    }
  }
  return true;
}
