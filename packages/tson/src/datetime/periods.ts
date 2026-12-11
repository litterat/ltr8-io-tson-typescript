import {
  PeriodConstraintError,
  spanSyntaxError,
  type PeriodConstraint,
  type PeriodRefusal,
  type SpanSyntaxRefusal,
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
import { scanPeriod } from './spanGrammar.js';
import { requirePeriodText, writePeriod } from './text.js';
import { periodFault, required, type Period } from './values.js';

/**
 * The options of a period parser, each unset where it is absent. A bound is a period, and the
 * bounds compare numbers of months: `P1Y` and `P12M` are one bound.
 */
export interface PeriodOptions {
  /** The least period admitted. */
  readonly min?: Period;
  /** The period every period admitted is greater than. */
  readonly exclusiveMin?: Period;
  /** The greatest period admitted. */
  readonly max?: Period;
  /** The period every period admitted is less than. */
  readonly exclusiveMax?: Period;
  /**
   * Admits only a period whose months, sign ignored, are a whole multiple of this one's, which
   * are more than zero. Zero is a multiple of every step.
   */
  readonly multipleOf?: Period;
}

/**
 * Reads a period as `parsePeriod` does and judges it against its options: its lower bound, `min`
 * or `exclusiveMin`, then its upper, `max` or `exclusiveMax`, then `multipleOf`. Frozen, and its
 * functions are called with or without it as `this`.
 */
export interface PeriodParser {
  /**
   * The period `text` names, if the options admit it.
   *
   * @throws SpanSyntaxError if the text is not a period
   * @throws PeriodConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => Period;
  /** The period `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => Period | undefined;
  /** Whether `parse` would return a period. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a period: where the text is no period, the reason, index and detail a
   * `SpanSyntaxError` states, and where it is one and an option refuses it, the constraint and
   * the period a `PeriodConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => PeriodRefusal | undefined;
  /**
   * The first option `period` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `period` is not a period by its types
   * @throws RangeError if its months are out of their range
   */
  readonly violation: (period: Period) => PeriodConstraint | undefined;
  /** The options set, and no other; each period is a frozen copy of the one given. */
  readonly options: PeriodOptions;
}

const PERIOD: Kind<Period> = {
  fault: periodFault,
  order: (a, b) => a.months - b.months,
  text: writePeriod,
  copy: (period) => Object.freeze({ months: period.months }),
};

/**
 * Reads a period from its text: the part of RFC 3339 Appendix A's `duration` that is a span of
 * the calendar, which XML Schema 1.1 names `yearMonthDuration`. An optional `-`, then `P`, then
 * a number of years, a number of months, or both in that order: `P1Y`, `P6M`, `P1Y6M`. A number
 * has any count of digits, leading zeros among them, and no fraction; the designators are upper
 * case.
 *
 * A year is twelve months, so the value is a count of months and `P1Y6M` and `P18M` are one
 * period. A week, a day and a time part are refused, being no number of months: `parseDuration`
 * reads those. A period outside -2147483648 to 2147483647 months is refused with a reason of its
 * own.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the period the text names, frozen
 * @throws SpanSyntaxError if the text is not of the form, or is outside the range
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parsePeriod(text: string | Uint8Array): Period {
  const read = requireText(text);
  const period = scanPeriod(read, true);
  if ('reason' in period) {
    throw spanSyntaxError(period, read);
  }
  return period;
}

/**
 * The period `text` names, or undefined where `parsePeriod` would refuse it. It throws nothing:
 * what is neither a string nor a `Uint8Array` names no period.
 */
export function tryParsePeriod(text: string | Uint8Array): Period | undefined {
  return scanned(text, scanPeriod);
}

/** Whether `parsePeriod` would return a period. It throws nothing. */
export function isValidPeriod(text: string | Uint8Array): boolean {
  return tryParsePeriod(text) !== undefined;
}

/**
 * Why and where `parsePeriod` would refuse `text`, as data and without an error made, or
 * undefined where it would return a period. The answer is frozen, and is what the
 * `SpanSyntaxError` of `parsePeriod` states: the same reason, index and detail, the index
 * counting the UTF-16 units of a string and the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function periodRefusal(text: string | Uint8Array): SpanSyntaxRefusal | undefined {
  const period = scanPeriod(requireText(text), true);
  return 'reason' in period ? period : undefined;
}

/**
 * The period as text `parsePeriod` reads to the same period: `P`, the whole years and the months
 * left over, whichever are not zero; a `-` before a negative one; `P0M` for zero.
 *
 * @throws SpanTextError if its months are an integer outside -2147483648 to 2147483647, which
 *   no text reads to: reason `MONTHS_RANGE`
 * @throws RangeError if its months are no integer
 * @throws TypeError if `period` is not a period by its types
 */
export function periodText(period: Period): string {
  requirePeriodText(period, 'period');
  return writePeriod(period);
}

function violationsOf(options: PeriodOptions): OptionViolation<keyof PeriodOptions>[] {
  requireOptions(options);
  const step = options.multipleOf;
  const stepFault = step === undefined ? undefined : periodFault(step, 'multipleOf');
  const out: OptionViolation<keyof PeriodOptions>[] = [...boundsOutOfRange(options, PERIOD)];
  if (stepFault !== undefined) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: stepFault,
    });
  }
  out.push(...boundConflicts(options, PERIOD));
  if (step !== undefined && stepFault === undefined && step.months <= 0) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: `multipleOf ${writePeriod(step)} is not more than zero months, and a step is`,
    });
  }
  return out;
}

