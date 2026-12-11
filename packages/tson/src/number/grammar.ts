import { NumberSyntaxError, type NumberSyntaxReason, type NumberSyntaxRefusal } from './errors.js';
import type { ComplexForm, HexFloatForm, NumberForm, RationalForm } from './forms.js';
import {
  binary32,
  complex,
  complexForm,
  hexFloat,
  hexFloatForm,
  MATCH,
  number,
  numberForm,
  rational,
  rationalForm,
  refusal,
  type Switches,
} from './scanner.js';
import { hexFloatFormToNumber, numberFormToNumber } from './values.js';

/**
 * The switches of a number grammar. Each is off unless given as `true`, and each adds texts to
 * what the grammar reads and takes none away:
 *
 * - `allowPlusSign`: a number may open with `+`. An exponent's sign, and the sign between a
 *   complex number's two parts, may be `+` whatever this is.
 * - `allowLeadingPoint`: a decimal fraction may open with its point, `.5`, as a float and as
 *   either magnitude of a complex number.
 * - `allowSeparators`: one `_` may stand between two digits of any run of digits.
 * - `allowRadixPrefixes`: an integer may be written `0x`, `0o` or `0b` with its digits in that
 *   radix.
 * - `allowSpecialValues`: `.nan`, `.inf` and `.infinity` are numbers, an infinity with a sign
 *   or without one.
 */
export interface NumberGrammarOptions {
  readonly allowPlusSign?: boolean;
  readonly allowLeadingPoint?: boolean;
  readonly allowSeparators?: boolean;
  readonly allowRadixPrefixes?: boolean;
  readonly allowSpecialValues?: boolean;
}

/**
 * A number grammar: its switches, and the entry points that read a text against it. There are
 * four forms, each read only through its own entry points: `number`, which is one of four
 * alternatives no two of which match one text, and beside it a hex float, a rational and a
 * complex number, none of which `parse` reads. A fifth read, `binary32`, takes a `number` or a
 * hex float to the nearest binary32 and answers that value in place of a form.
 *
 * Each has four entry points, which read the whole text or nothing: a text the grammar does not
 * match in full is refused, never read as the number it begins with. `scan`, `tryScan` and
 * `scanRefusal` alone read a `number` out of a larger text.
 *
 * - `parse...` answers the form, or throws a {@link NumberSyntaxError} whose reason is
 *   `CHARACTER` or `END` and whose index is the first character no text of the form continues
 *   with. It throws a `TypeError` for an argument that is not a string.
 * - `tryParse...` answers the form, or `undefined`. It throws nothing: an argument that is not a
 *   string is refused as any other.
 * - `is...` answers whether the text is of the form, and throws nothing.
 * - `...Refusal` answers why and where its `parse...` would refuse the text, as data and without
 *   an error made: the reason and the index the {@link NumberSyntaxError} states, frozen, or
 *   `undefined` where the `parse...` would answer a form. No form is made. It is named as its
 *   `parse...` is, less the `parse`: `refusal` beside `parse`, `rationalRefusal` beside
 *   `parseRational`. It throws a `TypeError` for an argument that is not a string.
 *
 * It is frozen, holds no state, and its entry points may be called apart from it.
 */
export interface NumberGrammar {
  /** The five switches as decided, each `true` or `false`. */
  readonly options: Readonly<Required<NumberGrammarOptions>>;

  /** The `number` that `text` is in full, as its form. */
  readonly parse: (text: string) => NumberForm;
  /** The `number` that `text` is in full, as its form, or `undefined`. */
  readonly tryParse: (text: string) => NumberForm | undefined;
  /** Whether `text` is a `number` in full. */
  readonly isValid: (text: string) => boolean;
  /** Why and where {@link parse} would refuse `text`, or `undefined` where it would not. */
  readonly refusal: (text: string) => NumberSyntaxRefusal | undefined;

