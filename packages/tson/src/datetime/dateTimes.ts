import { scanDateTime } from './dateTimeGrammar.js';
import { DateTimeConstraintError, type DateTimeConstraint } from './errors.js';
import {
  boundConflicts,
  boundsOutOfRange,
  brokenBound,
  fractionDigitsOutOfRange,
  fractionStep,
  limitOf,
  refusal,
  requireNone,
  requireOptions,
  requireText,
  resolvedBounds,
  type Kind,
  type OptionViolation,
  type Refusal,
} from './options.js';
import { writeDateTime } from './text.js';
import {
  dateTimeFault,
  dateTimeOrder,
  nanoOfSecond,
  required,
  type OffsetDateTime,
} from './values.js';

/**
 * The options of a date-time parser, each unset where it is absent. A bound is a date-time, and
 * the bounds compare the instant, as `compareDateTimes` does.
 */
export interface DateTimeOptions {
  /** The earliest instant admitted. */
  readonly min?: OffsetDateTime;
  /** The instant every date-time admitted is after. */
  readonly exclusiveMin?: OffsetDateTime;
  /** The latest instant admitted. */
  readonly max?: OffsetDateTime;
  /** The instant every date-time admitted is before. */
  readonly exclusiveMax?: OffsetDateTime;
  /**
   * Admits only a date-time that is a whole number of 10^-N seconds, N an integer from 0 to 9.
   * It constrains the value and not a spelling: a fraction of `.500` is admitted under 1, being
   * the half-second.
   */
  readonly fractionDigits?: number;
}

/**
 * Reads a date-time as `parseDateTime` does and judges it against its options: `fractionDigits`,
 * then its lower bound, `min` or `exclusiveMin`, then its upper, `max` or `exclusiveMax`.
 * Frozen, and its functions are called with or without it as `this`.
 */
export interface DateTimeParser {
  /**
   * The date-time `text` names, if the options admit it.
   *
   * @throws DateTimeSyntaxError if the text is not a date-time
   * @throws DateTimeConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => OffsetDateTime;
  /** The date-time `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string) => OffsetDateTime | undefined;
  /** Whether `parse` would return a date-time. */
  readonly isValid: (text: string) => boolean;
  /**
   * The first option `dateTime` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `dateTime` is not a date-time by its types
   * @throws RangeError if a field of it is out of its range
   */
  readonly violation: (dateTime: OffsetDateTime) => DateTimeConstraint | undefined;
  /** The options set, and no other; each bound is a frozen copy of the one given. */
  readonly options: DateTimeOptions;
}

const DATE_TIME: Kind<OffsetDateTime> = {
  fault: dateTimeFault,
  order: dateTimeOrder,
  text: writeDateTime,
  copy: (dateTime) =>
    Object.freeze({
      year: dateTime.year,
      month: dateTime.month,
      day: dateTime.day,
      hour: dateTime.hour,
      minute: dateTime.minute,
      second: dateTime.second,
      millisecond: dateTime.millisecond,
      microsecond: dateTime.microsecond,
      nanosecond: dateTime.nanosecond,
      offsetMinutes: dateTime.offsetMinutes,
    }),
};

/**
 * Reads a date-time from its text, RFC 3339's `date-time`: a date as `parseDate` reads it, a `T`
 * or a `t`, and a time as `parseTime` reads it, its offset required and kept as it is written.
 * The separator is a `T` in either case and nothing else: RFC 3339 section 5.6 lets an
 * application that reads the format choose to take a space in its place, and this one does not.
 *
 * A leap second and a fraction of more than nine digits are refused as `parseTime` refuses them,
 * each with a reason of its own.
 *
 * @returns the date-time the text names, frozen, in the offset it is written in
 * @throws DateTimeSyntaxError if the text is not of the form, or a field is out of its range
 * @throws TypeError if `text` is not a string
 */
export function parseDateTime(text: string): OffsetDateTime {
  return scanDateTime(requireText(text), true);
}

