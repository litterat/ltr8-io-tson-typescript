import type { Decimal } from './decimal.js';
import type { NumberConstraint } from './errors.js';
import { compareExact, digitCount, exactOf, leadingPlace, signOf, type Exact } from './exact.js';

/**
 * The values a parser admits, each an exact decimal and each unset where it is absent:
 *
 * - `min`: the least value admitted.
 * - `exclusiveMin`: the value every value admitted is greater than.
 * - `max`: the greatest value admitted.
 * - `exclusiveMax`: the value every value admitted is less than.
 * - `multipleOf`: admits only an integer multiple of it, `0.01` for a price. Greater than zero.
 *
 * A bound is a {@link Decimal} and never a `number`, which holds neither `0.1` nor an integer
 * past 2^53: `decimalFromBigInt` makes one of an integer, and a parser's `parseDecimal` one of
 * a text.
 */
export interface NumberConstraintOptions {
  readonly min?: Decimal;
  readonly exclusiveMin?: Decimal;
  readonly max?: Decimal;
  readonly exclusiveMax?: Decimal;
  readonly multipleOf?: Decimal;
}

/**
 * What is wrong with options that make no parser, as {@link numberOptionViolations} reports it:
 *
 * - `OUT_OF_RANGE`: `multipleOf` is zero or less, and a step is greater than zero.
 * - `CONFLICT`: {@link NumberOptionViolation.option} and {@link NumberOptionViolation.other}
 *   admit no value between them: `exclusiveMin` set with `min` or `exclusiveMax` with `max`, a
 *   lower bound is one or the other; the lower bound greater than the upper; the two bounds one
 *   value that the exclusive one excludes; or no integer multiple of `multipleOf` within the
 *   bounds, where `other` is the lower bound.
 */
export type NumberOptionRule = 'OUT_OF_RANGE' | 'CONFLICT';

/** One reason options make no parser, as frozen plain data. */
export interface NumberOptionViolation {
  /** What is wrong. */
  readonly rule: NumberOptionRule;
  /**
   * The option at fault, named as the options object spells it: the exclusive bound of a side
   * set twice, `multipleOf` where it is not positive or has no multiple within the bounds, the
   * lower bound found above the upper, and the exclusive bound that excludes the one value the
   * bounds are.
   */
  readonly option: keyof NumberConstraintOptions;
  /** For `CONFLICT`: the option it admits no value with. Absent otherwise. */
  readonly other?: keyof NumberConstraintOptions;
  /** The index of a list entry at fault: never present, no option being a list. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

const BOUNDS = Object.freeze(['min', 'exclusiveMin', 'max', 'exclusiveMax', 'multipleOf'] as const);

/** The bounds that are set, each checked to be a decimal, as frozen copies in a frozen object. */
export function settledBounds(options: NumberConstraintOptions): NumberConstraintOptions {
  const given: unknown = options;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError('options must be an object');
  }
  const settled: { -readonly [K in keyof NumberConstraintOptions]: Decimal } = {};
  for (const option of BOUNDS) {
    const value: unknown = options[option];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'object' || value === null) {
      throw new TypeError(`${option} must be a decimal`);
    }
    const { unscaled, exponent } = value as { unscaled?: unknown; exponent?: unknown };
    if (typeof unscaled !== 'bigint' || typeof exponent !== 'number') {
      throw new TypeError(`${option} must be a decimal: a bigint and an exponent`);
    }
    if (!Number.isSafeInteger(exponent)) {
      throw new TypeError(`${option} must be a decimal whose exponent is a safe integer`);
    }
    // Adding 0 makes the exponent written -0 the zero every other is.
    settled[option] = Object.freeze({ unscaled, exponent: exponent + 0 });
  }
  return Object.freeze(settled);
}

/** A decimal as a message shows it: its digits, and its exponent where it has one. */
function shown(value: Decimal): string {
  return value.exponent === 0
    ? value.unscaled.toString()
    : `${value.unscaled.toString()}e${String(value.exponent)}`;
}

