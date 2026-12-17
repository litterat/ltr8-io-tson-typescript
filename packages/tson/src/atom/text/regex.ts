/**
 * Parses and validates against the kernel's `unicode.regex_type` constructor (§5.7): a text that
 * is an I-Regexp pattern (RFC 9485), with `text_type`'s facets. The facets are judged first, as
 * `text_type`'s are, then the pattern is read as I-Regexp. A text that is no I-Regexp is a
 * {@link TsonAtomParseError}; a pattern past the regex library's default length or one of its
 * limits may be one another processor reads, so it is refused under §9.1 and is no verdict.
 *
 * Host value is `string`: the pattern as written. Matching a value against it is the `pattern`
 * facet's business, which reads the pattern again.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import { lengthRefusal, regexLimitRefusal } from '../../core/limits.js';
import {
  IRegexConstraintError,
  IRegexLimitError,
  IRegexSyntaxError,
  parseRegex,
  PATTERN_MAX_LENGTH,
} from '../../pattern/index.js';
import type { RegexType, TextType } from '../../schema/meta/atoms-text.js';
import type { AtomToken, AtomType } from '../contract.js';
import { createTextParser } from './text.js';
import { quote } from '@ltr8/unicode-units';

/**
 * A pattern the library declines for a bound of its own -- its default length, or one of its
 * three limits -- is §8.1's refused outcome, never a finding that the pattern or schema is
 * invalid. Throws that refusal for such an error, and returns for any other.
 */
export function refusedPattern(error: unknown): void {
  if (error instanceof IRegexLimitError) {
    throw regexLimitRefusal(error.limit, error.bound, error.description);
  }
  if (error instanceof IRegexConstraintError) {
    throw lengthRefusal('iregex', 'regex', error.bound ?? PATTERN_MAX_LENGTH);
  }
}

/**
 * The `text_type` facets a `regex_type` carries, under its identical field names but a
 * `kind: 'regex_type'` discriminant `TextType` does not accept. Rebuilt by hand, since
 * `exactOptionalPropertyTypes` forbids spreading the optional fields across.
 */
export function asTextConstraints(atom: RegexType): TextType {
  const { minLength, maxLength, length, pattern, members, normalization } = atom;
  return {
    kind: 'text_type',
    normalization,
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
    ...(length === undefined ? {} : { length }),
    ...(pattern === undefined ? {} : { pattern }),
    ...(members === undefined ? {} : { members }),
  };
}

/**
 * Builds the `AtomType` for one fully-parameterised `regex_type` instance. `typeRef` names the
 * type for error reporting.
 */
export function createRegexParser(typeRef: string, constraints: RegexType): AtomType<string> {
  const text = createTextParser(typeRef, asTextConstraints(constraints));
  return {
    read(token: AtomToken): string {
      const pattern = text.read(token);
      try {
        parseRegex(pattern);
      } catch (error) {
        refusedPattern(error);
        if (!(error instanceof IRegexSyntaxError)) throw error;
        throw new TsonAtomParseError(
          typeRef,
          `${quote(token.text)} is not a valid I-Regexp (RFC 9485): ${error.message}`,
          'an I-Regexp pattern',
        );
      }
      return pattern;
    },
    write: (value: string): string => text.write(value),
  };
}
