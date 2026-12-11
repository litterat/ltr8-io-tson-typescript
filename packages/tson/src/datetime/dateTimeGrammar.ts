/**
 * The one scanner behind every reading of a date, a time and a date-time. A fault is answered
 * and never thrown: where `explain`, as the frozen data of why and where, of which a read that
 * raises makes its error and which a refusal function returns; and otherwise as undefined, so
 * that the forms that only say whether a text is read build nothing. The form is walked first
 * and the fields judged after it, in the order `DateTimeSyntaxReason` states; a value is built
 * from fields already judged.
 */

import { shown, type DateTimeSyntaxReason, type DateTimeSyntaxRefusal } from './errors.js';
import { lengthOfMonth, type OffsetDateTime, type OffsetTime, type PlainDate } from './values.js';

/** What a scan answers of a text it refuses: the refusal where it explains, and else nothing. */
type Refused = DateTimeSyntaxRefusal | undefined;

/** `d` is a digit and any other character itself. */
const DATE = 'dddd-dd-dd';
const TIME = 'dd:dd:dd';
const OFFSET_FIELDS = 'dd:dd';

const DIGIT = 'a digit';
const DATE_TIME_SEPARATOR = "'T' or 't'";
const AFTER_SECONDS = "'.', 'Z', 'z', '+' or '-'";
const AFTER_FRACTION_DIGIT = "a digit, 'Z', 'z', '+' or '-'";

const NANO_DIGITS = 9;
/** From the start of a time to the first digit of its fraction. */
const FRACTION = TIME.length + 1;

const ZERO = 0x30;
const NINE = 0x39;
const PLUS = 0x2b;
const MINUS = 0x2d;
const DOT = 0x2e;
const UPPER_T = 0x54;
const LOWER_T = 0x74;
const UPPER_Z = 0x5a;
const LOWER_Z = 0x7a;

export function scanDate(text: string, explain: true): PlainDate | DateTimeSyntaxRefusal;
export function scanDate(text: string, explain: false): PlainDate | undefined;
export function scanDate(text: string, explain: boolean): PlainDate | Refused {
  const end = form(text, 0, DATE, explain);
  if (typeof end !== 'number') {
    return end;
  }
  if (end < text.length) {
    return refusedAt(explain, 'TRAILING', end, '', text);
  }
  const fault = dateFault(text, 0);
  if (fault !== undefined) {
    return refusedAt(explain, fault, dateFaultIndex(fault, 0), '', text);
  }
  return Object.freeze(dateFields(text));
}

export function scanTime(text: string, explain: true): OffsetTime | DateTimeSyntaxRefusal;
export function scanTime(text: string, explain: false): OffsetTime | undefined;
export function scanTime(text: string, explain: boolean): OffsetTime | Refused {
  const offset = timeForm(text, 0, explain);
  if (typeof offset !== 'number') {
    return offset;
  }
  if (fractionLength(0, offset) > NANO_DIGITS) {
    return refusedAt(explain, 'FRACTION_LENGTH', FRACTION + NANO_DIGITS, '', text);
  }
  const fault = timeFault(text, 0, offset);
  if (fault !== undefined) {
    return refusedAt(explain, fault, timeFaultIndex(fault, 0, offset), '', text);
  }
  return Object.freeze(timeFields(text, 0, offset));
}

export function scanDateTime(text: string, explain: true): OffsetDateTime | DateTimeSyntaxRefusal;
export function scanDateTime(text: string, explain: false): OffsetDateTime | undefined;
export function scanDateTime(text: string, explain: boolean): OffsetDateTime | Refused {
  const separator = form(text, 0, DATE, explain);
  if (typeof separator !== 'number') {
    return separator;
  }
  if (separator === text.length) {
    return refusedAt(explain, 'END', separator, DATE_TIME_SEPARATOR, text);
  }
  const c = text.charCodeAt(separator);
  if (c !== UPPER_T && c !== LOWER_T) {
    return refusedAt(explain, 'SEPARATOR', separator, DATE_TIME_SEPARATOR, text);
  }
  const at = separator + 1;
  const offset = timeForm(text, at, explain);
  if (typeof offset !== 'number') {
    return offset;
  }
  if (fractionLength(at, offset) > NANO_DIGITS) {
    return refusedAt(explain, 'FRACTION_LENGTH', at + FRACTION + NANO_DIGITS, '', text);
  }
  const inDate = dateFault(text, 0);
  if (inDate !== undefined) {
    return refusedAt(explain, inDate, dateFaultIndex(inDate, 0), '', text);
  }
  const inTime = timeFault(text, at, offset);
  if (inTime !== undefined) {
    return refusedAt(explain, inTime, timeFaultIndex(inTime, at, offset), '', text);
  }
  return Object.freeze({ ...dateFields(text), ...timeFields(text, at, offset) });
}