/**
 * Every reason `options` admit no value, in the order they are judged: a lower bound set twice,
 * an upper bound set twice, a `multipleOf` that is not positive, and then, of a lower and an
 * upper bound each set once, the lower above the upper, the two one value that an exclusive
 * bound excludes, or no multiple of a positive `multipleOf` within them. Empty where
 * `numberParser` makes a parser of them.
 *
 * Bounds that admit only fractions, a `min` of 0.2 under a `max` of 0.8, are no violation: a
 * read of an integer then refuses every value.
 *
 * No power of ten an option's exponent states is multiplied out, so options of any exponent are
 * judged at the cost of their digits.
 *
 * @returns a new array of frozen violations, which the caller may change
 * @throws TypeError if `options` is not an object, or a bound is set and is not a decimal: a
 *   `bigint` and an exponent that is a safe integer
 */
export function numberOptionViolations(
  options: NumberConstraintOptions = {},
): NumberOptionViolation[] {
  const { min, exclusiveMin, max, exclusiveMax, multipleOf } = settledBounds(options);
  const violations: NumberOptionViolation[] = [];
  if (min !== undefined && exclusiveMin !== undefined) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'exclusiveMin',
        other: 'min',
        message: `min ${shown(min)} and exclusiveMin ${shown(exclusiveMin)} are both set, and a lower bound is one or the other`,
      }),
    );
  }
  if (max !== undefined && exclusiveMax !== undefined) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'exclusiveMax',
        other: 'max',
        message: `max ${shown(max)} and exclusiveMax ${shown(exclusiveMax)} are both set, and an upper bound is one or the other`,
      }),
    );
  }
  const positive = multipleOf !== undefined && multipleOf.unscaled > 0n;
  if (multipleOf !== undefined && !positive) {
    violations.push(
      Object.freeze({
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: `multipleOf ${shown(multipleOf)} is not greater than zero, and a step is`,
      }),
    );
  }
  // A side set twice has no one bound to hold against the other side.
  const lowerOption = exclusiveMin === undefined ? 'min' : 'exclusiveMin';
  const upperOption = exclusiveMax === undefined ? 'max' : 'exclusiveMax';
  const lower = min === undefined ? exclusiveMin : exclusiveMin === undefined ? min : undefined;
  const upper = max === undefined ? exclusiveMax : exclusiveMax === undefined ? max : undefined;
  if (lower === undefined || upper === undefined) {
    return violations;
  }
  const bounds = `${lowerOption} ${shown(lower)} and ${upperOption} ${shown(upper)}`;
  const lowerExclusive = lowerOption === 'exclusiveMin';
  const upperExclusive = upperOption === 'exclusiveMax';
  const order = compareExact(exactOf(lower), exactOf(upper));
  if (order > 0) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: lowerOption,
        other: upperOption,
        message: `${bounds} leave nothing between them: the lower is greater than the upper`,
      }),
    );
  } else if (order === 0 && (lowerExclusive || upperExclusive)) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: lowerExclusive ? lowerOption : upperOption,
        other: lowerExclusive ? upperOption : lowerOption,
        message: `${bounds} leave nothing between them: they are one value, which an exclusive bound excludes`,
      }),
    );
  } else if (
    multipleOf !== undefined &&
    positive &&
    !holdsMultiple(
      exactOf(lower),
      lowerExclusive,
      exactOf(upper),
      upperExclusive,
      stepOf(multipleOf),
    )
  ) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'multipleOf',
        other: lowerOption,
        message: `${bounds} leave no multiple of multipleOf ${shown(multipleOf)} between them`,
      }),
    );
  }
  return violations;
}

/**
 * A `multipleOf` as `unscaled` times ten to the power `exponent`, `unscaled` ending in no zero,
 * with the greater of the counts of twos and of fives among its factors: no power of ten past
 * that count changes what `unscaled` divides.
 */
interface Step {
  readonly unscaled: bigint;
  readonly exponent: bigint;
  readonly twosFives: bigint;
}

/** How many times `factor` divides `value`, which is not zero. */
function timesDivided(value: bigint, factor: bigint): bigint {
  let count = 0n;
  let rest = value;
  while (rest % factor === 0n) {
    rest /= factor;
    count += 1n;
  }
  return count;
}

