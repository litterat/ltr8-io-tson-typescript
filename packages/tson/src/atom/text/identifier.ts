/**
 * Parses and validates against the kernel's `unicode.identifier_type` constructor -- a UAX #31 identifier
 * profile with `text_type`'s facets inside it (§5.5, §7.7). The kernel's `identifier` instance is
 * the type of every naming position in the series; other instances name an outside system's
 * positions under that system's own profile.
 *
 * **The text is put into the `normalization` form, then the profile judges it, then the text
 * facets** (§5.5). The value is the normalised text, so the profile asks whether the *value* is a
 * name: under `NFKC_CASEFOLD`, a profile of lowercase letters admits `Content-Type`. A name the
 * profile refuses is a grammar violation whatever its facets say -- a {@link TsonAtomParseError},
 * which the readers report as a resolver error -- so a refinement's `pattern` or `members` is only
 * ever asked of a well-formed name.
 *
 * **A text past what the library reads is refused, not judged** (§9.1): more than 8,192 code
 * points or 30 marks in a row as it is written, which bound the cost of normalizing it, or a value
 * of more than 2,048 code points, the most the library's parser is made to read. Another
 * processor may read such a name, so none is a verdict.
 *
 * **What is here is only the atom.** `@ltr8/unicode-identifier` owns the profile, beside the
 * tables it reads, because it is not a parser: it answers *is this a legal name* over text a caller
 * already holds, and each caller decides what a failure becomes. The rule that a name the profile
 * refuses is a *parse* failure is this position's answer. Name hygiene (§8.2) is not here either:
 * it is a policy over the value, applied by the reader that holds the policy
 * (`compiler/atomBuilder.ts`, `json/schema/atoms.ts`).
 */
import { TsonAtomParseError, TsonInternalError } from '../../core/errors.js';
import { identifierLimitRefusal, lengthRefusal } from '../../core/limits.js';
import type { IdentifierType } from '../../schema/meta/atoms-text.js';
import { identifierMessage } from '../../core/identifierMessage.js';
import {
  identifierParser,
  identifierProfileOf,
  identifierViolation,
  normalize,
} from '@ltr8/unicode-identifier';
import { describeToken } from '../describeToken.js';
import type { AtomToken, AtomType } from '../contract.js';
import { createTextFacets } from './text.js';

/** The `expected` fragment a name outside the profile reports (`atom/contract.ts`'s grammar shape). */
const EXPECTED = 'an identifier';

/** The most code points the library's parser reads of a value, which TSON bounds no shorter. */
const MAX_LENGTH = 2048;

/** Builds the `AtomType` for one fully-parameterised `identifier_type` instance. */
export function createIdentifierParser(
  typeRef: string,
  constraints: IdentifierType,
): AtomType<string> {
  const profile = identifierProfileOf(constraints);
  const facets = createTextFacets(typeRef, constraints);
  const form = constraints.normalization;
  // `min_length` is the text facets', so the library is given no `minLength`.
  const parser = identifierParser({ profile, maxLength: MAX_LENGTH });

  return {
    read(token: AtomToken): string {
      const read = parser.tryParse(token.text);
      if (read !== undefined) {
        facets(read, describeToken(token.text, read, form));
        return read;
      }
      const refused = parser.refusal(token.text);
      if (refused !== undefined && 'limit' in refused) {
        throw identifierLimitRefusal(refused.limit, refused.bound);
      }
      if (refused !== undefined && 'constraint' in refused) {
        throw lengthRefusal(
          'unicode-identifier',
          'identifier',
          refused.bound ?? MAX_LENGTH,
          'code points once normalized',
        );
      }
      // A name outside the profile is worded from the value, as the profile judges it.
      const value = normalize(form, token.text);
      const found = identifierViolation(profile, value);
      const violation = found === undefined ? undefined : identifierMessage(value, found);
      if (violation !== undefined) {
        // The profile locates a character by its index in the value, so the value stays in its
        // sentence; the written spelling leads it wherever the form changed the text.
        throw new TsonAtomParseError(
          typeRef,
          value === token.text
            ? violation
            : `${describeToken(token.text, value, form)}: ${violation}`,
          EXPECTED,
        );
      }
      throw new TsonInternalError(`'${typeRef}': a name the library refuses breaks no rule`);
    },
    write: (value: string): string => value,
  };
}
