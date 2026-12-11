import { scanDate } from './dateTimeGrammar.js';
import {
  DateConstraintError,
  dateTimeSyntaxError,
  type DateConstraint,
  type DateRefusal,
  type DateTimeSyntaxRefusal,
} from './errors.js';
import {
  boundConflicts,
  boundsOutOfRange,
  brokenBound,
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
import { requireDateText, writeDate } from './text.js';
import { dateFault, dateOrder, required, type PlainDate } from './values.js';

/**
 * The options of a date parser, each unset where it is absent. A bound is a date, and the bounds
 * compare by the calendar.
 */
export interface DateOptions {
  /** The earliest date admitted. */
  readonly min?: PlainDate;
  /** The date every date admitted is after. */
  readonly exclusiveMin?: PlainDate;
  /** The latest date admitted. */
  readonly max?: PlainDate;
  /** The date every date admitted is before. */
  readonly exclusiveMax?: PlainDate;
}

/**
 * Reads a date as `parseDate` does and judges it against its options: its lower bound, `min` or
 * `exclusiveMin`, and then its upper, `max` or `exclusiveMax`. Frozen, and its functions are
 * called with or without it as `this`.
 */
export interface DateParser {
  /**
   * The date `text` names, if the options admit it.
   *
   * @throws DateTimeSyntaxError if the text is not a date
   * @throws DateConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => PlainDate;
  /** The date `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => PlainDate | undefined;
  /** Whether `parse` would return a date. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a date: where the text is no date, the reason, index and detail a
   * `DateTimeSyntaxError` states, and where it is one and an option refuses it, the constraint and
   * the date a `DateConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => DateRefusal | undefined;
  /**
   * The first option `date` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `date` is not a date by its types
   * @throws RangeError if a field of it is out of its range
   */
  readonly violation: (date: PlainDate) => DateConstraint | undefined;
  /** The options set, and no other; each bound is a frozen copy of the one given. */
  readonly options: DateOptions;
}

const DATE: Kind<PlainDate> = {
  fault: dateFault,
  order: dateOrder,
  text: writeDate,
  copy: (date) => Object.freeze({ year: date.year, month: date.month, day: date.day }),
};

/**
 * Reads a date from its text, RFC 3339's `full-date`: `YYYY-MM-DD`, exactly four digits of year
 * and two each of month and day, `0` to `9` only, separated by single hyphens, the day within
 * its month in the proleptic Gregorian calendar. Nothing else is accepted: no sign or fifth
 * digit of year, no short field, no space before or after. Every year from `0000` to `9999` is
 * one, `0000` a leap year.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the date the text names, frozen
 * @throws DateTimeSyntaxError if the text is not of the form, or names a day its month does not
 *   have
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseDate(text: string | Uint8Array): PlainDate {
  const read = requireText(text);
  const date = scanDate(read, true);
  if ('reason' in date) {
    throw dateTimeSyntaxError(date, read);
  }
  return date;
}

/**
 * The date `text` names, or undefined where `parseDate` would refuse it. It throws nothing:
 * what is neither a string nor a `Uint8Array` names no date.
 */
export function tryParseDate(text: string | Uint8Array): PlainDate | undefined {
  return scanned(text, scanDate);
}

/** Whether `parseDate` would return a date. It throws nothing. */
export function isValidDate(text: string | Uint8Array): boolean {
  return tryParseDate(text) !== undefined;
}

/**
 * Why and where `parseDate` would refuse `text`, as data and without an error made, or
 * undefined where it would return a date. The answer is frozen, and is what the
 * `DateTimeSyntaxError` of `parseDate` states: the same reason, index and detail, the index
 * counting the UTF-16 units of a string and the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function dateRefusal(text: string | Uint8Array): DateTimeSyntaxRefusal | undefined {
  const date = scanDate(requireText(text), true);
  return 'reason' in date ? date : undefined;
}

/**
 * The date as RFC 3339's `full-date`, `YYYY-MM-DD`, which `parseDate` reads to the same date.
 *
 * @throws DateTimeTextError if its year is an integer outside 0 to 9999, which the form's four
 *   digits do not write: reason `YEAR`
 * @throws RangeError if a field of it is otherwise out of its range
 * @throws TypeError if `date` is not a date by its types
 */
export function dateText(date: PlainDate): string {
  requireDateText(date, 'date');
  return writeDate(date);
}

function violationsOf(options: DateOptions): OptionViolation<keyof DateOptions>[] {
  requireOptions(options);
  return [...boundsOutOfRange(options, DATE), ...boundConflicts(options, DATE)];
}

/**
 * Every option of `options` that no date parser can be built with, none where one can: first
 * each bound that is not a date, in the order `min`, `exclusiveMin`, `max`, `exclusiveMax`;
 * then the bounds that conflict, both forms of the lower side, both of the upper, then a range
 * left empty.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, or a bound is not a date by its types
 */
export function dateOptionViolations(
  options: DateOptions,
): readonly OptionViolation<keyof DateOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
}

/**
 * Makes a parser that admits only the dates within the bounds given. With no option set it
 * admits every date, as `parseDate` does.
 *
 * @throws RangeError at the first of the violations `dateOptionViolations` answers
 * @throws TypeError if `options` is not an object, or a bound is not a date by its types
 */
export function dateParser(options: DateOptions = {}): DateParser {
  requireNone(violationsOf(options));
  const bounds = resolvedBounds(options, DATE);
  const resolved: DateOptions = Object.freeze(bounds);
  const judge = (date: PlainDate): DateConstraint | undefined =>
    brokenBound(date, bounds, dateOrder);
  const tryParse = (text: string | Uint8Array): PlainDate | undefined => {
    const date = tryParseDate(text);
    return date === undefined || judge(date) !== undefined ? undefined : date;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): PlainDate => {
      const date = parseDate(text);
      const broken = judge(date);
      if (broken !== undefined) {
        const limit = limitOf(bounds, broken);
        throw new DateConstraintError(
          broken,
          date,
          refusal(broken, writeDate(date), limit === undefined ? '' : writeDate(limit)),
        );
      }
      return date;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): DateRefusal | undefined => {
      const date = scanDate(requireText(text), true);
      if ('reason' in date) {
        return date;
      }
      const broken = judge(date);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken, date });
    },
    violation: (date: PlainDate): DateConstraint | undefined => {
      required(date, 'date', dateFault);
      return judge(date);
    },
    options: resolved,
  });
}
