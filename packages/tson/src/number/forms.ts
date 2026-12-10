/** The sign a number, an exponent or a complex number's imaginary part is written with. */
export type NumberSign = 'PLUS' | 'MINUS';

/** Which special value a {@link SpecialValueForm} names: `.nan`, or `.inf` and `.infinity`. */
export type SpecialValueKind = 'NAN' | 'INFINITY';

/** The radix a {@link BasedIntegerForm}'s prefix names: `0x`, `0o` or `0b`. */
export type NumberRadix = 'HEX' | 'OCTAL' | 'BINARY';

/**
 * An exponent, `( "e" / "E" ) [sign] digits`, or a hex float's, `( "p" / "P" ) [sign] digits`:
 * its sign where one is written, and its decimal digits as written, separators included.
 */
export interface ExponentPart {
  readonly sign?: NumberSign;
  readonly digits: string;
}

/**
 * `.nan`, `.inf` or `.infinity`. Only an infinity carries a sign: `.nan` is never signed, so
 * `+.nan` and `-.nan` are no number.
 */
export interface SpecialValueForm {
  readonly kind: 'SPECIAL_VALUE';
  readonly sign?: NumberSign;
  readonly special: SpecialValueKind;
}

/** A decimal integer. `digits` has no leading zero, except that it may be the one digit `0`. */
export interface IntegerForm {
  readonly kind: 'INTEGER';
  readonly sign?: NumberSign;
  readonly digits: string;
}

/** An integer written `0x`, `0o` or `0b`: `digits` are those after the prefix, in its radix. */
export interface BasedIntegerForm {
  readonly kind: 'BASED_INTEGER';
  readonly sign?: NumberSign;
  readonly radix: NumberRadix;
  readonly digits: string;
}

/**
 * A decimal float. At most one of `integerPart` and `fractionDigits` is absent: `1.5` has both,
 * `.5` has no integer part, and `1e5`, whose exponent is then required, has no fraction.
 */
export interface FloatForm {
  readonly kind: 'FLOAT';
  readonly sign?: NumberSign;
  readonly integerPart?: string;
  readonly fractionDigits?: string;
  readonly exponent?: ExponentPart;
}

/**
 * What a text matching `number` is: which of the grammar's four alternatives, told by `kind`,
 * and that alternative's parts as they are written. Digits keep their separators, a based
 * integer's are not yet read in their radix, and no part is combined with another: a form is the
 * text taken apart, and `numberFormToBigInt`, `numberFormToDecimal` and `numberFormToNumber`
 * read its value.
 */
export type NumberForm = SpecialValueForm | IntegerForm | BasedIntegerForm | FloatForm;

/**
 * `rational = [lead-sign] decimal-natural "/" denominator`. The sign is the numerator's. The
 * denominator has no sign and no leading zero and is never `0`; the numerator may be `0`.
 */
export interface RationalForm {
  readonly sign?: NumberSign;
  readonly numerator: string;
  readonly denominator: string;
}

/**
 * `hex-float`: the hexadecimal digits before and after the point, at most one of them absent,
 * and the exponent, which is required, is a power of two and is written in decimal digits.
 */
export interface HexFloatForm {
  readonly sign?: NumberSign;
  readonly integerDigits?: string;
  readonly fractionDigits?: string;
  readonly exponent: ExponentPart;
}

/**
 * `complex`, in either of its two forms. `4i` and `-2.5j` have an imaginary part alone:
 * `realSign` and `realMagnitude` are absent and the sign written, if any, is `imaginarySign`.
 * `3+4i` has both parts: `realMagnitude` is present, `realSign` is the sign the text opens with,
 * and `imaginarySign`, the sign between the parts, is always present.
 *
 * A magnitude is unsigned text as written, an integer or a float of the grammar that read it.
 */
export interface ComplexForm {
  readonly realSign?: NumberSign;
  readonly realMagnitude?: string;
  readonly imaginarySign?: NumberSign;
  readonly imaginaryMagnitude: string;
}
