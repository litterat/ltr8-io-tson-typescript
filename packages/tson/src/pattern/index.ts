/**
 * TSON's reading of an I-Regexp pattern: the RFC 9485 engine of `regex/`, with `\p{..}` and
 * `\P{..}` judged by the checked-in General_Category tables of `unicode/`.
 *
 * Published as `@ltr8/tson/regex`, and the only door to `regex/` from the rest of the package,
 * which an `import-x/no-restricted-paths` zone enforces. The engine itself carries no Unicode
 * data and asks the host where its caller passes no source, and what a `pattern` facet or a
 * `regex` value means must not depend on the host: a TSON document's identity can be a hash of
 * its bytes ([TSON-DATA] §2.2.1), and two runtimes on different Unicode versions would disagree
 * about which values a schema admits. TSON pins RFC 9485 as a strict gate — "an implementation
 * MUST implement the pinned dialect as specified... and MUST document any divergence it cannot
 * avoid" ([TSON-SCHEMA] §9). The one divergence, inherited from the RFC itself: RFC 9485 pins no
 * Unicode version, so a category test here, at {@link UNICODE_VERSION}, can disagree with another
 * conforming implementation judging by a different Unicode release, for a code point reassigned
 * between the two.
 */
export * from '../regex/errors.js';
export type {
  Alternation,
  AnyChar,
  CategoryEscape,
  CharClass,
  ClassMember,
  ClassRange,
  GeneralCategorySource,
  Group,
  Literal,
  Regex,
  RegexCategory,
  RegexNode,
  Repeat,
  Sequence,
} from '../regex/index.js';
export { parseIRegex, toCodePoints } from '../regex/index.js';
export {
  GENERAL_CATEGORY_UNICODE_VERSION as UNICODE_VERSION,
  generalCategory,
} from '../unicode/general-category.js';

import { type GeneralCategorySource, type Regex, parseRegex as parse } from '../regex/index.js';
import { generalCategory as tableCategories } from '../unicode/general-category.js';

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3) and compiles it, returning a {@link Regex} ready to
 * match. Every refusal a pattern can meet is met here: a `Regex` that was returned matches
 * without throwing a {@link TsonRegexSyntaxError}.
 *
 * `generalCategory` judges `\p{..}` and `\P{..}`; the checked-in tables do where it is absent,
 * which is how every pattern of a schema is read.
 *
 * @throws TsonRegexSyntaxError if `pattern` is not valid I-Regexp, or passes the expansion or the
 *   nesting limit; `position` is a code-point index into `pattern`.
 */
export function parseRegex(
  pattern: string,
  generalCategory: GeneralCategorySource = tableCategories,
): Regex {
  return parse(pattern, generalCategory);
}
