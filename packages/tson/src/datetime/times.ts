import { scanTime } from './dateTimeGrammar.js';
import {
  dateTimeSyntaxError,
  TimeConstraintError,
  type DateTimeSyntaxRefusal,
  type TimeConstraint,
  type TimeRefusal,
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
  type Refusal,
} from './options.js';
import { requireTimeText, writeTime } from './text.js';
import {
  nanoOfSecond,
  required,
  timeCopy,
  timeFault,
  timeOrder,
  type OffsetTime,
} from './values.js';

/**
 * The options of a time parser, each unset where it is absent. A bound is a time, and the bounds
 * compare the time of day in UTC, as `compareTimes` does.
 */
export interface TimeOptions {
  /** The earliest time of day in UTC admitted. */
  readonly min?: OffsetTime;
  /** The time of day in UTC every time admitted is after. */
  readonly exclusiveMin?: OffsetTime;
  /** The latest time of day in UTC admitted. */
  readonly max?: OffsetTime;
  /** The time of day in UTC every time admitted is before. */
  readonly exclusiveMax?: OffsetTime;
  /**
   * Admits only a time that is a whole number of 10^-N seconds, N an integer from 0 to 9. It
   * constrains the value and not a spelling: `12:00:00.500` is admitted under 1, being the
   * half-second.
   */
  readonly fractionDigits?: number;
}

/**
 * Reads a time as `parseTime` does and judges it against its options: `fractionDigits`, then its
 * lower bound, `min` or `exclusiveMin`, then its upper, `max` or `exclusiveMax`. Frozen, and its
 * functions are called with or without it as `this`.
 */
export interface TimeParser {
  /**
   * The time `text` names, if the options admit it.
   *
   * @throws DateTimeSyntaxError if the text is not a time
   * @throws TimeConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => OffsetTime;
  /** The time `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => OffsetTime | undefined;
  /** Whether `parse` would return a time. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a time: where the text is no time, the reason, index and detail a
   * `DateTimeSyntaxError` states, and where it is one and an option refuses it, the constraint and
   * the time a `TimeConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => TimeRefusal | undefined;
  /**
   * The first option `time` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `time` is not a time by its types
   * @throws RangeError if a field of it is out of its range
   */
  readonly violation: (time: OffsetTime) => TimeConstraint | undefined;
  /** The options set, and no other; each bound is a frozen copy of the one given. */
  readonly options: TimeOptions;
}

const TIME: Kind<OffsetTime> = {
  fault: timeFault,
  order: timeOrder,
  text: writeTime,
  copy: (time) => Object.freeze(timeCopy(time)),
};

/**
 * Reads a time from its text, RFC 3339's `full-time`: `HH:MM:SS`, an optional fraction of a
 * second of one to nine digits after a `.`, and an offset, `Z` or `z` for UTC, or `+HH:MM` or
 * `-HH:MM`, its hour `00` to `23` and its minute `00` to `59`. The offset is required, and is
 * kept as it is written, to `23:59` either way; `-00:00`, which RFC 3339 section 4.3 keeps for
 * a time whose local offset is unknown, is an offset of 0 with `unknownOffset` set.
 *
 * Two of the times RFC 3339 admits are refused, each with a reason of its own so that the
 * refusal is never mistaken for one of the form: a leap second, second `60`, which is no time of
 * day on 00:00:00 to 24:00:00 and no instant the host's counts of time name; and a fraction of
 * more than nine digits, finer than a nanosecond, whatever the digits are, which is refused and
 * not rounded.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the time the text names, frozen, in the offset it is written in
 * @throws DateTimeSyntaxError if the text is not of the form, or a field is out of its range
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseTime(text: string | Uint8Array): OffsetTime {
  const read = requireText(text);
  const time = scanTime(read, true);
  if ('reason' in time) {
    throw dateTimeSyntaxError(time, read);
  }
  return time;
}

/**
 * The time `text` names, or undefined where `parseTime` would refuse it. It throws nothing:
 * what is neither a string nor a `Uint8Array` names no time.
 */
export function tryParseTime(text: string | Uint8Array): OffsetTime | undefined {
  return scanned(text, scanTime);
}