  /**
   * Where the `number` that opens `text` at `from` ends, for a tokenizer reading one out of a
   * larger text: the index after it, whose character, or the end, continues no `number`. `from`
   * is 0 unless given, and the index answered counts from the start of `text`, as `from` does.
   *
   * It commits as `parse` does and never gives back a point or an exponent it took: `12,` ends
   * at 2 and `01` at 1, while `1.x` is refused at its `x`, not read as `1`.
   *
   * @throws NumberSyntaxError where the text stops being a `number` before one is whole: at the
   *   first character no `number` continues with, as `CHARACTER`, or at the end of the text, as
   *   `END`. Its index counts from the start of `text`.
   * @throws TypeError if `text` is not a string or `from` is not an integer
   * @throws RangeError if `from` is not within `text`, its end included
   */
  readonly scan: (text: string, from?: number) => number;
  /**
   * Where the `number` that opens `text` at `from` ends, or `undefined` where {@link scan}
   * throws. It throws nothing.
   */
  readonly tryScan: (text: string, from?: number) => number | undefined;
  /**
   * Why and where {@link scan} would refuse the `number` that opens `text` at `from`, as data and
   * without an error made: the reason and the index the `NumberSyntaxError` states, the index
   * counted from the start of `text`, frozen; or `undefined` where {@link scan} would answer an
   * end.
   *
   * @throws TypeError if `text` is not a string or `from` is not an integer
   * @throws RangeError if `from` is not within `text`, its end included
   */
  readonly scanRefusal: (text: string, from?: number) => NumberSyntaxRefusal | undefined;

  /** The `hex-float` that `text` is in full, as its form. */
  readonly parseHexFloat: (text: string) => HexFloatForm;
  /** The `hex-float` that `text` is in full, as its form, or `undefined`. */
  readonly tryParseHexFloat: (text: string) => HexFloatForm | undefined;
  /** Whether `text` is a `hex-float` in full. */
  readonly isHexFloat: (text: string) => boolean;
  /** Why and where {@link parseHexFloat} would refuse `text`, or `undefined` where it would not. */
  readonly hexFloatRefusal: (text: string) => NumberSyntaxRefusal | undefined;

  /**
   * The binary32 nearest the value `text` names in full, a `number` or a `hex-float`, as the
   * `number` that holds it exactly. A special value reads as what it says and a minus sign is
   * kept on a zero; a value past the largest finite binary32 is an infinity and one below half
   * the smallest is a zero, each of the text's sign, so no text is refused for its range.
   *
   * The value is rounded twice: to the nearest binary64, as `numberFormToNumber` and
   * `hexFloatFormToNumber` read it, and that to the nearest binary32 by `Math.fround`, ties to
   * the even one each time. A text just beside the point halfway between two binary32 values
   * can so round to the other of the two from the one nearest its exact value:
   * `0x1.000001000000001p0` reads as 1, where the binary32 nearest it is 1 + 2^-23.
   */
  readonly parseBinary32: (text: string) => number;
  /** The binary32 nearest the value `text` names in full, as {@link parseBinary32} reads it, or `undefined`. */
  readonly tryParseBinary32: (text: string) => number | undefined;
  /** Whether `text` is in full a `number` or a `hex-float`. */
  readonly isBinary32: (text: string) => boolean;
  /**
   * Why and where {@link parseBinary32} would refuse `text`, or `undefined` where it would not:
   * at the end of the longer prefix that a `number` or a `hex-float` begins with.
   */
  readonly binary32Refusal: (text: string) => NumberSyntaxRefusal | undefined;

  /** The `rational` that `text` is in full, as its form. */
  readonly parseRational: (text: string) => RationalForm;
  /** The `rational` that `text` is in full, as its form, or `undefined`. */
  readonly tryParseRational: (text: string) => RationalForm | undefined;
  /** Whether `text` is a `rational` in full. */
  readonly isRational: (text: string) => boolean;
  /** Why and where {@link parseRational} would refuse `text`, or `undefined` where it would not. */
  readonly rationalRefusal: (text: string) => NumberSyntaxRefusal | undefined;

  /** The `complex` that `text` is in full, as its form. */
  readonly parseComplex: (text: string) => ComplexForm;
  /** The `complex` that `text` is in full, as its form, or `undefined`. */
  readonly tryParseComplex: (text: string) => ComplexForm | undefined;
  /** Whether `text` is a `complex` in full. */
  readonly isComplex: (text: string) => boolean;
  /** Why and where {@link parseComplex} would refuse `text`, or `undefined` where it would not. */
  readonly complexRefusal: (text: string) => NumberSyntaxRefusal | undefined;
}

const SWITCHES = [
  'allowPlusSign',
  'allowLeadingPoint',
  'allowSeparators',
  'allowRadixPrefixes',
  'allowSpecialValues',
] as const;

