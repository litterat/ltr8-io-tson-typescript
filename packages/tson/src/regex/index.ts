/**
 * A native RFC 9485 (I-Regexp) engine.
 *
 * Published as `@ltr8/tson/regex`. This subtree is a true leaf — it names no TSON type and
 * imports nothing outside itself, which an `import-x/no-restricted-paths` zone enforces. That
 * isolation is deliberate: I-Regexp is an external standard, and the engine could reasonably
 * become its own package.
 *
 * {@link parseRegex} validates a pattern against the RFC's grammar (`parse.ts`), rejecting
 * anything outside the interoperable subset — `\d`/`\w`/`\s`, character-class subtraction,
 * capture/back-references, lookaround, Unicode blocks, non-greedy quantifiers — as a
 * {@link TsonRegexSyntaxError}, no separate rejection pass needed, and compiles it (`nfa.ts`).
 * The resulting {@link Regex} matches in time linear in the input (`pike.ts` — no backtracking,
 * so no ReDoS) and decides disjointness against another pattern exactly (`disjoint.ts`).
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
 * point to its two-letter General_Category, and by `categories.ts`'s checked-in tables where a
 * caller passes none — never by a host regex engine, which accepts a Perl-derived superset and
 * drifts across JS engine versions. TSON pins RFC 9485 as a strict gate — "an implementation MUST
 * implement the pinned dialect as specified... and MUST document any divergence it cannot avoid"
 * ([TSON-SCHEMA] §9). The one divergence, inherited from the RFC itself: RFC 9485 pins no Unicode
 * version, so a category test here can disagree with another conforming implementation judging
 * by a different Unicode release, for a code point reassigned between the two versions.
 */
export * from './categories.js';
export * from './errors.js';
export type {
  Alternation,
  AnyChar,
  CategoryEscape,
  CharClass,
  ClassMember,
  ClassRange,
  Group,
  Literal,
  RegexNode,
  Repeat,
  Sequence,
} from './parse.js';
export { parseIRegex, toCodePoints } from './parse.js';
export type { GeneralCategorySource, RegexCategory } from './regexCategory.js';

import { generalCategory as tableCategories } from './categories.js';
import { isDisjoint } from './disjoint.js';
import { compileNfa } from './nfa.js';
import { type RegexNode, parseIRegex } from './parse.js';
import { matcherOf } from './pike.js';
import type { GeneralCategorySource } from './regexCategory.js';

/**
 * A parsed I-Regexp pattern (RFC 9485), ready to match input and to test disjointness against
 * another pattern. Returned by {@link parseRegex}; there is no other way to construct one, so
 * `ast`/`pattern` are always in sync with what actually parsed. It holds nothing a match changes,
 * so one may be matched from within another's match.
 */
export interface Regex {
  /** The source pattern text this was parsed from. */
  readonly pattern: string;
  /** The parsed syntax tree. */
  readonly ast: RegexNode;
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
  /**
   * Whether this pattern and `other` are **disjoint** — no string matches both. Exact (regular
   * languages have decidable intersection emptiness), so this is a definitive yes/no, never
   * "unknown". It reads `categories.ts`'s tables whatever source either pattern was parsed with.
   *
   * **Not a [TSON-SCHEMA] §5.4 choice-disjointness derivation** — that rule is discrimination-
   * class distinctness and forbids proving more ("value-set separation such as disjoint numeric
   * bounds or disjoint patterns does not make a choice disjoint"), so two `regex`-constrained
   * choice variants are both string-class and keep their tags however separated their languages
   * are. This answers the narrower question, for a schema author reasoning about their own
   * patterns.
   */
  isDisjointFrom(other: Regex): boolean;
}

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3) and compiles it, returning a {@link Regex} ready to
 * match and to test disjointness. Every refusal a pattern can meet is met here: a `Regex` that
 * was returned matches without throwing a {@link TsonRegexSyntaxError}.
 *
 * `generalCategory` judges `\p{..}` and `\P{..}`; `categories.ts`'s tables do where it is absent.
 * It lets a caller judge by the Unicode version it means.
 *
 * @throws TsonRegexSyntaxError if `pattern` is not valid I-Regexp, or passes the expansion or the
 *   nesting limit; `position` is a code-point index into `pattern`.
 */
export function parseRegex(
  pattern: string,
  generalCategory: GeneralCategorySource = tableCategories,
): Regex {
  const ast = parseIRegex(pattern);
  const matches = matcherOf(compileNfa(ast, pattern, generalCategory));
  return {
    pattern,
    ast,
    matches,
    isDisjointFrom(other: Regex): boolean {
      return isDisjoint(ast, other.ast);
    },
  };
}
