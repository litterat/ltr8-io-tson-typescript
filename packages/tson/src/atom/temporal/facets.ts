/**
 * What the five temporal atoms share in turning a constructor's facets into the options of a
 * datetime-library parser, and a value an option refuses into a validation error (§5.5, §5.7).
 *
 * An ordered family's bounds are two field groups, `( min | exclusive_min )?` and
 * `( max | exclusive_max )?`. They are given to the library as they stand, which judges them in
 * the order `min`, `exclusive_min`, `max`, `exclusive_max` over the family's own order, and the
 * wording of each refusal is written once here.
 */

import { TsonAtomValidationError, TsonInternalError } from '../../core/errors.js';
import { quote } from '../../unicode-units/index.js';

/** The bound a value broke, as the library names it. */
export type Bound = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/** The limits one atom body states; each end holds at most one of its pair. */
export interface Bounds<T> {
  readonly min?: T;
  readonly exclusiveMin?: T;
  readonly max?: T;
  readonly exclusiveMax?: T;
}

const RELATION: Readonly<Record<Bound, string>> = {
  MIN: '>= ',
  EXCLUSIVE_MIN: '> ',
  MAX: '<= ',
  EXCLUSIVE_MAX: '< ',
};

/** A date, a time and a datetime are before or after a limit. */
const CHRONOLOGICAL: Readonly<Record<Bound, string>> = {
  MIN: 'is before the minimum ',
  EXCLUSIVE_MIN: 'must be strictly greater than ',
  MAX: 'is after the maximum ',
  EXCLUSIVE_MAX: 'must be strictly less than ',
};

/** A duration and a period are less or greater than one. */
const SPAN: Readonly<Record<Bound, string>> = {
  MIN: 'is less than the minimum ',
  EXCLUSIVE_MIN: 'must be strictly greater than ',
  MAX: 'is greater than the maximum ',
  EXCLUSIVE_MAX: 'must be strictly less than ',
};

/** The bounds a body states, each as `convert` makes it, and no key for one it does not state. */
export function boundsOf<S, T>(facets: Bounds<S>, convert: (bound: S) => T): Bounds<T> {
  const { min, exclusiveMin, max, exclusiveMax } = facets;
  return {
    ...(min === undefined ? {} : { min: convert(min) }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin: convert(exclusiveMin) }),
    ...(max === undefined ? {} : { max: convert(max) }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax: convert(exclusiveMax) }),
  };
}

/**
 * The limit `bound` names among `bounds`.
 *
 * @throws TsonInternalError if it is not set, which a bound reported broken is
 */
export function limitOf<T>(bounds: Bounds<T>, bound: Bound): T {
  const limit = {
    MIN: bounds.min,
    EXCLUSIVE_MIN: bounds.exclusiveMin,
    MAX: bounds.max,
    EXCLUSIVE_MAX: bounds.exclusiveMax,
  }[bound];
  if (limit === undefined) {
    throw new TsonInternalError(`a value broke the bound ${bound}, which is not set`);
  }
  return limit;
}

/**
 * Builds a library parser from a body's facets. A body whose facets admit no value, or state a
 * limit that is no value of the atom, is refused by the coherence check before a reader is built
 * (§5.7), so the library refusing them here is an invariant broken.
 *
 * @throws TsonInternalError if the library refuses the options
 */
export function coherent<P>(typeRef: string, build: () => P): P {
  try {
    return build();
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new TsonInternalError(
      `a facet of '${typeRef}' reached a reader without its coherence check: ${e.message}`,
      { cause: e },
    );
  }
}

/** A date, a time or a datetime outside a bound; `limit` is the bound as the atom writes it. */
export function chronologicalBound(
  typeRef: string,
  text: string,
  bound: Bound,
  limit: string,
): TsonAtomValidationError {
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} ${CHRONOLOGICAL[bound]}${limit}`,
    `${RELATION[bound]}${limit}`,
  );
}

/** A duration or a period outside a bound; `limit` is the bound as the atom writes it. */
export function spanBound(
  typeRef: string,
  text: string,
  bound: Bound,
  limit: string,
): TsonAtomValidationError {
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} ${SPAN[bound]}${limit}`,
    `${RELATION[bound]}${limit}`,
  );
}

/** A duration or a period that is no multiple of `multiple_of`; `step` is it as the atom writes it. */
export function offStep(typeRef: string, text: string, step: string): TsonAtomValidationError {
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} is not a multiple of ${step}`,
    `a multiple of ${step}`,
  );
}

/**
 * A value that is not a whole number of 10^-N seconds under `fraction_digits: N` (§5.5), which
 * bounds the value and never a spelling. `cite` is appended to the message: the section, where
 * the atom's message names it.
 */
export function offGrid(
  typeRef: string,
  text: string,
  fractionDigits: bigint,
  cite: string,
): TsonAtomValidationError {
  const digits = fractionDigits.toString();
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} is not a whole number of 10^-${digits} seconds${cite}`,
    `on the fraction-digits-${digits} grid`,
  );
}
