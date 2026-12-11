import { checkedEncoding, checkedOctets, checkedText, decode, isText } from './bytes.js';
import {
  BytesConstraintError,
  BytesSyntaxError,
  type BytesConstraint,
  type BytesRefusal,
} from './errors.js';
import { count, scan, type BytesEncoding } from './rfc4648.js';

/**
 * The numbers of octets a parser admits. Each option is unset where it is absent, and a parser
 * with none set admits every number.
 *
 * The options count octets, never characters: four characters are three octets in base64 and two
 * in base16. Each is an integer that is not negative, and may be beyond the octets an array can
 * hold: it is judged as a number.
 */
export interface BytesParserOptions {
  /** The exact number of octets admitted. */
  readonly length?: number;
  /** The fewest octets admitted. */
  readonly minLength?: number;
  /** The most octets admitted. */
  readonly maxLength?: number;
}

/**
 * What is wrong with options that make no parser, as {@link bytesOptionViolations} reports it:
 *
 * - `OUT_OF_RANGE`: {@link BytesOptionViolation.option} is negative, and no number of octets is.
 * - `CONFLICT`: the option and {@link BytesOptionViolation.other} admit no number between them:
 *   `minLength` above `maxLength`, or `length` below `minLength` or above `maxLength`.
 */
export type BytesOptionRule = 'OUT_OF_RANGE' | 'CONFLICT';

/** One reason options make no parser, as frozen plain data. */
export interface BytesOptionViolation {
  /** What is wrong. */
  readonly rule: BytesOptionRule;
  /** The option at fault, named as the options object spells it. */
  readonly option: keyof BytesParserOptions;
  /** For `CONFLICT`: the option it admits no number with. Absent otherwise. */
  readonly other?: keyof BytesParserOptions;
  /** The index of a list entry at fault: never present, no option being a list. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

/**
 * Reads octets as its encoding is read and judges how many there are against its options: made
 * by {@link bytesParser}. It is frozen, holds no state, and each function of it may be called
 * apart from it.
 *
 * The count is judged in the order `MIN_LENGTH`, `MAX_LENGTH`, `LENGTH`, the bounds before the
 * exact length, and is known from the text's length and padding, so a text holding the wrong
 * number is refused before an octet is decoded. Text not of the encoding is refused as such
 * first, whatever its count.
 */
export interface BytesParser {
  /** The encoding the parser reads. */
  readonly encoding: BytesEncoding;

  /** The options the parser was made with, each present only where it was set; frozen. */
  readonly options: BytesParserOptions;

  /**
   * The octets `text` spells, if the options admit their number.
   *
   * @returns the octets, in a new array over a buffer of its own, which the caller may change
   * @throws BytesSyntaxError if the text is not of the encoding
   * @throws BytesConstraintError if it is and an option refuses the number of octets it holds
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => Uint8Array;

  /**
   * The octets `text` spells, in a new array, or `undefined` where the text is not of the
   * encoding or an option refuses them. It never throws: a `text` that is not a string is
   * answered `undefined` too.
   */
  readonly tryParse: (text: string) => Uint8Array | undefined;

  /**
   * Whether {@link parse} would return octets. No array is made, and it never throws: a `text`
   * that is not a string is answered `false`.
   */
  readonly isValid: (text: string) => boolean;

  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return octets: where the text is not of the encoding, the reason and the
   * index a `BytesSyntaxError` states, and where it is and an option refuses its octets, the
   * constraint and the count a `BytesConstraintError` states. No array is made, and the answer
   * is frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => BytesRefusal | undefined;

