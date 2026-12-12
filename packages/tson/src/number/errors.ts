import { quote } from './quoting.js';
/**
 * What was wrong with a text refused as a number, the first two of its form and the other three
 * of its value:
 *
 * - `CHARACTER`: a character no text of the form continues with. Every character before it is
 *   as the grammar requires and this one is not, so a construct whose switch is off is refused
 *   here, at its first character. The index is that character.
 * - `END`: the text ends before its form is complete, every character of it as the grammar
 *   requires: an empty text, `-`, `1.`, `1e+`, `0x`. The index is the end of the text, one past
 *   its last character.
 * - `DECIMAL`: a decimal, written with a point or an exponent, read as an integer: refused unless
 *   the parser allows an integral decimal, and then where its value is not an integer (`1.5`,
 *   `1e-1`). The index is the point, or the `e` of the exponent where there is no point.
 * - `SPECIAL_VALUE`: `.nan` or an infinity read to a target that has none. The index is 0, the
 *   first character of the number.
 * - `RANGE`: a value the target does not hold. The index is 0, the first character of the number.
 *
 * A grammar refuses with the first two only; the other three are a parser's.
 */
export type NumberSyntaxReason = 'CHARACTER' | 'END' | 'DECIMAL' | 'SPECIAL_VALUE' | 'RANGE';

/**
 * The option of a parser that refused a value, in the order a parser judges them: the lower
 * bound, then the upper, then the step.
 *
 * - `MIN`: the value is less than `min`.
 * - `EXCLUSIVE_MIN`: the value is not greater than `exclusiveMin`.
 * - `MAX`: the value is greater than `max`.
 * - `EXCLUSIVE_MAX`: the value is not less than `exclusiveMax`.
 * - `MULTIPLE_OF`: the value is not an integer multiple of `multipleOf`.
 */
export type NumberConstraint = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX' | 'MULTIPLE_OF';

/**
 * Why and where a text is refused as a number, as data: what a grammar's or a parser's
 * `...Refusal` answers and a {@link NumberSyntaxError} states.
 */
export interface NumberSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: NumberSyntaxReason;
  /**
   * The index, from 0, the {@link reason} names, in the UTF-16 units of the text read. Every
   * reason names one.
   */
  readonly index: number;
}

/**
 * The option of a parser that refused the value a text writes, as data: what a
 * {@link NumberConstraintError} states.
 */
export interface NumberConstraintRefusal {
  /** The option that refused the value. */
  readonly constraint: NumberConstraint;
}

/**
 * Why a parser refused a text, as data: `'reason' in refusal` where the text is not of the
 * grammar or names a value the target of the read does not hold, `'constraint' in refusal`
 * where the target holds the value and an option refused it.
 */
export type NumberRefusal = NumberSyntaxRefusal | NumberConstraintRefusal;

/**
 * Thrown by a `parse...` or a `scan` of a grammar, or a `parse...` of a parser, when the text is
 * not of the form read, or names a value the target of the read does not hold. {@link reason} and {@link index} say what
 * was wrong and where, and are the same in every port of this library. The message is for
 * reading and may change: it quotes the text as every `ltr8-*` library does,
 * its first 40 code points, escaping each control, format and separator character, a lone
 * surrogate, `"` and `\`, so that no text can break or forge a line of a log.
 */
export class NumberSyntaxError extends SyntaxError {
  override readonly name = 'NumberSyntaxError';

  /** Why the text was refused. */
  readonly reason: NumberSyntaxReason;

  /**
   * The index, from 0, the {@link reason} names: what `String.prototype.charAt` takes, an index
   * into the UTF-16 units of the text read. Every reason names one. Where the text was read from
   * its start every character before the index is ASCII, so it is the same number counted in code
   * points or in UTF-8 octets; a `scan` from a place in a larger text counts what stands before it
   * too, which may be anything.
   */
  readonly index: number;

  constructor(reason: NumberSyntaxReason, index: number, text: string) {
    super(message(reason, index, text));
    this.reason = reason;
    this.index = index;
  }
}

/**
 * Thrown by a `parse...` of a parser when the text is a number its target holds and the parser's
 * options refuse its value: a different class from {@link NumberSyntaxError}, so that a text the
 * read cannot take and a value outside the options are told apart. {@link constraint} names the
 * option. The message is for reading and may change, and quotes the text as a
 * {@link NumberSyntaxError}'s does.
 */
export class NumberConstraintError extends RangeError {
  override readonly name = 'NumberConstraintError';

  /** The option that refused the value. */
  readonly constraint: NumberConstraint;

  constructor(constraint: NumberConstraint, text: string) {
    super(`${quote(text)} ${broken(constraint)}`);
    this.constraint = constraint;
  }
}

function broken(constraint: NumberConstraint): string {
  switch (constraint) {
    case 'MIN':
      return 'is less than min';
    case 'EXCLUSIVE_MIN':
      return 'is not greater than exclusiveMin';
    case 'MAX':
      return 'is greater than max';
    case 'EXCLUSIVE_MAX':
      return 'is not less than exclusiveMax';
    case 'MULTIPLE_OF':
      return 'is not a multiple of multipleOf';
  }
}

function message(reason: NumberSyntaxReason, index: number, text: string): string {
  const quoted = quote(text);
  switch (reason) {
    case 'CHARACTER':
      return `${quoted} has a character out of place at index ${String(index)}`;
    case 'END':
      return `${quoted} ends at index ${String(index)} before its form is complete`;
    case 'DECIMAL':
      return `${quoted} is written as a decimal, at index ${String(index)}, where an integer is read`;
    case 'SPECIAL_VALUE':
      return `${quoted} is a special value, which the target does not hold`;
    case 'RANGE':
      return `${quoted} is outside the range the target holds`;
  }
}