/** Each switch as given, or off; no combination of them is refused. */
function decided(options: NumberGrammarOptions): Switches {
  const given: unknown = options;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError('options must be an object');
  }
  const switches = {
    allowPlusSign: false,
    allowLeadingPoint: false,
    allowSeparators: false,
    allowRadixPrefixes: false,
    allowSpecialValues: false,
  };
  for (const name of SWITCHES) {
    const allow: unknown = options[name];
    if (allow !== undefined && typeof allow !== 'boolean') {
      throw new TypeError(`${name} must be a boolean`);
    }
    switches[name] = allow === true;
  }
  return Object.freeze(switches);
}

/**
 * Makes the grammar of the switches given, every other being off. In ABNF (RFC 5234), except
 * that a quoted string matches its exact characters and not either case: the radix prefixes and
 * the special values are lower case only, and `e`/`E` and `p`/`P` are each written out. A rule
 * marked with a switch is absent where the switch is off.
 *
 * ```
 * number          = special-value / based-integer / float / integer
 * lead-sign       = "+" / "-"                         ; "+" only with allowPlusSign
 * sign            = "+" / "-"
 * sep             = "_"                               ; only with allowSeparators
 * digits          = DIGIT *( [sep] DIGIT )
 * decimal-natural = "0" / ( nonzero-digit *( [sep] DIGIT ) )
 * nonzero-digit   = %x31-39
 * integer         = [lead-sign] decimal-natural
 * based-integer   = [lead-sign] ( "0x" hex-digits / "0o" octal-digits / "0b" binary-digits )
 *                                                     ; only with allowRadixPrefixes
 * hex-digits      = HEXDIG *( [sep] HEXDIG )
 * octal-digits    = ODIGIT *( [sep] ODIGIT )
 * binary-digits   = BDIGIT *( [sep] BDIGIT )
 * float           = [lead-sign] decimal-float
 * decimal-float   = decimal-natural "." digits [ exponent ]
 *                 / "." digits [ exponent ]           ; only with allowLeadingPoint
 *                 / decimal-natural exponent
 * exponent        = ( "e" / "E" ) [sign] digits
 * special-value   = [lead-sign] infinity / ".nan"     ; only with allowSpecialValues
 * infinity        = ".inf" / ".infinity"
 *
 * rational        = [lead-sign] decimal-natural "/" denominator
 * denominator     = nonzero-digit *( [sep] DIGIT )
 * hex-float       = [lead-sign] "0x" hex-digits [ "." hex-digits ] hex-exponent
 *                 / [lead-sign] "0x" "." hex-digits hex-exponent
 * hex-exponent    = ( "p" / "P" ) [sign] digits
 * binary32        = number / hex-float
 * complex         = [lead-sign] magnitude sign magnitude imag-unit
 *                 / [lead-sign] magnitude imag-unit
 * magnitude       = decimal-natural [ "." digits ] [ exponent ]
 *                 / "." digits [ exponent ]           ; only with allowLeadingPoint
 * imag-unit       = "i" / "j"
 *
 * DIGIT = %x30-39    ODIGIT = %x30-37    BDIGIT = "0" / "1"    HEXDIG = DIGIT / %x41-46 / %x61-66
 * ```
 *
 * The hex float is C99's hexadecimal floating constant, the form IEEE 754 names for a
 * hexadecimal significand, except that its prefix is lower case only, a digit follows a point,
 * it has no suffix, and it may open with a sign. Its `0x` is its own and not a radix prefix:
 * `allowRadixPrefixes` does not govern it, and nor does `allowLeadingPoint` its `0x.8p1`. The
 * special values are those of YAML's core schema, in lower case only, with `.infinity` beside
 * `.inf`.
 *
 * @throws TypeError if `options` is not an object, or a switch is given and is not a boolean
 */
