/**
 * Parses and validates against `numeric.float_type` constructor (§5.6's `float32`/`float64`
 * atoms -- SQL's approximate tier, IEEE 754-2019) -- the port of `atom/FloatParser.java`.
 *
 * Accepts `integer`/`float`/`hex-float`/`special-value` forms (§7.6) -- the integer atoms'
 * `based-integer` is *not* accepted here, and `hex-float` *is*, the reverse of
 * {@link createIntegerParser}'s/{@link createDecimalParser}'s accepted-forms sets.
 *
 * **Host representation is a plain `number` at both widths** -- JS has one floating-point type,
 * so `binary32`'s narrower grid is enforced by rounding *through* it (`Math.fround`), not by a
 * distinct host type the way Java's `Float`/`Double` split demands.
 *
 * **Known, accepted host-parser gap (mirrors `CONFORMANCE.md`'s own "accepted, unfixable gap"
 * entries).** The reference implementation parses `binary32` text directly via
 * `Float.parseFloat`, a single correctly-rounded text-to-binary32 conversion. JS has no such
 * primitive -- only a text-to-`double` parser (`Number(text)`, correctly rounded) and a
 * double-to-`float32` rounder (`Math.fround`). Composing them is therefore *two* roundings where
 * Java does one, which can rarely (at a binary32 halfway case that also isn't a binary64 halfway
 * case) land one ULP away from the true single-rounding result -- "double rounding". Writing a
 * from-scratch correctly-rounded decimal/hex-float-to-binary32 converter to close this is judged
 * not worth it at this stage, the same call `CONFORMANCE.md` makes for `!uri`'s RFC-revision gap
 * and `!time`'s leap-second gap.
 */

import { TsonAtomParseError, TsonAtomValidationError } from '../../core/errors.js';
import { DATA_NUMBERS } from '../../base/dataNumbers.js';
import {
  decimalToNumber,
  floatText,
  hexFloatFormToNumber,
  numberFormToNumber,
} from '../../number/index.js';
import type { FloatFormat, FloatType } from '../../schema/meta/atoms-numeric.js';
import type { AtomToken, AtomType } from '../contract.js';
import { decimalOf } from './decimalMath.js';

const FLOAT32_MIN_NORMAL = 2 ** -126;
const FLOAT64_MIN_NORMAL = 2 ** -1022;

/** Rounds `value` onto `format`'s IEEE 754-2019 grid -- a no-op for `BINARY64`, `number`'s own grid. */
function roundToFormat(value: number, format: FloatFormat): number {
  return format === 'BINARY32' ? Math.fround(value) : value;
}

function parseAtFormatPrecision(text: string, format: FloatFormat, typeRef: string): number {
  const form = DATA_NUMBERS.tryParse(text);
  if (form !== undefined) {
    if (form.kind === 'BASED_INTEGER') {
      throw new TsonAtomParseError(
        typeRef,
        `'${text}' (a based-integer/hex/octal/binary whole number) is not accepted here -- only integer, float, hex-float, and special-value forms are (§5.6)`,
        'an integer, float, hex-float or special-value form',
      );
    }
    // integer, float or special-value -- read straight to the nearest `number` rather than
    // through an exact intermediate: there is no representation-equivalence requirement to
    // preserve here, and an exact decimal has no negative zero, so routing through one would
    // lose the sign of `-0.0`.
    return roundToFormat(numberFormToNumber(form), format);
  }
  const hexFloat = DATA_NUMBERS.tryParseHexFloat(text);
  if (hexFloat !== undefined) {
    return roundToFormat(hexFloatFormToNumber(hexFloat), format);
  }
  throw new TsonAtomParseError(
    typeRef,
    `'${text}' does not match integer, float, hex-float, or special-value (§5.6)`,
    'an integer, float, hex-float or special-value form',
  );
}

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
 * Builds the `AtomType` for one fully-parameterised `float_type` instance -- e.g. `float32 =>
 * !float_type { format: BINARY32 }`. See {@link createIntegerParser} for why `typeRef` is
 * required explicitly rather than derived the way `FloatParser.java`'s own `typeName()` derives
 * it from `format` -- kept uniform across every numeric factory in this directory rather than
 * exploiting the one field that happens to be available here.
 */
export function createFloatParser(typeRef: string, constraints: FloatType): AtomType<number> {
  function validate(value: number, text: string): void {
    if (Number.isNaN(value)) {
      if (!constraints.allowNan) {
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' is NaN, not permitted (allow_nan: false)`,
          'not NaN',
        );
      }
      return;
    }
    if (!Number.isFinite(value)) {
      if (!constraints.allowInfinity) {
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' is infinite, not permitted (allow_infinity: false)`,
          'a finite value',
        );
      }
      return;
    }
    if (!constraints.allowNegativeZero && Object.is(value, -0)) {
      throw new TsonAtomValidationError(
        typeRef,
        `'${text}' is negative zero, not permitted (allow_negative_zero: false)`,
        'not negative zero',
      );
    }
    if (!constraints.allowSubnormal && isSubnormal(value, constraints.format)) {
      throw new TsonAtomValidationError(
        typeRef,
        `'${text}' is a subnormal value, not permitted (allow_subnormal: false)`,
        'not a subnormal value',
      );
    }
    if (constraints.min !== undefined) {
      const bound = decimalToNumber(decimalOf(constraints.min));
      if (value < bound) {
        const b = String(bound);
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' is less than the minimum ${b}`,
          `>= ${b}`,
        );
      }
    }
    if (constraints.exclusiveMin !== undefined) {
      const bound = decimalToNumber(decimalOf(constraints.exclusiveMin));
      if (value <= bound) {
        const b = String(bound);
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' must be strictly greater than ${b}`,
          `> ${b}`,
        );
      }
    }
    if (constraints.max !== undefined) {
      const bound = decimalToNumber(decimalOf(constraints.max));
      if (value > bound) {
        const b = String(bound);
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' is greater than the maximum ${b}`,
          `<= ${b}`,
        );
      }
    }
    if (constraints.exclusiveMax !== undefined) {
      const bound = decimalToNumber(decimalOf(constraints.exclusiveMax));
      if (value >= bound) {
        const b = String(bound);
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' must be strictly less than ${b}`,
          `< ${b}`,
        );
      }
    }
  }

  return {
    read(token: AtomToken) {
      const value = parseAtFormatPrecision(token.text, constraints.format, typeRef);
      validate(value, token.text);
      return value;
    },
    write: writeFloat,
  };
}
