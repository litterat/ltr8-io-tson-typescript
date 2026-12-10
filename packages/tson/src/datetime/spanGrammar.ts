/**
 * The one scanner behind every reading of a duration and a period. Where `refuse` is false a
 * fault answers undefined and nothing is thrown, so that the forms that do not throw build no
 * error and catch none. The form is walked once from the left, each component added to the sum
 * as it is passed, and what the walk found is judged after it in the order `SpanSyntaxReason`
 * states. The sum is a `bigint`, so it is exact whatever the digits, and a value is built only
 * from a sum in range.
 */

import { shown, SpanSyntaxError, type SpanSyntaxReason } from './errors.js';
import {
  FEWEST_MONTHS,
  LONGEST_NANOSECONDS,
  MOST_MONTHS,
  type Duration,
  type Period,
} from './values.js';

const NANOS_PER_SECOND = 1_000_000_000n;
const NANOS_PER_MINUTE = 60n * NANOS_PER_SECOND;
const NANOS_PER_HOUR = 60n * NANOS_PER_MINUTE;
const NANOS_PER_DAY = 24n * NANOS_PER_HOUR;
const NANOS_PER_WEEK = 7n * NANOS_PER_DAY;
const NANO_DIGITS = 9;
const MONTHS_PER_YEAR = 12n;

const DIGIT = 'a digit';
const P = "'P'";
const SIGN_OR_P = "'-' or 'P'";
/** What may follow a number of a duration's time part, by the last of `H`, `M`, `S` passed. */
const TIME_DESIGNATORS = ["'H', 'M', 'S' or '.'", "'M', 'S' or '.'", "'S' or '.'"] as const;

const ZERO = 0x30;
const NINE = 0x39;
const MINUS = 0x2d;
const DOT = 0x2e;
const UPPER_D = 0x44;
const UPPER_H = 0x48;
const UPPER_M = 0x4d;
const UPPER_P = 0x50;
const UPPER_S = 0x53;
const UPPER_T = 0x54;
const UPPER_W = 0x57;
const UPPER_Y = 0x59;

