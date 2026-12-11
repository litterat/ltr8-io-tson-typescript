/**
 * A number's text, read in full against a grammar of five switches, and its value.
 *
 * A grammar takes a text apart into a form: the parts of the number as they are written, digits,
 * separators, radix and sign each as they stand. The value is read from the form, so that equal
 * values read equal: `255` and `0xFF`, `.5` and `0.5`, `1_000` and `1000`.
 *
 * What is exact and what is not: an integer of any length is a `bigint`, a decimal of any length
 * is a {@link Decimal}, a rational is a pair of `bigint`s and a complex number a pair of
 * decimals, each exactly. A `number` is an IEEE 754 binary64, the nearest to the value, and only
 * the functions named `...ToNumber` and a parser's `parseNumber` answer one; a grammar's
 * `parseBinary32` answers the nearest binary32, held in a `number`; `bigintToSafeInteger` and a
 * parser's `parseSafeInteger` answer a `number` that is exact or refuse. A parser's bounds
 * and step judge the exact value a text writes, never the binary64 it rounds to.
 *
 * This is the whole surface, an explicit list.
 */

// The grammar: five switches, and the grammar of JSON, which is all of them off.
export {
  JSON_NUMBER_GRAMMAR,
  numberGrammar,
  type NumberGrammar,
  type NumberGrammarOptions,
} from './grammar.js';

// A text read straight to its value and judged against bounds and a step.
export { numberParser, type NumberParser, type NumberParserOptions } from './parser.js';
export {
  numberOptionViolations,
  type NumberConstraintOptions,
  type NumberOptionRule,
  type NumberOptionViolation,
} from './constraints.js';

// Why a text, or the value it writes, was refused: thrown, and as data.
export {
  NumberConstraintError,
  NumberSyntaxError,
  type NumberConstraint,
  type NumberConstraintRefusal,
  type NumberRefusal,
  type NumberSyntaxReason,
  type NumberSyntaxRefusal,
} from './errors.js';

// The forms a grammar takes a text apart into.
export type {
  BasedIntegerForm,
  ComplexForm,
  ExponentPart,
  FloatForm,
  HexFloatForm,
  IntegerForm,
  NumberForm,
  NumberRadix,
  NumberSign,
  RationalForm,
  SpecialValueForm,
  SpecialValueKind,
} from './forms.js';

// What a form's value is, and a `number` written back.
export {
  floatText,
  hexFloatFormToNumber,
  numberFormToBigInt,
  numberFormToDecimal,
  numberFormToNumber,
} from './values.js';

// The exact values the host has no type for.
export { compareDecimals, decimalText, type Decimal } from './decimal.js';
export {
  compareRationals,
  rational,
  rationalFormToRational,
  rationalText,
  type Rational,
} from './rational.js';
export { complexFormToComplex, type Complex } from './complex.js';

// An exact value as another of the host's kinds of number.
export {
  bigintToSafeInteger,
  decimalFromBigInt,
  decimalFromNumber,
  decimalToNumber,
} from './narrowing.js';
