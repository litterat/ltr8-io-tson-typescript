/**
 * The NFC rule of an unquoted token (§7.2.1): an unquoted token MUST be in Unicode Normalization
 * Form C in the source text, and one that is not is a lexer error. A quoted token is exempt and
 * keeps its exact content. Raising the error from a `false` result is the lexer's.
 */

/** The first code point NFC normalization can change: below it, every code point is its own NFC form. */
const COMBINING_MARK_THRESHOLD = 0x0300;

/**
 * Whether `text`, whose highest code point is `maxCodePoint`, is in NFC.
 *
 * The lexer decodes every code point of a token as it scans and tracks the running maximum for
 * free, so the scan `isNfc` makes is not repeated here. A token whose highest code point is
 * below U+0300 holds no combining mark and is NFC by construction, decided before
 * `String.prototype.normalize` runs and allocates; almost every unquoted token of almost every
 * document is a plain ASCII identifier, which is this case.
 *
 * The caller must pass the true maximum: a value too low wrongly takes the fast path.
 */
export function isUnquotedTokenNfc(text: string, maxCodePoint: number): boolean {
  if (maxCodePoint < COMBINING_MARK_THRESHOLD) return true;
  return text.normalize('NFC') === text;
}