export function scanDuration(text: string, refuse: true): Duration;
export function scanDuration(text: string, refuse: boolean): Duration | undefined;
export function scanDuration(text: string, refuse: boolean): Duration | undefined {
  const to = text.length;
  let i = 0;
  const negative = i < to && text.charCodeAt(i) === MINUS;
  if (negative) {
    i++;
  }
  if (i === to || text.charCodeAt(i) !== UPPER_P) {
    const reason = i === to ? 'END' : 'DESIGNATOR';
    refused(refuse, true, reason, i, negative ? P : SIGN_OR_P, text);
    return;
  }
  i++;
  let sum = 0n;
  let pastAt = -1;
  let any = false;
  if (i < to && isDigit(text.charCodeAt(i))) {
    const start = i;
    i = digitsEnd(text, i);
    if (i === to) {
      refused(refuse, true, 'END', i, "'W' or 'D'", text);
      return;
    }
    const d = text.charCodeAt(i);
    if (d === UPPER_Y || d === UPPER_M) {
      refused(refuse, true, 'COMPONENT', i, '', text);
      return;
    }
    if (d !== UPPER_W && d !== UPPER_D) {
      refused(refuse, true, 'DESIGNATOR', i, "'W' or 'D'", text);
      return;
    }
    sum = amount(text, start, i) * (d === UPPER_W ? NANOS_PER_WEEK : NANOS_PER_DAY);
    if (sum > LONGEST_NANOSECONDS) {
      pastAt = start;
    }
    any = true;
    i++;
    if (d === UPPER_W && i < to) {
      refused(refuse, true, 'TRAILING', i, '', text);
      return;
    }
  }
  let fraction = -1;
  if (i < to) {
    if (text.charCodeAt(i) !== UPPER_T) {
      refused(refuse, true, any ? 'DESIGNATOR' : 'DIGIT', i, any ? "'T'" : "a digit or 'T'", text);
      return;
    }
    i++;
    // RFC 3339's `dur-time` and XML Schema's `duTimeFrag` both put a component after `T`. With
    // none before it either, the text is refused below for holding no component at all.
    if (i === to && any) {
      refused(refuse, true, 'END', i, DIGIT, text);
      return;
    }
    let passed = 0;
    while (i < to) {
      if (!isDigit(text.charCodeAt(i))) {
        refused(refuse, true, 'DIGIT', i, DIGIT, text);
        return;
      }
      const start = i;
      i = digitsEnd(text, i);
      const expected = TIME_DESIGNATORS[passed] ?? '';
      if (i === to) {
        refused(refuse, true, 'END', i, expected, text);
        return;
      }
      let c = text.charCodeAt(i);
      let nano = 0n;
      const end = i;
      if (c === DOT) {
        fraction = ++i;
        if (i === to || !isDigit(text.charCodeAt(i))) {
          refused(refuse, true, i === to ? 'END' : 'DIGIT', i, DIGIT, text);
          return;
        }
        i = digitsEnd(text, i);
        if (i === to || text.charCodeAt(i) !== UPPER_S) {
          refused(refuse, true, i === to ? 'END' : 'DESIGNATOR', i, "'S'", text);
          return;
        }
        c = UPPER_S;
        nano = nanoOf(text, fraction, i);
      }
      const rank = c === UPPER_H ? 1 : c === UPPER_M ? 2 : c === UPPER_S ? 3 : 0;
      if (rank === 0) {
        refused(refuse, true, 'DESIGNATOR', i, expected, text);
        return;
      }
      if (rank <= passed) {
        refused(refuse, true, 'ORDER', i, '', text);
        return;
      }
      const unit = rank === 1 ? NANOS_PER_HOUR : rank === 2 ? NANOS_PER_MINUTE : NANOS_PER_SECOND;
      sum += amount(text, start, end) * unit + nano;
      if (pastAt < 0 && sum > LONGEST_NANOSECONDS) {
        pastAt = start;
      }
      any = true;
      passed = rank;
      i++;
      if (rank === 3) {
        break;
      }
    }
    if (i < to) {
      refused(refuse, true, 'TRAILING', i, '', text);
      return;
    }
  }
  if (!any) {
    refused(refuse, true, 'EMPTY', to, '', text);
    return;
  }
  if (fraction >= 0 && isDigit(text.charCodeAt(fraction + NANO_DIGITS))) {
    refused(refuse, true, 'FRACTION_LENGTH', fraction + NANO_DIGITS, '', text);
    return;
  }
  if (pastAt >= 0) {
    refused(refuse, true, 'MAGNITUDE', pastAt, '', text);
    return;
  }
  return Object.freeze({ nanoseconds: negative ? -sum : sum });
}

export function scanPeriod(text: string, refuse: true): Period;
export function scanPeriod(text: string, refuse: boolean): Period | undefined;
export function scanPeriod(text: string, refuse: boolean): Period | undefined {
  const to = text.length;
  let i = 0;
  const negative = i < to && text.charCodeAt(i) === MINUS;
  if (negative) {
    i++;
  }
  if (i === to || text.charCodeAt(i) !== UPPER_P) {
    const reason = i === to ? 'END' : 'DESIGNATOR';
    refused(refuse, false, reason, i, negative ? P : SIGN_OR_P, text);
    return;
  }
  i++;
  // The range reaches one further below zero than above it.
  const limit = BigInt(negative ? -FEWEST_MONTHS : MOST_MONTHS);
  let sum = 0n;
  let pastAt = -1;
  let passed = 0;
  while (i < to) {
    let c = text.charCodeAt(i);
    if (c === UPPER_T) {
      refused(refuse, false, 'COMPONENT', i, '', text);
      return;
    }
    if (!isDigit(c)) {
      refused(refuse, false, 'DIGIT', i, DIGIT, text);
      return;
    }
    const start = i;
    i = digitsEnd(text, i);
    const expected = passed === 0 ? "'Y' or 'M'" : "'M'";
    if (i === to) {
      refused(refuse, false, 'END', i, expected, text);
      return;
    }
    c = text.charCodeAt(i);
    const rank = c === UPPER_Y ? 1 : c === UPPER_M ? 2 : 0;
    if (rank === 0) {
      const reason = c === UPPER_W || c === UPPER_D ? 'COMPONENT' : 'DESIGNATOR';
      refused(refuse, false, reason, i, expected, text);
      return;
    }
    if (rank <= passed) {
      refused(refuse, false, 'ORDER', i, '', text);
      return;
    }
    sum += amount(text, start, i) * (rank === 1 ? MONTHS_PER_YEAR : 1n);
    if (pastAt < 0 && sum > limit) {
      pastAt = start;
    }
    passed = rank;
    i++;
    if (rank === 2) {
      break;
    }
  }
  if (i < to) {
    refused(refuse, false, 'TRAILING', i, '', text);
    return;
  }
  if (passed === 0) {
    refused(refuse, false, 'EMPTY', to, '', text);
    return;
  }
  if (pastAt >= 0) {
    refused(refuse, false, 'MONTHS_RANGE', pastAt, '', text);
    return;
  }
  // Zero months under a sign is zero, and not the negative zero a `number` has.
  return Object.freeze({ months: sum === 0n ? 0 : Number(negative ? -sum : sum) });
}