/** Whether `parseTime` would return a time. It throws nothing. */
export function isValidTime(text: string | Uint8Array): boolean {
  return tryParseTime(text) !== undefined;
}

/**
 * Why and where `parseTime` would refuse `text`, as data and without an error made, or
 * undefined where it would return a time. The answer is frozen, and is what the
 * `DateTimeSyntaxError` of `parseTime` states: the same reason, index and detail, the index
 * counting the UTF-16 units of a string and the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function timeRefusal(text: string | Uint8Array): DateTimeSyntaxRefusal | undefined {
  const time = scanTime(requireText(text), true);
  return 'reason' in time ? time : undefined;
}

/**
 * The time as RFC 3339's `full-time`, which `parseTime` reads to the same time: the seconds
 * always written, a fraction in the fewest digits that state it (`12:00:00.5`, never
 * `12:00:00.500`) and none for a whole second, an offset of zero written `Z`, and the unknown
 * local offset `-00:00`.
 *
 * @throws DateTimeTextError if its offset is not a whole number of minutes, where the form's is
 *   hours and minutes: reason `OFFSET_SECONDS`
 * @throws RangeError if a field of it is otherwise out of its range
 * @throws TypeError if `time` is not a time by its types
 */
export function timeText(time: OffsetTime): string {
  requireTimeText(time, 'time');
  return writeTime(time);
}

function refusals(options: TimeOptions): Refusal<TimeConstraint>[] {
  requireOptions(options);
  return [
    ...boundsOutOfRange(options, TIME),
    ...boundConflicts(options, TIME),
    ...fractionDigitsOutOfRange(options.fractionDigits),
  ];
}

/**
 * Every option of `options` that no time parser can be built with, none where one can: first
 * each bound that is not a time, in the order `MIN`, `EXCLUSIVE_MIN`, `MAX`, `EXCLUSIVE_MAX`;
 * then the bounds that conflict, both forms of the lower side, both of the upper, then a range
 * left empty in the order of the time of day in UTC; then `FRACTION_DIGITS` out of its range.
 *
 * @throws TypeError if `options` is not an object, a bound is not a time by its types, or
 *   `fractionDigits` is not a number
 */
export function timeOptionViolations(
  options: TimeOptions,
): readonly OptionViolation<TimeConstraint>[] {
  return refusals(options).map((refused) => refused.violation);
}

/**
 * Makes a parser that admits only the times within the bounds and on the fraction grid given.
 * With no option set it admits every time, as `parseTime` does.
 *
 * @throws RangeError at the first of the violations `timeOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a time by its types, or
 *   `fractionDigits` is not a number
 */
export function timeParser(options: TimeOptions = {}): TimeParser {
  requireNone(refusals(options));
  const bounds = resolvedBounds(options, TIME);
  const fractionDigits = options.fractionDigits;
  const step = fractionStep(fractionDigits);
  const resolved: TimeOptions = Object.freeze({
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
  });
  const judge = (time: OffsetTime): TimeConstraint | undefined =>
    nanoOfSecond(time) % step !== 0 ? 'FRACTION_DIGITS' : brokenBound(time, bounds, timeOrder);
  const tryParse = (text: string | Uint8Array): OffsetTime | undefined => {
    const time = tryParseTime(text);
    return time === undefined || judge(time) !== undefined ? undefined : time;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): OffsetTime => {
      const time = parseTime(text);
      const broken = judge(time);
      if (broken !== undefined) {
        const limit = broken === 'FRACTION_DIGITS' ? undefined : limitOf(bounds, broken);
        throw new TimeConstraintError(
          broken,
          time,
          refusal(
            broken,
            writeTime(time),
            limit === undefined ? String(fractionDigits) : writeTime(limit),
          ),
        );
      }
      return time;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): TimeRefusal | undefined => {
      const time = scanTime(requireText(text), true);
      if ('reason' in time) {
        return time;
      }
      const broken = judge(time);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken, time });
    },
    violation: (time: OffsetTime): TimeConstraint | undefined => {
      required(time, 'time', timeFault);
      return judge(time);
    },
    options: resolved,
  });
}
