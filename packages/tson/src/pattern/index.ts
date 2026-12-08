/**
 * TSON's reading of an I-Regexp pattern: the RFC 9485 library `@ltr8/iregex`, with `\p{..}` and
 * `\P{..}` judged by the checked-in General_Category tables of `unicode/`.
 *
 * Published as `@ltr8/tson/regex`, and the only door to `@ltr8/iregex` from the rest of the
 * package, which a `no-restricted-imports` rule enforces. The library itself carries no Unicode
 * data and asks the host where its caller passes no source, and what a `pattern` facet or a
 * `regex` value means must not depend on the host: a TSON document's identity can be a hash of
 * its bytes ([TSON-DATA] §2.2.1), and two runtimes on different Unicode versions would disagree
 * about which values a schema admits. TSON pins RFC 9485 as a strict gate — "an implementation
 * MUST implement the pinned dialect as specified... and MUST document any divergence it cannot
 * avoid" ([TSON-SCHEMA] §9). The one divergence, inherited from the RFC itself: RFC 9485 pins no
 * Unicode version, so a category test here, at {@link UNICODE_VERSION}, can disagree with another
 * conforming implementation judging by a different Unicode release, for a code point reassigned
 * between the two.
 *
 * The error a refused pattern throws is the library's own {@link IRegexSyntaxError}, which is no
 * `TsonError`: the schema layer that compiles a pattern is what wraps it, and a bad pattern in a
 * schema surfaces to a caller as a `TsonSchemaValidationError`.
 */
export { IRegexSyntaxError } from '@ltr8/iregex';
export type { GeneralCategorySource, IRegex as Regex } from '@ltr8/iregex';
export {
  GENERAL_CATEGORY_UNICODE_VERSION as UNICODE_VERSION,
  generalCategory,
} from '../unicode/general-category.js';

import { type GeneralCategorySource, type IRegex, parseIRegex } from '@ltr8/iregex';
import { generalCategory as tableCategories } from '../unicode/general-category.js';

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3) and compiles it, returning a pattern ready to match.
 * Every refusal a pattern can meet is met here: a pattern that was returned matches without
 * throwing an {@link IRegexSyntaxError}.
 *
 * `generalCategory` judges `\p{..}` and `\P{..}`; the checked-in tables do where it is absent,
 * which is how every pattern of a schema is read.
 *
 * @throws IRegexSyntaxError if `pattern` is not valid I-Regexp, or passes the library's expansion
 *   or nesting limit; `position` is a code-point index into `pattern`.
 */
export function parseRegex(
  pattern: string,
  generalCategory: GeneralCategorySource = tableCategories,
): IRegex {
  return parseIRegex(pattern, generalCategory);
}
