/**
 * Unicode Normalization Form C.
 *
 * `String.prototype.normalize` is ECMA-262, not `Intl`: present in small-icu Node builds and
 * every browser. Hosts of different Unicode versions answer it alike for every character both
 * assign, since Unicode's normalization stability policy freezes a character's canonical
 * decomposition once it is encoded and adds no new canonically-decomposable characters. It
 * does, though, allocate a new string on every call. Both functions here take a fast path around
 * that: text with no character at or above U+0300, where the combining marks begin, cannot be
 * changed by canonical composition or decomposition, so it is NFC by construction. Almost every
 * name in almost every document is such text.
 */

/** The first code point NFC normalization can change: below it, every code point is its own NFC form. */
const COMBINING_MARK_THRESHOLD = 0x0300;

/** Whether `text` is in NFC. Allocates nothing for text below the combining marks. */
export function isNfc(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= COMBINING_MARK_THRESHOLD) return text.normalize('NFC') === text;
  }
  return true;
}

/** `text` in NFC: `text` itself, with nothing allocated, where it is below the combining marks. */
export function nfc(text: string): string {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= COMBINING_MARK_THRESHOLD) return text.normalize('NFC');
  }
  return text;
}
