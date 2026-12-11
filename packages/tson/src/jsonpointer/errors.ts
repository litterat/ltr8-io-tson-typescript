/**
 * What was wrong with a text refused as a JSON Pointer. A text is judged in three layers, and
 * the refusal given is the first in text order of the lowest layer that refuses: the fragment's
 * own grammar (`CHARACTER`, `PERCENT`), read in the fragment form alone; then the encoding
 * (`ENCODING`); then the pointer (`START`, `ESCAPE`).
 *
 * - `CHARACTER`: in the fragment form, a character RFC 3986's `fragment` does not admit:
 *   anything but a letter or a digit of ASCII, one of `-._~!$&'()*+,;=:@/?`, and a `%` that
 *   begins a percent-encoded octet. A `#`, a space and every character beyond ASCII are refused
 *   as this. The index is that character.
 * - `PERCENT`: in the fragment form, a `%` not followed by two hexadecimal digits, of either
 *   case, the end of the text included. The index is the `%`.
 * - `ENCODING`: the text is not a sequence of Unicode code points. In a string, a surrogate that
 *   is not half of a pair; in octets, and in the octets a fragment's characters and
 *   percent-encodings stand for, a sequence that is not well-formed UTF-8, an overlong form, an
 *   encoded surrogate, a code point past U+10FFFF and a sequence cut short among them. The index
 *   is the surrogate, or the first octet of the sequence that is not well-formed: in the
 *   fragment form, the character that octet is written in, a `%` where it is percent-encoded.
 * - `START`: the pointer is not empty and its first character is not `/`. The index is 0.
 * - `ESCAPE`: a `~` not followed by `0` or `1`, the end of the text included. The index is the
 *   `~`: in the fragment form, the `%` of a `~` written `%7E`.
 */
export type JsonPointerSyntaxReason = 'CHARACTER' | 'PERCENT' | 'ENCODING' | 'START' | 'ESCAPE';

/**
 * Why and where a text is not a JSON Pointer in the form read, as data: what
 * `jsonPointerRefusal` and `jsonPointerFragmentRefusal` answer and a
 * {@link JsonPointerSyntaxError} states.
 */
export interface JsonPointerSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: JsonPointerSyntaxReason;
  /**
   * The index, from 0, of what the {@link reason} names, in the unit of the text given: UTF-16
   * units of a string and octets of a `Uint8Array`. Every reason names an index.
   */
  readonly index: number;
}

/** The units of the text a message quotes at most; past that, the index shows the fault. */
const QUOTED = 40;

/**
 * Thrown by `parseJsonPointer` and `parseJsonPointerFragment` when the text is not a JSON
 * Pointer in the form read, and by nothing else. {@link reason} and {@link index} say what was
 * wrong and where, and are the same in every port of this library. The message is for reading
 * and may change: it quotes at most the first 40 units of the text, and shows each one outside
 * printable ASCII, and `"` and `\`, as `\uXXXX`, so that no text can break, forge or reorder a
 * line of a log.
 */
export class JsonPointerSyntaxError extends SyntaxError {
  override readonly name = 'JsonPointerSyntaxError';

  /** Why the text was refused. */
  readonly reason: JsonPointerSyntaxReason;

  /**
   * The index, from 0, of what the {@link reason} names, in the unit of the text given: UTF-16
   * units of a string, which is what `String.prototype.charCodeAt` takes, and octets of a
   * `Uint8Array`. In a string it is never inside a surrogate pair, so the number of code points
   * before it is exact. Every reason names an index.
   */
  readonly index: number;

  constructor(reason: JsonPointerSyntaxReason, index: number, text: string | Uint8Array) {
    super(message(reason, index, text));
    this.reason = reason;
    this.index = index;
  }
}

function message(
  reason: JsonPointerSyntaxReason,
  index: number,
  text: string | Uint8Array,
): string {
  const quoted = ` in "${quote(text)}"`;
  switch (reason) {
    case 'CHARACTER':
      return `expected a character of a URI fragment at index ${String(index)}${quoted}`;
    case 'PERCENT':
      return `expected two hexadecimal digits after '%' at index ${String(index)}${quoted}`;
    case 'ENCODING':
      return `expected a Unicode character at index ${String(index)}${quoted}`;
    case 'START':
      return `expected '/' at index ${String(index)}${quoted}`;
    case 'ESCAPE':
      return `expected '0' or '1' after '~' at index ${String(index)}${quoted}`;
  }
}

/**
 * Escapes by unit and not by code point, so that a lone surrogate, the half of a pair the 40th
 * unit cuts, and an octet of a sequence that is no UTF-8 are written as what they are.
 */
function quote(text: string | Uint8Array): string {
  const end = Math.min(text.length, QUOTED);
  let out = '';
  for (let i = 0; i < end; i++) {
    const unit = typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c) {
      out += String.fromCharCode(unit);
    } else {
      out += `\\u${unit.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return end < text.length ? `${out}...` : out;
}