/** The step of a `multipleOf` that is greater than zero. */
function stepOf(multipleOf: Decimal): Step {
  const zeros = timesDivided(multipleOf.unscaled, 10n);
  const unscaled = multipleOf.unscaled / 10n ** zeros;
  const twos = timesDivided(unscaled, 2n);
  const fives = timesDivided(unscaled, 5n);
  return {
    unscaled,
    exponent: BigInt(multipleOf.exponent) + zeros,
    twosFives: twos > fives ? twos : fives,
  };
}

/**
 * Whether `value` is an integer multiple of the step: whether the step's digits divide the
 * value's, once the two are at one exponent. Neither is brought there by a power of ten longer
 * than the verdict needs, so an exponent of any size costs nothing.
 */
function isMultiple(value: Exact, step: Step): boolean {
  if (value.unscaled === 0n) {
    return true;
  }
  const places = value.exponent - step.exponent;
  if (places >= 0n) {
    const needed = places < step.twosFives ? places : step.twosFives;
    return (value.unscaled * 10n ** needed) % step.unscaled === 0n;
  }
  // The step times ten to that many places divides no value of fewer digits than the places.
  if (-places >= BigInt(digitCount(value.unscaled))) {
    return false;
  }
  return value.unscaled % (step.unscaled * 10n ** -places) === 0n;
}

/** Ten to the power `exponent`, which is not negative, modulo `modulus`, by squaring. */
function powerOfTenModulo(exponent: bigint, modulus: bigint): bigint {
  let result = 1n % modulus;
  let base = 10n % modulus;
  let rest = exponent;
  while (rest > 0n) {
    if ((rest & 1n) === 1n) {
      result = (result * base) % modulus;
    }
    base = (base * base) % modulus;
    rest >>= 1n;
  }
  return result;
}

/**
 * Whether an integer multiple of the step lies within the bounds, where the lower is less than
 * the upper, or equal to it with both inclusive.
 *
 * The three may be written with exponents far apart, a step of 3 under bounds of `1e1000000`, so
 * the multiples nearest the bounds are found from remainders and no quotient is formed.
 */
function holdsMultiple(
  lower: Exact,
  lowerExclusive: boolean,
  upper: Exact,
  upperExclusive: boolean,
  step: Step,
): boolean {
  const signLower = signOf(lower.unscaled);
  const signUpper = signOf(upper.unscaled);
  // Zero is a multiple of every step.
  if (
    (signLower < 0 && signUpper > 0) ||
    (signLower === 0 && !lowerExclusive) ||
    (signUpper === 0 && !upperExclusive)
  ) {
    return true;
  }
  // The bounds are on one side of zero, and are mirrored where it is the negative one: `lo` is
  // zero or more, `up` is above zero, and `lo` is zero only where it is exclusive.
  const mirrored = signUpper <= 0;
  const lo = mirrored ? { unscaled: -upper.unscaled, exponent: upper.exponent } : lower;
  const loExclusive = mirrored ? upperExclusive : lowerExclusive;
  const up = mirrored ? { unscaled: -lower.unscaled, exponent: lower.exponent } : upper;
  const upExclusive = mirrored ? lowerExclusive : upperExclusive;
  const stepValue: Exact = { unscaled: step.unscaled, exponent: step.exponent };

  // The least multiple above zero is the step itself.
  const stepToUp = compareExact(stepValue, up);
  if (stepToUp > 0 || (stepToUp === 0 && upExclusive)) {
    return false;
  }
  const stepToLo = lo.unscaled === 0n ? 1 : compareExact(stepValue, lo);
  if (stepToLo > 0 || (stepToLo === 0 && !loExclusive)) {
    return true;
  }
  // The step is at most `lo`. Bounds whose leading digits are two places apart are further
  // apart than nine times `lo`, and so than the step.
  if (leadingPlace(up) - leadingPlace(lo) >= 2n) {
    return true;
  }
  // The bounds are now within two places of each other, so one exponent for both costs no more
  // than their digits; and the step, at most `lo`, is brought to it at the same cost where its
  // exponent is the greater.
  const boundsExponent = lo.exponent < up.exponent ? lo.exponent : up.exponent;
  const loUnits = lo.unscaled * 10n ** (lo.exponent - boundsExponent);
  const upUnits = up.unscaled * 10n ** (up.exponent - boundsExponent);
  const exponent = step.exponent < boundsExponent ? step.exponent : boundsExponent;
  const stepUnits = step.unscaled * 10n ** (step.exponent - exponent);
  // Where the step's exponent is the lesser, by any distance, the bounds are counted in its
  // units by their remainders alone.
  const scale = powerOfTenModulo(boundsExponent - exponent, stepUnits);
  const loRemainder = ((loUnits % stepUnits) * scale) % stepUnits;
  const upRemainder = ((upUnits % stepUnits) * scale) % stepUnits;
  // How far the first multiple admitted is above `lo`, and the last below `up`.
  const aboveLo = loExclusive ? stepUnits - loRemainder : (stepUnits - loRemainder) % stepUnits;
  const belowUp = upExclusive && upRemainder === 0n ? stepUnits : upRemainder;
  return (
    compareExact(
      { unscaled: upUnits - loUnits, exponent: boundsExponent },
      { unscaled: aboveLo + belowUp, exponent },
    ) >= 0
  );
}