/**
 * The date-time `text` names, or undefined where `parseDateTime` would refuse it. It throws
 * nothing: what is not a string names no date-time.
 */
export function tryParseDateTime(text: string): OffsetDateTime | undefined {
  return typeof text === 'string' ? scanDateTime(text, false) : undefined;
}

/** Whether `parseDateTime` would return a date-time. It throws nothing. */
export function isValidDateTime(text: string): boolean {
  return tryParseDateTime(text) !== undefined;
}

/**
 * The date-time as RFC 3339's `date-time`, which `parseDateTime` reads to the same date-time:
 * the date, an uppercase `T`, and the time as `timeText` writes it.
 *
 * @throws TypeError if `dateTime` is not a date-time by its types
 * @throws RangeError if a field of it is out of its range, a year past 9999 among them, which
 *   the form's four digits do not write
 */
export function dateTimeText(dateTime: OffsetDateTime): string {
  required(dateTime, 'dateTime', dateTimeFault);
  return writeDateTime(dateTime);
}

function refusals(options: DateTimeOptions): Refusal<DateTimeConstraint>[] {
  requireOptions(options);
  return [
    ...boundsOutOfRange(options, DATE_TIME),
    ...boundConflicts(options, DATE_TIME),
    ...fractionDigitsOutOfRange(options.fractionDigits),
  ];
}

/**
 * Every option of `options` that no date-time parser can be built with, none where one can:
 * first each bound that is not a date-time, in the order `MIN`, `EXCLUSIVE_MIN`, `MAX`,
 * `EXCLUSIVE_MAX`; then the bounds that conflict, both forms of the lower side, both of the
 * upper, then a range left empty in the order of the instant; then `FRACTION_DIGITS` out of its
 * range.
 *
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types, or
 *   `fractionDigits` is not a number
 */
export function dateTimeOptionViolations(
  options: DateTimeOptions,
): readonly OptionViolation<DateTimeConstraint>[] {
  return refusals(options).map((refused) => refused.violation);
}

/**
 * Makes a parser that admits only the date-times within the bounds and on the fraction grid
 * given. With no option set it admits every date-time, as `parseDateTime` does.
 *
 * @throws RangeError at the first of the violations `dateTimeOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types, or
 *   `fractionDigits` is not a number
 */
export function dateTimeParser(options: DateTimeOptions = {}): DateTimeParser {
  requireNone(refusals(options));
  const bounds = resolvedBounds(options, DATE_TIME);
  const fractionDigits = options.fractionDigits;
  const step = fractionStep(fractionDigits);
  const resolved: DateTimeOptions = Object.freeze({
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
  });
  const judge = (dateTime: OffsetDateTime): DateTimeConstraint | undefined =>
    nanoOfSecond(dateTime) % step !== 0
      ? 'FRACTION_DIGITS'
      : brokenBound(dateTime, bounds, dateTimeOrder);
  const tryParse = (text: string): OffsetDateTime | undefined => {
    const dateTime = tryParseDateTime(text);
    return dateTime === undefined || judge(dateTime) !== undefined ? undefined : dateTime;
  };
  return Object.freeze({
    parse: (text: string): OffsetDateTime => {
      const dateTime = parseDateTime(text);
      const broken = judge(dateTime);
      if (broken !== undefined) {
        const limit = broken === 'FRACTION_DIGITS' ? undefined : limitOf(bounds, broken);
        throw new DateTimeConstraintError(
          broken,
          dateTime,
          refusal(
            broken,
            writeDateTime(dateTime),
            limit === undefined ? String(fractionDigits) : writeDateTime(limit),
          ),
        );
      }
      return dateTime;
    },
    tryParse,
    isValid: (text: string): boolean => tryParse(text) !== undefined,
    violation: (dateTime: OffsetDateTime): DateTimeConstraint | undefined => {
      required(dateTime, 'dateTime', dateTimeFault);
      return judge(dateTime);
    },
    options: resolved,
  });
}