/** The index after `shape` matched at `at`, or what is answered of a text it does not match. */
function form(text: string, at: number, shape: string, explain: boolean): number | Refused {
  for (let k = 0; k < shape.length; k++) {
    const i = at + k;
    const f = shape.charAt(k);
    const expected = f === 'd' ? DIGIT : `'${f}'`;
    if (i === text.length) {
      return refusedAt(explain, 'END', i, expected, text);
    }
    const c = text.charCodeAt(i);
    if (f === 'd' ? !isDigit(c) : c !== f.charCodeAt(0)) {
      return refusedAt(explain, f === 'd' ? 'DIGIT' : 'SEPARATOR', i, expected, text);
    }
  }
  return at + shape.length;
}

/**
 * The index of the offset of the time at `at`, which runs to the end of the text, or what is
 * answered of a text that holds no such time.
 */
function timeForm(text: string, at: number, explain: boolean): number | Refused {
  const to = text.length;
  const seconds = form(text, at, TIME, explain);
  if (typeof seconds !== 'number') {
    return seconds;
  }
  let i = seconds;
  let expected = AFTER_SECONDS;
  if (i < to && text.charCodeAt(i) === DOT) {
    i++;
    if (i === to) {
      return refusedAt(explain, 'END', i, DIGIT, text);
    }
    if (!isDigit(text.charCodeAt(i))) {
      return refusedAt(explain, 'DIGIT', i, DIGIT, text);
    }
    while (i < to && isDigit(text.charCodeAt(i))) {
      i++;
    }
    expected = AFTER_FRACTION_DIGIT;
  }
  const offset = i;
  if (i === to) {
    return refusedAt(explain, 'END', i, expected, text);
  }
  const c = text.charCodeAt(i);
  if (c === UPPER_Z || c === LOWER_Z) {
    i++;
  } else if (c === PLUS || c === MINUS) {
    const end = form(text, i + 1, OFFSET_FIELDS, explain);
    if (typeof end !== 'number') {
      return end;
    }
    i = end;
  } else {
    return refusedAt(explain, 'OFFSET', i, expected, text);
  }
  if (i < to) {
    return refusedAt(explain, 'TRAILING', i, '', text);
  }
  return offset;
}

/** The digits of the fraction of the time at `at`, none where it has none. */
function fractionLength(at: number, offset: number): number {
  return Math.max(0, offset - at - FRACTION);
}

/** The first of the date's fields out of range, or undefined where none is. */
function dateFault(text: string, at: number): DateTimeSyntaxReason | undefined {
  const month = number(text, at + 5, 2);
  if (month < 1 || month > 12) {
    return 'MONTH';
  }
  const day = number(text, at + 8, 2);
  return day < 1 || day > lengthOfMonth(number(text, at, 4), month) ? 'DAY' : undefined;
}

function dateFaultIndex(fault: DateTimeSyntaxReason, at: number): number {
  return fault === 'MONTH' ? at + 5 : at + 8;
}

/** The first of the fields of the time at `at`, its offset at `offset`, out of range. */
function timeFault(text: string, at: number, offset: number): DateTimeSyntaxReason | undefined {
  if (number(text, at, 2) > 23) {
    return 'HOUR';
  }
  if (number(text, at + 3, 2) > 59) {
    return 'MINUTE';
  }
  const second = number(text, at + 6, 2);
  if (second === 60) {
    return 'LEAP_SECOND';
  }
  if (second > 60) {
    return 'SECOND';
  }
  const sign = text.charCodeAt(offset);
  if (sign !== PLUS && sign !== MINUS) {
    return undefined;
  }
  if (number(text, offset + 1, 2) > 23) {
    return 'OFFSET_HOUR';
  }
  return number(text, offset + 4, 2) > 59 ? 'OFFSET_MINUTE' : undefined;
}

function timeFaultIndex(fault: DateTimeSyntaxReason, at: number, offset: number): number {
  switch (fault) {
    case 'HOUR':
      return at;
    case 'MINUTE':
      return at + 3;
    case 'SECOND':
    case 'LEAP_SECOND':
      return at + 6;
    case 'OFFSET_HOUR':
      return offset + 1;
    default:
      return offset + 4;
  }
}