  /**
   * The first option the number of `octets` breaks, or `undefined` where every one admits it.
   * Only the array's length is read.
   *
   * @throws TypeError if `octets` is not a `Uint8Array`
   */
  readonly violation: (octets: Uint8Array) => BytesConstraint | undefined;
}

const OPTIONS = Object.freeze(['minLength', 'maxLength', 'length'] as const);

/**
 * Every reason `options` admit no number of octets, in the order they are judged: `minLength`
 * negative, `maxLength` negative, `minLength` above `maxLength`, `length` negative, `length`
 * below `minLength`, `length` above `maxLength`. Empty where {@link bytesParser} makes a parser
 * of them.
 *
 * @returns a new array of frozen violations, which the caller may change
 * @throws TypeError if `options` is not an object, or an option is set and is not an integer
 */
export function bytesOptionViolations(options: BytesParserOptions = {}): BytesOptionViolation[] {
  const { length, minLength, maxLength } = resolved(options);
  const violations: BytesOptionViolation[] = [];
  const negative = (option: keyof BytesParserOptions, value: number | undefined): void => {
    if (value !== undefined && value < 0) {
      violations.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option,
          message: `${option} is ${String(value)}, and no number of octets is negative`,
        }),
      );
    }
  };
  const admitsNothing = (
    option: keyof BytesParserOptions,
    value: number,
    relation: string,
    other: keyof BytesParserOptions,
    limit: number,
  ): void => {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option,
        other,
        message: `${option} ${String(value)} is ${relation} ${other} ${String(limit)}, so the parser would admit nothing`,
      }),
    );
  };
  negative('minLength', minLength);
  negative('maxLength', maxLength);
  if (minLength !== undefined && maxLength !== undefined && minLength > maxLength) {
    admitsNothing('minLength', minLength, 'above', 'maxLength', maxLength);
  }
  negative('length', length);
  if (length !== undefined && minLength !== undefined && length < minLength) {
    admitsNothing('length', length, 'below', 'minLength', minLength);
  }
  if (length !== undefined && maxLength !== undefined && length > maxLength) {
    admitsNothing('length', length, 'above', 'maxLength', maxLength);
  }
  return violations;
}

/**
 * Makes a parser of `encoding` that admits only the numbers of octets `options` give. With no
 * option set it reads as `parseBytes`, `tryParseBytes` and `isValidBytes` do.
 *
 * The options are copied: changing the object given changes no parser made from it.
 *
 * @throws RangeError if the options admit no number of octets, in the words of the first of
 *   {@link bytesOptionViolations}
 * @throws TypeError if `encoding` is not one of the four, `options` is not an object, or an
 *   option is set and is not an integer
 */
export function bytesParser(
  encoding: BytesEncoding,
  options: BytesParserOptions = {},
): BytesParser {
  checkedEncoding(encoding);
  const settled = resolved(options);
  const first = bytesOptionViolations(settled)[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const { length, minLength, maxLength } = settled;

  const judge = (octets: number): BytesConstraint | undefined => {
    if (minLength !== undefined && octets < minLength) {
      return 'MIN_LENGTH';
    }
    if (maxLength !== undefined && octets > maxLength) {
      return 'MAX_LENGTH';
    }
    return length !== undefined && octets !== length ? 'LENGTH' : undefined;
  };

  const limit = (constraint: BytesConstraint): number => {
    switch (constraint) {
      case 'MIN_LENGTH':
        return minLength ?? 0;
      case 'MAX_LENGTH':
        return maxLength ?? 0;
      case 'LENGTH':
        return length ?? 0;
    }
  };

  return Object.freeze({
    encoding,
    options: settled,
    parse(text: string): Uint8Array {
      const octets = count(encoding, checkedText(text));
      const broken = octets < 0 ? undefined : judge(octets);
      if (broken === undefined) {
        return decode(text, encoding, true);
      }
      // The count is refused only once the text is known to be of the encoding.
      const refusal = scan(encoding, text, undefined);
      if (refusal !== undefined) {
        throw new BytesSyntaxError(encoding, refusal.reason, refusal.index, text);
      }
      throw new BytesConstraintError(broken, octets, limit(broken));
    },
    tryParse(text: string): Uint8Array | undefined {
      if (!isText(text)) {
        return undefined;
      }
      const octets = count(encoding, text);
      return octets < 0 || judge(octets) !== undefined ? undefined : decode(text, encoding, false);
    },
    isValid(text: string): boolean {
      if (!isText(text)) {
        return false;
      }
      const octets = count(encoding, text);
      return (
        octets >= 0 && judge(octets) === undefined && scan(encoding, text, undefined) === undefined
      );
    },
    refusal(text: string): BytesRefusal | undefined {
      const syntax = scan(encoding, checkedText(text), undefined);
      if (syntax !== undefined) {
        return Object.freeze(syntax);
      }
      const octets = count(encoding, text);
      const broken = judge(octets);
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, count: octets });
    },
    violation(octets: Uint8Array): BytesConstraint | undefined {
      return judge(checkedOctets(octets).length);
    },
  });
}

/** The options that are set, each checked to be an integer, in a frozen object of its own. */
function resolved(options: BytesParserOptions): BytesParserOptions {
  const given: unknown = options;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError('options must be an object');
  }
  const settled: { -readonly [K in keyof BytesParserOptions]: number } = {};
  for (const option of OPTIONS) {
    const value: unknown = options[option];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new TypeError(`${option} must be an integer`);
    }
    // Adding 0 makes the zero written -0 the zero every other is.
    settled[option] = value + 0;
  }
  return Object.freeze(settled);
}
