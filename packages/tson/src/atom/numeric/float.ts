/**
 * Parses and validates against `numeric.float_type` constructor (§5.6's `float32`/`float64`
 * atoms -- SQL's approximate tier, IEEE 754-2019) -- the port of `atom/FloatParser.java`.
 *
 * Accepts `integer`/`float`/`hex-float`/`special-value` forms (§7.6) -- the integer atoms'
 * `based-integer` is *not* accepted here, and `hex-float` *is*, the reverse of
 * {@link createIntegerParser}'s/{@link createDecimalParser}'s accepted-forms sets.
 *
 * **A bound is judged on the exact value as written, before rounding**, by the number library's
 * parser built once from the constraints, as numeric.tn's `float_type` prescribes: under `max:
 * 0.1` the text `0.1` is admitted though the nearest binary64 is above it, and
 * `0.10000000000000000001` refused though it rounds to that same binary64. A bound orders the
 * infinities and admits no NaN, so `allow_nan` decides NaN only where no bound is written. The
 * four `allow_` facets are judged on the rounded value, after the bounds.
 *
 * **Host representation is a plain `number` at both widths** -- JS has one floating-point type,
 * so `binary32`'s narrower grid is a `number` the number library's `parseBinary32` answers, not
 * a distinct host type the way Java's `Float`/`Double` split demands.
 *
 * **A `binary32` is rounded twice.** The reference reads `binary32` text with `Float.parseFloat`,
 * one rounding from the exact value. ECMAScript has no such conversion, only a text-to-binary64
 * read and `Math.fround`, so the number library reads to the nearest binary64 and rounds that to
 * the nearest binary32: at a binary32 halfway case that is not a binary64 one, a text can land
 * one ULP from the reference's answer (`0x1.000001000000001p0` is 1 here). The library's hub
 * lists the difference until the library carries its own conversion, which this atom then
 * reads through unchanged.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import { lengthRefusal } from '../../core/limits.js';
import { DATA_NUMBERS, NUMBER_MAX_LENGTH } from '../../base/dataNumbers.js';
import {
  floatText,
  numberParser,
  type Decimal as NumberDecimal,
  type NumberConstraint,
  type NumberParser,
  type NumberRefusal,
} from '@ltr8/number';
import type { Decimal } from '../../schema/meta/algebra.js';
import type { FloatFormat, FloatType } from '../../schema/meta/atoms-numeric.js';
import type { AtomToken, AtomType } from '../contract.js';
import { decimalOf, writeDecimal } from './decimalMath.js';
import { quote } from '@ltr8/unicode-units';

const FLOAT32_MIN_NORMAL = 2 ** -126;
const FLOAT64_MIN_NORMAL = 2 ** -1022;

/** The forms this family reads, as a refusal states them. */
const FORMS = 'an integer, float, hex-float or special-value form';

/**
 * §7.6's `special-value` spelling (`.nan`/`+.inf`/`-.inf`) for the non-finite cases, `-0.0`/`0.0`
 * for signed zero, and otherwise the shortest decimal that reads back to the exact same `number`,
 * with a `.0` appended whenever that text would otherwise look like an `integer` production
 * (§7.6) -- a token's *form* is information too: an unannotated `12` and `12.0` both narrow back
 * to this same `number` (§5.6), yet only the second re-narrows to the `float` grammar form
 * (§4.3/§4.5) an untyped write of this value must preserve. It is the number library's
 * `floatText`. See this module's own TSDoc for why matching `Float.toString()`'s narrower
 * binary32-shortest text is not attempted here.
 */
export function writeFloat(value: number): string {
  return floatText(value);
}

function isSubnormal(value: number, format: FloatFormat): boolean {
  const magnitude = Math.abs(value);
  if (magnitude === 0) return false;
  return magnitude < (format === 'BINARY32' ? FLOAT32_MIN_NORMAL : FLOAT64_MIN_NORMAL);
}

/**
 * The library's parser of the constraints' bounds.
 *
 * @throws TsonInternalError where the bounds admit no value, which the coherence check of a
 *   schema's atoms refuses before a reader of them is built
 */
function parserOf(typeRef: string, constraints: FloatType): NumberParser {
  const bound = (facet: Decimal | undefined): NumberDecimal | undefined =>
    facet === undefined ? undefined : decimalOf(facet);
  const min = bound(constraints.min);
  const exclusiveMin = bound(constraints.exclusiveMin);
  const max = bound(constraints.max);
  const exclusiveMax = bound(constraints.exclusiveMax);
  try {
    return numberParser({
      grammar: DATA_NUMBERS,
      ...(min === undefined ? {} : { min }),
      ...(exclusiveMin === undefined ? {} : { exclusiveMin }),
      ...(max === undefined ? {} : { max }),
      ...(exclusiveMax === undefined ? {} : { exclusiveMax }),
    });
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new TsonInternalError(
      `'${typeRef}': a float bound reached a reader without its coherence check -- ${e.message}`,
      { cause: e },
    );
  }
}

