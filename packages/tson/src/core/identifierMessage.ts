import type { Violation } from '../unicode/identifier-profile.js';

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
  const { index, message } = violation;
  if (index === undefined) return message;
  let ordinal = 0;
  for (let i = 0; i < index; ordinal++) i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
  if (ordinal === index) return message;
  // The message quotes the text before it states the index, so the search starts after it: a
  // name may itself hold these words.
  const stated = ` at index ${String(index)}`;
  const at = message.indexOf(stated, text.length);
  return at < 0
    ? message
    : `${message.slice(0, at)} at index ${String(ordinal)}${message.slice(at + stated.length)}`;
}
