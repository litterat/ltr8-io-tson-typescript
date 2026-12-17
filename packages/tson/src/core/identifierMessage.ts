import { type Violation } from '@ltr8/unicode-identifier';
import { codePointIndex } from '@ltr8/unicode-units';

/**
 * The message of an identifier violation as a diagnostic states it: the character's place
 * counted in code points.
 *
 * A violation locates a character by its string index, which is what `String.prototype.codePointAt`
 * takes and which counts a supplementary character as two. A diagnostic is read against a
 * document, by a reader who counts characters and may be running no JavaScript, so the index it
 * states is the code point's index in the name, as every position this processor reports is a
 * code point's. The two differ only after a supplementary character.
 *
 * `text` is the text the violation is of.
 */
export function identifierMessage(text: string, violation: Violation): string {
  const { index, codePoint, message } = violation;
  if (index === undefined) return message;
  const ordinal = codePointIndex(text, index);
  // TRIAL: the library's message names the character by its place alone and holds nothing of the
  // text; the diagnostic quotes the text and names the character, from the violation's fields.
  const stated = `the character at index ${String(index)}`;
  if (codePoint === undefined || !message.startsWith(stated)) return message;
  const hex = codePoint.toString(16).toUpperCase().padStart(4, '0');
  return `'${text}': U+${hex} at index ${String(ordinal)}${message.slice(stated.length)}`;
}
