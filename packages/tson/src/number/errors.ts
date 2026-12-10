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

/** The UTF-16 units of the text a message quotes at most. */
const QUOTED = 40;

/**
 * Thrown by a `parse` of a grammar or of a parser when the text is not of the form read, or
 * names a value the target of the read does not hold. {@link reason} and {@link index} say what
 * was wrong and where, and are the same in every port of this library. The message is for
 * reading and may change: it quotes at most the first 40 characters of the text, and shows each
 * one outside printable ASCII, and `"` and `\`, as `\uXXXX`, so that no text can break, forge or
 * reorder a line of a log.
 */
export class NumberSyntaxError extends SyntaxError {
  override readonly name = 'NumberSyntaxError';

  /** Why the text was refused. */
  readonly reason: NumberSyntaxReason;

  /**
   * The index, from 0, the {@link reason} names. Every character before it is ASCII, so it is
   * the same counted in UTF-16 units, in code points or in UTF-8 octets.
   */
  readonly index: number;

  constructor(reason: NumberSyntaxReason, index: number, text: string) {
    super(message(reason, index, text));
    this.reason = reason;
    this.index = index;
  }
}

function message(reason: NumberSyntaxReason, index: number, text: string): string {
  const quoted = `"${quote(text)}"`;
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

/**
 * Escapes by UTF-16 unit and not by code point, so that a lone surrogate, and the half of a pair
 * the 40th unit cuts, are written as what they are.
 */
function quote(text: string): string {
  const end = Math.min(text.length, QUOTED);
  let out = '';
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c) {
      out += text.charAt(i);
    } else {
      out += `\\u${unit.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return end < text.length ? `${out}...` : out;
}
