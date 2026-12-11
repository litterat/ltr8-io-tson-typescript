import {
  DurationConstraintError,
  spanSyntaxError,
  type DurationConstraint,
  type DurationRefusal,
  type SpanSyntaxRefusal,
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
import { scanDuration } from './spanGrammar.js';
import { requireDurationText, writeDuration } from './text.js';
import { durationFault, required, type Duration } from './values.js';

/**
 * The options of a duration parser, each unset where it is absent. A bound is a duration, and
 * the bounds compare signed values: `-PT1H` is below `PT0S`.
 */
export interface DurationOptions {
  /** The least duration admitted. */
  readonly min?: Duration;
  /** The duration every duration admitted is greater than. */
  readonly exclusiveMin?: Duration;
  /** The greatest duration admitted. */
  readonly max?: Duration;
  /** The duration every duration admitted is less than. */
  readonly exclusiveMax?: Duration;
  /**
   * Admits only a duration that is a whole number of 10^-N seconds, N an integer from 0 to 9.
   * It constrains the value and not a spelling: `PT0.500S` is admitted under 1, being the
   * half-second.
   */
  readonly fractionDigits?: number;
  /**
   * Admits only a duration whose magnitude is a whole multiple of this one, which is greater
   * than zero. Zero is a multiple of every step, and a negative duration is judged by its
   * magnitude.
   */
  readonly multipleOf?: Duration;
}

/**
 * Reads a duration as `parseDuration` does and judges it against its options: `fractionDigits`,
 * then its lower bound, `min` or `exclusiveMin`, then its upper, `max` or `exclusiveMax`, then
 * `multipleOf`. Frozen, and its functions are called with or without it as `this`.
 */
export interface DurationParser {
  /**
   * The duration `text` names, if the options admit it.
   *
   * @throws SpanSyntaxError if the text is not a duration
   * @throws DurationConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => Duration;
  /** The duration `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => Duration | undefined;
  /** Whether `parse` would return a duration. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a duration: where the text is no duration, the reason, index and detail a
   * `SpanSyntaxError` states, and where it is one and an option refuses it, the constraint and
   * the duration a `DurationConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => DurationRefusal | undefined;
  /**
   * The first option `duration` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `duration` is not a duration by its types
   * @throws RangeError if its magnitude is past 2^63 - 1 nanoseconds
   */
  readonly violation: (duration: Duration) => DurationConstraint | undefined;
  /** The options set, and no other; each duration is a frozen copy of the one given. */
  readonly options: DurationOptions;
}

const DURATION: Kind<Duration> = {
  fault: durationFault,
  order: (a, b) => (a.nanoseconds < b.nanoseconds ? -1 : a.nanoseconds > b.nanoseconds ? 1 : 0),
  text: writeDuration,
  copy: (duration) => Object.freeze({ nanoseconds: duration.nanoseconds }),
};

/**
 * Reads a duration from its text: the part of RFC 3339 Appendix A's `duration` that is an exact
 * length of time, which XML Schema 1.1 names `dayTimeDuration`, with the week RFC 3339 adds. An
 * optional `-`, then `P`, then either a number of weeks alone, `P2W`, or a number of days, a
 * `T` and a time part of hours, minutes and seconds, each optional and in that order, with at
 * least one component in all: `P1D`, `PT36H`, `P1DT12H`, `PT1H30S`, `PT0.5S`. Only the seconds
 * take a fraction, of one to nine digits after a `.`; a number has any count of digits, leading
 * zeros among them; the designators are upper case. A `T` is followed by a component, as both
 * grammars have it, so `P1DT` is refused.
 *
 * A day is 24 hours and a week seven days, so the value is a count of nanoseconds and `PT90M`,
 * `PT1H30M` and `PT5400S` are one duration. A year or a month is refused, having no fixed
 * length: `parsePeriod` reads those. A duration whose magnitude is past 2^63 - 1 nanoseconds,
 * about 292 years, and a fraction of more than nine digits, are refused, each with a reason of
 * its own, and nothing is rounded.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the duration the text names, frozen
 * @throws SpanSyntaxError if the text is not of the form, or is outside the range
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseDuration(text: string | Uint8Array): Duration {
  const read = requireText(text);
  const duration = scanDuration(read, true);
  if ('reason' in duration) {
    throw spanSyntaxError(duration, read);
  }
  return duration;
}

/**
 * The duration `text` names, or undefined where `parseDuration` would refuse it. It throws
 * nothing: what is neither a string nor a `Uint8Array` names no duration.
 */
export function tryParseDuration(text: string | Uint8Array): Duration | undefined {
  return scanned(text, scanDuration);
}

/** Whether `parseDuration` would return a duration. It throws nothing. */
export function isValidDuration(text: string | Uint8Array): boolean {
  return tryParseDuration(text) !== undefined;
}

/**
 * Why and where `parseDuration` would refuse `text`, as data and without an error made, or
 * undefined where it would return a duration. The answer is frozen, and is what the
 * `SpanSyntaxError` of `parseDuration` states: the same reason, index and detail, the index
 * counting the UTF-16 units of a string and the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function durationRefusal(text: string | Uint8Array): SpanSyntaxRefusal | undefined {
  const duration = scanDuration(requireText(text), true);
  return 'reason' in duration ? duration : undefined;
}

/**
 * The duration as text `parseDuration` reads to the same duration: `PT` and the hours, minutes
 * and seconds that are not zero, the hours carrying what would be days, the seconds with a
 * fraction in the fewest digits that state it; a `-` before a negative one; `PT0S` for zero.
 *
 * @throws SpanTextError if its magnitude is past 2^63 - 1 nanoseconds, which no text reads to:
 *   reason `MAGNITUDE`
 * @throws TypeError if `duration` is not a duration by its types
 */
export function durationText(duration: Duration): string {
  requireDurationText(duration, 'duration');
  return writeDuration(duration);
}

function violationsOf(options: DurationOptions): OptionViolation<keyof DurationOptions>[] {
  requireOptions(options);
  const step = options.multipleOf;
  const stepFault = step === undefined ? undefined : durationFault(step, 'multipleOf');
  // Judged first, though listed last, so that a bound of another type is a TypeError before any
  // is compared.
  const outOfRange = boundsOutOfRange(options, DURATION);
  const out: OptionViolation<keyof DurationOptions>[] = [
    ...boundConflicts(options, DURATION),
    ...fractionDigitsOutOfRange(options.fractionDigits),
  ];
  const notPositive = step !== undefined && step.nanoseconds <= 0n;
  if (notPositive) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message:
        stepFault ?? `multipleOf ${writeDuration(step)} is not greater than zero, and a step is`,
    });
  }
  out.push(...outOfRange);
  if (stepFault !== undefined && !notPositive) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: stepFault,
    });
  }
  return out;
}

