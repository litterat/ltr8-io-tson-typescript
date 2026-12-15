/**
 * Parses and validates against `numeric.rational_type` constructor (§5.6's `rational` atom)
 * -- the port of `atom/RationalParser.java`.
 *
 * Accepts only the `rational` grammar form (§7.6) -- `"2/3"`, always quoted in practice since `/`
 * is outside the unquoted token profile (§7.1). This doesn't check {@link AtomToken.form} itself,
 * matching every other atom here (§5.2: "whether quoting is required is a lexical property of the
 * content, not of the atom").
 *
 * **Not normalised, but compared by value** (`value/types.ts`'s own `Rational` doc, pinned by the
 * conformance suite's `rational-negative-and-unreduced` vector): `numerator`/`denominator` are
 * preserved exactly as written, and every ordering/`multiple_of` check below compares by exact
 * value via cross-multiplication (`a/b` vs `c/d` as `a*d` vs `c*b`, the number library's
 * `compareRationals`), never by first reducing either side -- `-2/4` and `-1/2` compare equal
 * without either being rewritten.
 */

import { TsonAtomParseError, TsonAtomValidationError } from '../../core/errors.js';
import { DATA_NUMBERS } from '../../base/dataNumbers.js';
import { compareRationals, rationalFormToRational, rationalText } from '../../number/index.js';
import type { RationalType } from '../../schema/meta/atoms-numeric.js';
import type { Rational } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { quote } from '../../unicode-units/index.js';

/**
 * Builds the `AtomType` for one fully-parameterised `rational_type` instance -- `rational =>
 * !rational_type {}` is the unconstrained case, `createRationalParser('rational', { kind:
 * 'rational_type' })`. See {@link createIntegerParser} for why `typeRef` is required explicitly.
 */
export function createRationalParser(
  typeRef: string,
  constraints: RationalType,
): AtomType<Rational> {
  function read(token: AtomToken): Rational {
    const text = token.text;
    const form = DATA_NUMBERS.tryParseRational(text);
    if (form === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid rational -- expected numerator/denominator, e.g. "2/3" (§7.6)`,
        'a rational form',
      );
    }
    const value: Rational = rationalFormToRational(form);
    validate(value, text);
    return value;
  }

  function validate(value: Rational, text: string): void {
    const { min, exclusiveMin, max, exclusiveMax, multipleOf } = constraints;
    if (min !== undefined && compareRationals(value, min) < 0) {
      const bound = rationalText(min);
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is less than the minimum ${bound}`,
        `>= ${bound}`,
      );
    }
    if (exclusiveMin !== undefined && compareRationals(value, exclusiveMin) <= 0) {
      const bound = rationalText(exclusiveMin);
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} must be strictly greater than ${bound}`,
        `> ${bound}`,
      );
    }
    if (max !== undefined && compareRationals(value, max) > 0) {
      const bound = rationalText(max);
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is greater than the maximum ${bound}`,
        `<= ${bound}`,
      );
    }
    if (exclusiveMax !== undefined && compareRationals(value, exclusiveMax) >= 0) {
      const bound = rationalText(exclusiveMax);
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} must be strictly less than ${bound}`,
        `< ${bound}`,
      );
    }
    if (multipleOf !== undefined) {
      // value / m = (a/b) / (c/d) = (a*d) / (b*c) -- an integer iff (a*d) mod (b*c) == 0 (b*c is
      // always positive, both denominators being positive by construction).
      const lhs = value.numerator * multipleOf.denominator;
      const rhs = value.denominator * multipleOf.numerator;
      if (rhs === 0n || lhs % rhs !== 0n) {
        const of = rationalText(multipleOf);
        throw new TsonAtomValidationError(
          typeRef,
          `${quote(text)} is not a multiple of ${of}`,
          `a multiple of ${of}`,
        );
      }
    }
  }

  return {
    read,
    write: rationalText,
  };
}