/**
 * Builds the `AtomType` for one fully-parameterised `float_type` instance -- e.g. `float32 =>
 * !float_type { format: BINARY32 }`. See {@link createIntegerParser} for why `typeRef` is
 * required explicitly rather than derived the way `FloatParser.java`'s own `typeName()` derives
 * it from `format` -- kept uniform across every numeric factory in this directory rather than
 * exploiting the one field that happens to be available here.
 *
 * @throws TsonInternalError where the bounds admit no value
 */
export function createFloatParser(typeRef: string, constraints: FloatType): AtomType<number> {
  const parser = parserOf(typeRef, constraints);
  const binary32 = constraints.format === 'BINARY32';

  /** A text that is no number of this family's forms: a based-integer is told from one of none. */
  function notAForm(text: string): TsonAtomParseError {
    if (DATA_NUMBERS.tryParse(text)?.kind === 'BASED_INTEGER') {
      return new TsonAtomParseError(
        typeRef,
        `${quote(text)} (a based-integer/hex/octal/binary whole number) is not accepted here -- only integer, float, hex-float, and special-value forms are (§5.6)`,
        FORMS,
      );
    }
    return new TsonAtomParseError(
      typeRef,
      `${quote(text)} does not match integer, float, hex-float, or special-value (§5.6)`,
      FORMS,
    );
  }

  /** A bound the value as written breaks; NaN, which breaks every bound, is worded for none. */
  function outside(text: string, constraint: NumberConstraint): Error {
    const nan = text.endsWith('n');
    const broken = (words: string, relation: string, facet: Decimal | undefined): Error => {
      const bound = writeDecimal(decimalOf(facet ?? { unscaledValue: 0n, scale: 0 }));
      return new TsonAtomValidationError(
        typeRef,
        nan
          ? `${quote(text)} is NaN, which no bound admits (${relation} ${bound})`
          : `${quote(text)}${words}${bound}`,
        `${relation} ${bound}`,
      );
    };
    switch (constraint) {
      case 'MIN':
        return broken(' is less than the minimum ', '>=', constraints.min);
      case 'EXCLUSIVE_MIN':
        return broken(' must be strictly greater than ', '>', constraints.exclusiveMin);
      case 'MAX':
        return broken(' is greater than the maximum ', '<=', constraints.max);
      case 'EXCLUSIVE_MAX':
        return broken(' must be strictly less than ', '<', constraints.exclusiveMax);
      default:
        return new TsonInternalError(
          `'${typeRef}': ${constraint} refused a float read with no such option`,
        );
    }
  }

  /** The library's refusal as this family's error. */
  function refused(text: string, refusal: NumberRefusal | undefined): Error {
    if (refusal === undefined) {
      return new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
    }
    if (!('constraint' in refusal)) return notAForm(text);
    if (refusal.constraint === 'MAX_LENGTH') {
      return lengthRefusal('number', 'number', refusal.bound ?? NUMBER_MAX_LENGTH);
    }
    return outside(text, refusal.constraint);
  }

  /**
   * The value at this format's precision. The grammar's `number` takes a `based-integer` as a
   * number, which is refused here; a `hex-float` is no `number` of it, and is read apart.
   */
  function readValue(text: string): number {
    const form = DATA_NUMBERS.tryParse(text);
    if (form?.kind === 'BASED_INTEGER') throw notAForm(text);
    if (form !== undefined) {
      const value = binary32 ? parser.tryParseBinary32(text) : parser.tryParseNumber(text);
      if (value !== undefined) return value;
      throw refused(text, binary32 ? parser.binary32Refusal(text) : parser.numberRefusal(text));
    }
    const value = binary32 ? parser.tryParseHexFloat32(text) : parser.tryParseHexFloat(text);
    if (value !== undefined) return value;
    throw refused(text, binary32 ? parser.hexFloat32Refusal(text) : parser.hexFloatRefusal(text));
  }

  /** The four `allow_` facets, on the rounded value. */
  function validate(value: number, text: string): void {
    if (Number.isNaN(value)) {
      if (!constraints.allowNan) {
        throw new TsonAtomValidationError(
          typeRef,
          `${quote(text)} is NaN, not permitted (allow_nan: false)`,
          'not NaN',
        );
      }
      return;
    }
    if (!Number.isFinite(value)) {
      if (!constraints.allowInfinity) {
        throw new TsonAtomValidationError(
          typeRef,
          `${quote(text)} is infinite, not permitted (allow_infinity: false)`,
          'a finite value',
        );
      }
      return;
    }
    if (!constraints.allowNegativeZero && Object.is(value, -0)) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is negative zero, not permitted (allow_negative_zero: false)`,
        'not negative zero',
      );
    }
    if (!constraints.allowSubnormal && isSubnormal(value, constraints.format)) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is a subnormal value, not permitted (allow_subnormal: false)`,
        'not a subnormal value',
      );
    }
  }

  return {
    read(token: AtomToken) {
      const value = readValue(token.text);
      validate(value, token.text);
      return value;
    },
    write: writeFloat,
  };
}