/**
 * Every option of `options` that no duration parser can be built with, none where one can:
 * first the bounds that conflict, both forms of the lower side, both of the upper, then a range
 * left empty; then `fractionDigits` out of its range; then `multipleOf` not greater than zero;
 * then each duration whose magnitude is past 2^63 - 1 nanoseconds, in the order `min`,
 * `exclusiveMin`, `max`, `exclusiveMax`, `multipleOf`. An option is listed once.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a duration by
 *   its types, or `fractionDigits` is not a number
 */
export function durationOptionViolations(
  options: DurationOptions,
): readonly OptionViolation<keyof DurationOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
}

/**
 * Makes a parser that admits only the durations within the bounds, on the fraction grid and of
 * the step given. With no option set it admits every duration, as `parseDuration` does.
 *
 * @throws RangeError at the first of the violations `durationOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a duration by
 *   its types, or `fractionDigits` is not a number
 */
export function durationParser(options: DurationOptions = {}): DurationParser {
  requireNone(violationsOf(options));
  const bounds = resolvedBounds(options, DURATION);
  const fractionDigits = options.fractionDigits;
  const grid = BigInt(fractionStep(fractionDigits));
  const multipleOf =
    options.multipleOf === undefined ? undefined : DURATION.copy(options.multipleOf);
  const resolved: DurationOptions = Object.freeze({
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(multipleOf === undefined ? {} : { multipleOf }),
  });
  const judge = (duration: Duration): DurationConstraint | undefined => {
    const nanos = duration.nanoseconds;
    if (nanos % grid !== 0n) {
      return 'FRACTION_DIGITS';
    }
    const bound = brokenBound(duration, bounds, DURATION.order);
    if (bound !== undefined) {
      return bound;
    }
    return multipleOf !== undefined && nanos % multipleOf.nanoseconds !== 0n
      ? 'MULTIPLE_OF'
      : undefined;
  };
  const limitText = (broken: DurationConstraint): string => {
    if (broken === 'FRACTION_DIGITS') {
      return String(fractionDigits);
    }
    const limit = broken === 'MULTIPLE_OF' ? multipleOf : limitOf(bounds, broken);
    return limit === undefined ? '' : writeDuration(limit);
  };
  const tryParse = (text: string | Uint8Array): Duration | undefined => {
    const duration = tryParseDuration(text);
    return duration === undefined || judge(duration) !== undefined ? undefined : duration;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): Duration => {
      const duration = parseDuration(text);
      const broken = judge(duration);
      if (broken !== undefined) {
        throw new DurationConstraintError(
          broken,
          duration,
          refusal(broken, writeDuration(duration), limitText(broken)),
        );
      }
      return duration;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): DurationRefusal | undefined => {
      const duration = scanDuration(requireText(text), true);
      if ('reason' in duration) {
        return duration;
      }
      const broken = judge(duration);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken, duration });
    },
    violation: (duration: Duration): DurationConstraint | undefined => {
      required(duration, 'duration', durationFault);
      return judge(duration);
    },
    options: resolved,
  });
}
