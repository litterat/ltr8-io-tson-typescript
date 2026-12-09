/**
 * What was wrong with a text refused as a UUID:
 *
 * - `LENGTH`: every character the text has, up to the 36th, is as the form requires, but there
 *   are fewer than 36 or more.
 * - `SEPARATOR`: a character other than a hyphen where a hyphen belongs, at index 8, 13, 18 or
 *   23. Every character before it is as the form requires.
 * - `DIGIT`: a character where a hexadecimal digit belongs that is not one of `0`-`9`, `a`-`f`
 *   or `A`-`F`. A hyphen out of place, and a digit of any other script, are refused as this.
 *   Every character before it is as the form requires.
 */
export type UuidSyntaxReason = 'LENGTH' | 'SEPARATOR' | 'DIGIT';

/** The UTF-16 units of the text a message quotes at most; past that, the length shows the fault. */
const QUOTED = 40;

/**
 * Thrown by `parseUuid` when the text is not a UUID's 36-character form, and by nothing else.
 * {@link reason} and {@link index} say what was wrong and where, and are the same in every port
 * of this library. The message is for reading and may change: it quotes at most the first 40
 * characters of the text, and shows each one outside printable ASCII, and `"` and `\`, as
 * `\uXXXX`, so that no text can break, forge or reorder a line of a log.
 */
export class UuidSyntaxError extends SyntaxError {
  override readonly name = 'UuidSyntaxError';

  /** Why the text was refused. */
  readonly reason: UuidSyntaxReason;

  /**
   * The index, from 0, of the character refused, or -1 where the {@link reason} is `LENGTH`.
   * Every character before it is ASCII, so the index is the same counted in UTF-16 units, in code
   * points or in UTF-8 octets.
   */
  readonly index: number;

  constructor(reason: UuidSyntaxReason, index: number, text: string) {
    super(message(reason, index, text));
    this.reason = reason;
    this.index = index;
  }
}

function message(reason: UuidSyntaxReason, index: number, text: string): string {
  const quoted = ` in "${quote(text)}"`;
  switch (reason) {
    case 'SEPARATOR':
      return `expected '-' at index ${String(index)}${quoted}`;
    case 'DIGIT':
      return `expected a hexadecimal digit at index ${String(index)}${quoted}`;
    case 'LENGTH':
      return `expected 36 characters, found ${String(text.length)}${quoted}`;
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