/**
 * Every option of `options` that no period parser can be built with, none where one can: first
 * each period whose months are out of their range, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`, `multipleOf`; then the bounds that conflict, both forms of the lower side,
 * both of the upper, then a range left empty; then `multipleOf` not more than zero. An option
 * is listed once.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, or a bound or `multipleOf` is not a period by
 *   its types
 */
export function periodOptionViolations(
  options: PeriodOptions,
): readonly OptionViolation<keyof PeriodOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
}

/**
 * Makes a parser that admits only the periods within the bounds and of the step given. With no
 * option set it admits every period, as `parsePeriod` does.
 *
 * @throws RangeError at the first of the violations `periodOptionViolations` answers
 * @throws TypeError if `options` is not an object, or a bound or `multipleOf` is not a period by
 *   its types
 */
export function periodParser(options: PeriodOptions = {}): PeriodParser {
  requireNone(violationsOf(options));
  const bounds = resolvedBounds(options, PERIOD);
  const multipleOf = options.multipleOf === undefined ? undefined : PERIOD.copy(options.multipleOf);
  const resolved: PeriodOptions = Object.freeze({
    ...bounds,
    ...(multipleOf === undefined ? {} : { multipleOf }),
  });
  const judge = (period: Period): PeriodConstraint | undefined => {
    const bound = brokenBound(period, bounds, PERIOD.order);
    if (bound !== undefined) {
      return bound;
    }
    return multipleOf !== undefined && period.months % multipleOf.months !== 0
      ? 'MULTIPLE_OF'
      : undefined;
  };
  const tryParse = (text: string | Uint8Array): Period | undefined => {
    const period = tryParsePeriod(text);
    return period === undefined || judge(period) !== undefined ? undefined : period;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): Period => {
      const period = parsePeriod(text);
      const broken = judge(period);
      if (broken !== undefined) {
        const limit = broken === 'MULTIPLE_OF' ? multipleOf : limitOf(bounds, broken);
        throw new PeriodConstraintError(
          broken,
          period,
          refusal(broken, writePeriod(period), limit === undefined ? '' : writePeriod(limit)),
        );
      }
      return period;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): PeriodRefusal | undefined => {
      const period = scanPeriod(requireText(text), true);
      if ('reason' in period) {
        return period;
      }
      const broken = judge(period);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken, period });
    },
    violation: (period: Period): PeriodConstraint | undefined => {
      required(period, 'period', periodFault);
      return judge(period);
    },
    options: resolved,
  });
}
