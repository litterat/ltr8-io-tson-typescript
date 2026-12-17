/**
 * TSON's reading of an I-Regexp pattern: the RFC 9485 library `@ltr8/iregex`.
 *
 * Published as `@ltr8/tson/regex`, and the only door to `@ltr8/iregex` from the rest of the
 * package, which a `no-restricted-imports` rule enforces, so that one module names the
 * dependency and what TSON calls its parts.
 *
 * TSON pins RFC 9485 as a strict gate — "an implementation MUST implement the pinned dialect as
 * specified... and MUST document any divergence it cannot avoid" ([TSON-SCHEMA] §9). The one
 * divergence is inherited from the RFC itself, which pins no Unicode version: `\p{..}` and
 * `\P{..}` are judged by the host's General_Category, so a category test can disagree with
 * another conforming implementation on a host of another Unicode version, for a code point one
 * of the two does not assign or the two categorise differently.
 *
 * The error a refused pattern throws is the library's own {@link IRegexSyntaxError}, which is no
 * `TsonError`: the schema layer that compiles a pattern is what wraps it, and a bad pattern in a
 * schema surfaces to a caller as a `TsonSchemaValidationError`.
 */
export { IRegexConstraintError, IRegexLimitError, IRegexSyntaxError } from '@ltr8/iregex';
export type { GeneralCategorySource, IRegex as Regex } from '@ltr8/iregex';

import { type GeneralCategorySource, type IRegex, iregexParser } from '@ltr8/iregex';

/**
 * The longest pattern the library reads at its default, which TSON keeps: a longer pattern is
 * refused under §9.1, where its refusal states no bound.
 */
export const PATTERN_MAX_LENGTH = 1024;

const HOST = iregexParser();

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3) and compiles it, returning a pattern ready to match.
 * Every refusal a pattern can meet is met here: a pattern that was returned matches without
 * throwing an {@link IRegexSyntaxError}.
 *
 * `generalCategory` judges `\p{..}` and `\P{..}`; the host does where it is absent, which is how
 * every pattern of a schema is read.
 *
 * @throws IRegexSyntaxError if `pattern` is not valid I-Regexp; `position` is a code-point index
 *   into `pattern`.
 * @throws IRegexConstraintError if `pattern` is longer than the library's default length.
 * @throws IRegexLimitError if `pattern` passes the library's expansion, nesting or quantity
 *   limit.
 */
export function parseRegex(pattern: string, generalCategory?: GeneralCategorySource): IRegex {
  return generalCategory === undefined
    ? HOST.parse(pattern)
    : iregexParser({ generalCategory }).parse(pattern);
}
