/**
 * A native RFC 9485 (I-Regexp) engine.
 *
 * This subtree is a true leaf — it names no TSON type, carries no Unicode data and imports
 * nothing outside itself, which an `import-x/no-restricted-paths` zone enforces. That isolation
 * is deliberate: I-Regexp is an external standard, and the engine could reasonably become its own
 * package. `pattern/` is the rest of the package's only door to it, and what `@ltr8/tson/regex`
 * publishes.
 *
 * {@link parseRegex} validates a pattern against the RFC's grammar (`parse.ts`), rejecting
 * anything outside the interoperable subset — `\d`/`\w`/`\s`, character-class subtraction,
 * capture/back-references, lookaround, Unicode blocks, non-greedy quantifiers — as a
 * {@link TsonRegexSyntaxError}, no separate rejection pass needed, and compiles it (`nfa.ts`).
 * The resulting {@link Regex} matches in time linear in the input (`pike.ts` — no backtracking,
 * so no ReDoS). What is published is the pattern, the match and the refusal: the syntax tree and
 * the automaton are the engine's own.
 *
 * **A pattern is bounded where it is parsed, never where it is matched.** A bounded quantifier
 * repeats its atom when compiled, so `a{0,1000000}` or the nested `(a{1000}){1000}` would compile
 * to an enormous automaton; RFC 9485 allows an implementation to limit such quantifiers, and a
 * pattern whose automaton would pass 200,000 instructions is refused. So is one whose groups nest
 * more than 1,000 deep. Neither parsing nor matching takes more of the call stack for a longer or
 * more deeply nested pattern. Matching costs each character of the input at most one step through
 * each instruction of the automaton, so a caller that takes both patterns and inputs from
 * untrusted sources bounds the length of the input as well.
 *
 * **`\p{...}`/`\P{...}` is judged by a source of general categories**, a function from a code
 * point to its two-letter General_Category. The engine carries no table of its own: where a
 * caller passes no source the host's own Unicode data answers (`hostCategories.ts`), and a caller
 * for whom two hosts must agree passes the table it means. RFC 9485 pins no Unicode version, so a
 * category test can disagree with another conforming implementation judging by a different
 * Unicode release, for a code point reassigned between the two versions.
 */
export { TsonRegexSyntaxError } from './errors.js';
export type { GeneralCategorySource } from './regexCategory.js';

import { hostGeneralCategory } from './hostCategories.js';
import { compileNfa } from './nfa.js';
import { parseIRegex } from './parse.js';
import { matcherOf } from './pike.js';
import type { GeneralCategorySource } from './regexCategory.js';

/**
 * A parsed I-Regexp pattern (RFC 9485), ready to match input. Returned by {@link parseRegex};
 * there is no other way to construct one, so `pattern` is always what actually parsed. It holds
 * nothing a match changes, so one may be matched from within another's match.
 */
export interface Regex {
  /** The source pattern text this was parsed from. */
  readonly pattern: string;
  /**
   * Whether `input` matches this pattern in its entirety (RFC 9485 §3's full-match semantics): the
   * pattern is never searched for within the input. RFC 9485 matches sequences of Unicode scalar
   * values, so an input holding a lone surrogate matches no pattern. Time is linear in the length
   * of the input, at a cost per character the expansion limit bounds.
   *
   * @throws RangeError if the category source answers with a value that is not one of the 29
   *   two-letter general categories a scalar value can have.
   */
  matches(input: string): boolean;
}

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3) and compiles it, returning a {@link Regex} ready to
 * match. Every refusal a pattern can meet is met here: a `Regex` that was returned matches
 * without throwing a {@link TsonRegexSyntaxError}.
 *
 * `generalCategory` judges `\p{..}` and `\P{..}`; the host's own Unicode data does where it is
 * absent. It lets a caller judge by the Unicode version it means.
 *
 * @throws TsonRegexSyntaxError if `pattern` is not valid I-Regexp, or passes the expansion or the
 *   nesting limit; `position` is a code-point index into `pattern`.
 */
export function parseRegex(
  pattern: string,
  generalCategory: GeneralCategorySource = hostGeneralCategory,
): Regex {
  const matches = matcherOf(compileNfa(parseIRegex(pattern), pattern, generalCategory));
  return { pattern, matches };
}
