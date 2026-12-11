import { scanDateTime } from './dateTimeGrammar.js';
import {
  DateTimeConstraintError,
  dateTimeSyntaxError,
  type DateTimeConstraint,
  type DateTimeRefusal,
  type DateTimeSyntaxRefusal,
} from './errors.js';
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
  scanned,
  resolvedBounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { requireDateTimeText, writeDateTime } from './text.js';
import {
  dateTimeFault,
  dateTimeOrder,
  nanoOfSecond,
  required,
  timeCopy,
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
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => OffsetDateTime;
  /** The date-time `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => OffsetDateTime | undefined;
  /** Whether `parse` would return a date-time. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a date-time: where the text is no date-time, the reason, index and detail a
   * `DateTimeSyntaxError` states, and where it is one and an option refuses it, the constraint and
   * the date-time a `DateTimeConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => DateTimeRefusal | undefined;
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
      ...timeCopy(dateTime),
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
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the date-time the text names, frozen, in the offset it is written in
 * @throws DateTimeSyntaxError if the text is not of the form, or a field is out of its range
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseDateTime(text: string | Uint8Array): OffsetDateTime {
  const read = requireText(text);
  const dateTime = scanDateTime(read, true);
  if ('reason' in dateTime) {
    throw dateTimeSyntaxError(dateTime, read);
  }
  return dateTime;
}

/**
 * The date-time `text` names, or undefined where `parseDateTime` would refuse it. It throws
 * nothing: what is neither a string nor a `Uint8Array` names no date-time.
 */
export function tryParseDateTime(text: string | Uint8Array): OffsetDateTime | undefined {
  return scanned(text, scanDateTime);
}

/** Whether `parseDateTime` would return a date-time. It throws nothing. */
export function isValidDateTime(text: string | Uint8Array): boolean {
  return tryParseDateTime(text) !== undefined;
}

/**
 * Why and where `parseDateTime` would refuse `text`, as data and without an error made, or
 * undefined where it would return a date-time. The answer is frozen, and is what the
 * `DateTimeSyntaxError` of `parseDateTime` states: the same reason, index and detail, the index
 * counting the UTF-16 units of a string and the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function dateTimeRefusal(text: string | Uint8Array): DateTimeSyntaxRefusal | undefined {
  const dateTime = scanDateTime(requireText(text), true);
  return 'reason' in dateTime ? dateTime : undefined;
}

/**
 * The date-time as RFC 3339's `date-time`, which `parseDateTime` reads to the same date-time:
 * the date, an uppercase `T`, and the time as `timeText` writes it.
 *
 * @throws DateTimeTextError if its year is an integer outside 0 to 9999, reason `YEAR`
 * @throws RangeError if a field of it is otherwise out of its range, an offset that is not a
 *   whole number of minutes among them
 * @throws TypeError if `dateTime` is not a date-time by its types
 */
export function dateTimeText(dateTime: OffsetDateTime): string {
  requireDateTimeText(dateTime, 'dateTime');
  return writeDateTime(dateTime);
}

function violationsOf(options: DateTimeOptions): OptionViolation<keyof DateTimeOptions>[] {
  requireOptions(options);
  return [
    ...boundsOutOfRange(options, DATE_TIME),
    ...boundConflicts(options, DATE_TIME),
    ...fractionDigitsOutOfRange(options.fractionDigits),
  ];
}

/**
 * Every option of `options` that no date-time parser can be built with, none where one can:
 * first each bound that is not a date-time, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`; then the bounds that conflict, both forms of the lower side, both of the
 * upper, then a range left empty in the order of the instant; then `fractionDigits` out of its
 * range.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types, or
 *   `fractionDigits` is not a number
 */
export function dateTimeOptionViolations(
  options: DateTimeOptions,
): readonly OptionViolation<keyof DateTimeOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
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
  requireNone(violationsOf(options));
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
  const tryParse = (text: string | Uint8Array): OffsetDateTime | undefined => {
    const dateTime = tryParseDateTime(text);
    return dateTime === undefined || judge(dateTime) !== undefined ? undefined : dateTime;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): OffsetDateTime => {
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
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): DateTimeRefusal | undefined => {
      const dateTime = scanDateTime(requireText(text), true);
      if ('reason' in dateTime) {
        return dateTime;
      }
      const broken = judge(dateTime);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken, dateTime });
    },
    violation: (dateTime: OffsetDateTime): DateTimeConstraint | undefined => {
      required(dateTime, 'dateTime', dateTimeFault);
      return judge(dateTime);
    },
    options: resolved,
  });
}