export function numberGrammar(options: NumberGrammarOptions = {}): NumberGrammar {
  const switches = decided(options);
  const numbers = entryPoints(number, numberForm, switches);
  const hexFloats = entryPoints(hexFloat, hexFloatForm, switches);
  const rationals = entryPoints(rational, rationalForm, switches);
  const complexes = entryPoints(complex, complexForm, switches);
  const binary32s = entryPoints(binary32, binary32Value, switches);
  /** The end of the `number` at `from`, or the complement of the index it is refused at. */
  const scanned = (text: string, from: number): number => {
    if (typeof text !== 'string') {
      throw new TypeError('text must be a string');
    }
    if (!Number.isInteger(from)) {
      throw new TypeError('from must be an integer');
    }
    if (from < 0 || from > text.length) {
      throw new RangeError('from must be within the text');
    }
    return number(text, from, switches);
  };
  const grammar: NumberGrammar = Object.freeze({
    options: switches,
    parse: numbers.parse,
    tryParse: numbers.tryParse,
    isValid: numbers.is,
    refusal: numbers.refusal,
    scan: (text: string, from = 0): number => {
      const end = scanned(text, from);
      if (end < 0) {
        throw new NumberSyntaxError(reasonAt(~end, text), ~end, text);
      }
      return end;
    },
    tryScan: (text: string, from = 0): number | undefined => {
      if (typeof text !== 'string' || !Number.isInteger(from) || from < 0 || from > text.length) {
        return undefined;
      }
      const end = number(text, from, switches);
      return end < 0 ? undefined : end;
    },
    scanRefusal: (text: string, from = 0): NumberSyntaxRefusal | undefined => {
      const end = scanned(text, from);
      return end < 0 ? refusedAt(~end, text) : undefined;
    },
    parseHexFloat: hexFloats.parse,
    tryParseHexFloat: hexFloats.tryParse,
    isHexFloat: hexFloats.is,
    hexFloatRefusal: hexFloats.refusal,
    parseBinary32: binary32s.parse,
    tryParseBinary32: binary32s.tryParse,
    isBinary32: binary32s.is,
    binary32Refusal: binary32s.refusal,
    parseRational: rationals.parse,
    tryParseRational: rationals.tryParse,
    isRational: rationals.is,
    rationalRefusal: rationals.refusal,
    parseComplex: complexes.parse,
    tryParseComplex: complexes.tryParse,
    isComplex: complexes.is,
    complexRefusal: complexes.refusal,
  });
  SWITCHES_OF.set(grammar, switches);
  return grammar;
}

/** The switches of each grammar made here, which a parser reads by and no other object has. */
const SWITCHES_OF = new WeakMap<object, Switches>();

/** The switches of a grammar {@link numberGrammar} made, or `undefined` for any other value. */
export function switchesOf(grammar: unknown): Switches | undefined {
  return typeof grammar === 'object' && grammar !== null ? SWITCHES_OF.get(grammar) : undefined;
}

/**
 * The binary32 nearest the value of `text`, which {@link binary32} has read in full: through the
 * nearest binary64, ECMAScript's `Math.fround` being its one conversion to a binary32.
 */
function binary32Value(text: string, switches: Switches): number {
  const value =
    number(text, 0, switches) === text.length
      ? numberFormToNumber(numberForm(text, switches))
      : hexFloatFormToNumber(hexFloatForm(text, switches));
  return Math.fround(value);
}

/** Why a text is refused at `index`: its end, or a character no text of the form continues with. */
function reasonAt(index: number, text: string): NumberSyntaxReason {
  return index === text.length ? 'END' : 'CHARACTER';
}

/** The refusal of `text` at `index`, as the data a `NumberSyntaxError` states; frozen. */
function refusedAt(index: number, text: string): NumberSyntaxRefusal {
  return Object.freeze({ reason: reasonAt(index, text), index });
}

/** The four entry points of one form: its rule, and what takes apart a text the rule read. */
function entryPoints<F>(
  rule: (text: string, at: number, switches: Switches) => number,
  form: (text: string, switches: Switches) => F,
  switches: Switches,
): {
  readonly parse: (text: string) => F;
  readonly tryParse: (text: string) => F | undefined;
  readonly is: (text: string) => boolean;
  readonly refusal: (text: string) => NumberSyntaxRefusal | undefined;
} {
  const is = (text: string): boolean =>
    typeof text === 'string' && refusal(rule(text, 0, switches), text) === MATCH;
  return {
    parse: (text) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const index = refusal(rule(text, 0, switches), text);
      if (index !== MATCH) {
        throw new NumberSyntaxError(reasonAt(index, text), index, text);
      }
      return form(text, switches);
    },
    tryParse: (text) => (is(text) ? form(text, switches) : undefined),
    is,
    refusal: (text) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const index = refusal(rule(text, 0, switches), text);
      return index === MATCH ? undefined : refusedAt(index, text);
    },
  };
}

/**
 * The grammar with every switch off, whose `number` is exactly that of JSON, RFC 8259 section 6:
 * an optional minus, an integer part with no leading zero, an optional fraction of at least one
 * digit, and an optional exponent of at least one digit.
 */
export const JSON_NUMBER_GRAMMAR: NumberGrammar = numberGrammar();