function dateFields(text: string): PlainDate {
  return { year: number(text, 0, 4), month: number(text, 5, 2), day: number(text, 8, 2) };
}

function timeFields(text: string, at: number, offset: number): OffsetTime {
  let nano = 0;
  let digits = 0;
  for (let i = at + FRACTION; i < offset; i++, digits++) {
    nano = nano * 10 + (text.charCodeAt(i) - ZERO);
  }
  for (; digits < NANO_DIGITS; digits++) {
    nano *= 10;
  }
  return {
    hour: number(text, at, 2),
    minute: number(text, at + 3, 2),
    second: number(text, at + 6, 2),
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    ...offsetFields(text, offset),
  };
}

/**
 * East of UTC is positive, and the offset is as it is written, to `23:59` either way. `-00:00`,
 * which RFC 3339 section 4.3 keeps for a time whose local offset is unknown, is 0 as `Z` is, not
 * the negative zero its sign would make of it, and is told from `Z` by `unknownOffset`.
 */
function offsetFields(
  text: string,
  offset: number,
): { readonly offsetMinutes: number; readonly unknownOffset?: boolean } {
  const sign = text.charCodeAt(offset);
  if (sign === UPPER_Z || sign === LOWER_Z) {
    return { offsetMinutes: 0 };
  }
  const minutes = number(text, offset + 1, 2) * 60 + number(text, offset + 4, 2);
  if (minutes === 0) {
    return sign === MINUS ? { offsetMinutes: 0, unknownOffset: true } : { offsetMinutes: 0 };
  }
  return { offsetMinutes: sign === MINUS ? -minutes : minutes };
}

function number(text: string, at: number, digits: number): number {
  let value = 0;
  for (let i = at; i < at + digits; i++) {
    value = value * 10 + (text.charCodeAt(i) - ZERO);
  }
  return value;
}

/** The ten ASCII digits alone: a digit of another script, a fullwidth one among them, is none. */
function isDigit(c: number): boolean {
  return c >= ZERO && c <= NINE;
}

function refusedAt(
  explain: boolean,
  reason: DateTimeSyntaxReason,
  index: number,
  expected: string,
  text: string,
): Refused {
  return explain
    ? Object.freeze({ reason, index, detail: detail(reason, index, expected, text) })
    : undefined;
}

function detail(
  reason: DateTimeSyntaxReason,
  index: number,
  expected: string,
  text: string,
): string {
  const at = String(index);
  switch (reason) {
    case 'DIGIT':
    case 'SEPARATOR':
    case 'OFFSET':
      return `has ${shown(text, index)} at index ${at}, where ${expected} belongs`;
    case 'END':
      return `ends at index ${at}, where ${expected} belongs`;
    case 'TRAILING':
      return `has ${shown(text, index)} at index ${at}, after its form is complete`;
    case 'FRACTION_LENGTH':
      return (
        `has ${String(digitsFrom(text, index - NANO_DIGITS))} fractional-second digits, ` +
        'more than the nine of a nanosecond, the finest resolution a value holds'
      );
    case 'MONTH':
      return `has month ${text.slice(index, index + 2)}, outside 01 to 12`;
    case 'DAY': {
      const last = lengthOfMonth(number(text, index - 8, 4), number(text, index - 3, 2));
      return (
        `has day ${text.slice(index, index + 2)}, outside 01 to ${String(last)} ` +
        `in ${text.slice(index - 8, index - 1)}`
      );
    }
    case 'HOUR':
      return `has hour ${text.slice(index, index + 2)}, outside 00 to 23`;
    case 'MINUTE':
      return `has minute ${text.slice(index, index + 2)}, outside 00 to 59`;
    case 'SECOND':
      return `has second ${text.slice(index, index + 2)}, outside 00 to 59`;
    case 'LEAP_SECOND':
      return 'has second 60, a leap second, which no value holds';
    case 'OFFSET_HOUR':
      return `has offset hour ${text.slice(index, index + 2)}, outside 00 to 23`;
    case 'OFFSET_MINUTE':
      return `has offset minute ${text.slice(index, index + 2)}, outside 00 to 59`;
  }
}

/** The run ends within the text: a fraction is judged only once the offset after it is. */
function digitsFrom(text: string, at: number): number {
  let i = at;
  while (isDigit(text.charCodeAt(i))) {
    i++;
  }
  return i - at;
}