/** The bounds and the step a parser judges a value by, prepared once. */
export interface Constraints {
  readonly lower?: Exact;
  readonly lowerConstraint: 'MIN' | 'EXCLUSIVE_MIN';
  readonly upper?: Exact;
  readonly upperConstraint: 'MAX' | 'EXCLUSIVE_MAX';
  readonly step?: Step;
}

/** The constraints of settled options that hold together, or `undefined` where none is set. */
export function constraintsOf(options: NumberConstraintOptions): Constraints | undefined {
  const lower = options.min ?? options.exclusiveMin;
  const upper = options.max ?? options.exclusiveMax;
  if (lower === undefined && upper === undefined && options.multipleOf === undefined) {
    return undefined;
  }
  return {
    ...(lower === undefined ? {} : { lower: exactOf(lower) }),
    lowerConstraint: options.exclusiveMin === undefined ? 'MIN' : 'EXCLUSIVE_MIN',
    ...(upper === undefined ? {} : { upper: exactOf(upper) }),
    upperConstraint: options.exclusiveMax === undefined ? 'MAX' : 'EXCLUSIVE_MAX',
    ...(options.multipleOf === undefined ? {} : { step: stepOf(options.multipleOf) }),
  };
}

/**
 * The first constraint an exact value breaks, the lower bound, then the upper, then the step, or
 * `undefined` where every one admits it.
 */
export function judge(
  constraints: Constraints | undefined,
  value: Exact,
): NumberConstraint | undefined {
  if (constraints === undefined) {
    return undefined;
  }
  const { lower, upper, step } = constraints;
  if (lower !== undefined) {
    const order = compareExact(value, lower);
    if (constraints.lowerConstraint === 'EXCLUSIVE_MIN' ? order <= 0 : order < 0) {
      return constraints.lowerConstraint;
    }
  }
  if (upper !== undefined) {
    const order = compareExact(value, upper);
    if (constraints.upperConstraint === 'EXCLUSIVE_MAX' ? order >= 0 : order > 0) {
      return constraints.upperConstraint;
    }
  }
  return step !== undefined && !isMultiple(value, step) ? 'MULTIPLE_OF' : undefined;
}

/**
 * The first constraint a value that is no number breaks. `NaN` lies within no bound, an infinity
 * lies beyond every bound on its side and within every bound on the other, and none of the three
 * is a multiple.
 */
export function judgeSpecial(
  constraints: Constraints | undefined,
  value: number,
): NumberConstraint | undefined {
  if (constraints === undefined) {
    return undefined;
  }
  if (constraints.lower !== undefined && !(value > 0)) {
    return constraints.lowerConstraint;
  }
  if (constraints.upper !== undefined && !(value < 0)) {
    return constraints.upperConstraint;
  }
  return constraints.step === undefined ? undefined : 'MULTIPLE_OF';
}