/** The number the digits over `start` to `end` write, exactly, however many they are. */
function amount(text: string, start: number, end: number): bigint {
  return BigInt(text.slice(start, end));
}

/** The nanoseconds of the fraction over `at` to `end`, from its first nine digits. */
function nanoOf(text: string, at: number, end: number): bigint {
  let nano = 0;
  let digits = 0;
  for (let i = at; i < end && digits < NANO_DIGITS; i++, digits++) {
    nano = nano * 10 + (text.charCodeAt(i) - ZERO);
  }
  for (; digits < NANO_DIGITS; digits++) {
    nano *= 10;
  }
  return BigInt(nano);
}

function digitsEnd(text: string, at: number): number {
  let i = at;
  while (i < text.length && isDigit(text.charCodeAt(i))) {
    i++;
  }
  return i;
}

/** The ten ASCII digits alone: a digit of another script, a fullwidth one among them, is none. */
function isDigit(c: number): boolean {
  return c >= ZERO && c <= NINE;
}

function refused(
  refuse: boolean,
  duration: boolean,
  reason: SpanSyntaxReason,
  index: number,
  expected: string,
  text: string,
): void {
  if (refuse) {
    throw new SpanSyntaxError(reason, index, detail(duration, reason, index, expected, text), text);
  }
}

function detail(
  duration: boolean,
  reason: SpanSyntaxReason,
  index: number,
  expected: string,
  text: string,
): string {
  const at = `has ${shown(text, index)} at index ${String(index)}`;
  switch (reason) {
    case 'DIGIT':
    case 'DESIGNATOR':
      return `${at}, where ${expected} belongs`;
    case 'END':
      return `ends at index ${String(index)}, where ${expected} belongs`;
    case 'TRAILING':
      return `${at}, after its form is complete`;
    case 'COMPONENT':
      return duration
        ? `${at}, a component a duration does not hold: a year and a month have no fixed number of seconds`
        : `${at}, a component a period does not hold: a week, a day and a time part are no number of months`;
    case 'ORDER':
      return duration
        ? `${at}, out of order: a duration's designators are W or D, then T, then H, M and S, each at most once`
        : `${at}, out of order: a period's designators are Y, then M, each at most once`;
    case 'EMPTY':
      return 'has no component';
    case 'FRACTION_LENGTH':
      return (
        `has ${String(digitsEnd(text, index) - index + NANO_DIGITS)} fractional-second digits, ` +
        'more than the nine of a nanosecond'
      );
    case 'MAGNITUDE':
      return 'has a magnitude past 9223372036.854775807 seconds, 2^63 - 1 nanoseconds';
    case 'MONTHS_RANGE':
      return 'has a number of months outside -2147483648 to 2147483647';
  }
}
