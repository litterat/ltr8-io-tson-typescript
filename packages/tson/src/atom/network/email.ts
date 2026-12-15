/**
 * Parses and validates against meta.tn's `email_type` constructor (core.tn's `email`, pinned to
 * RFC 5322). Composes `text_type`'s length facets, checked the same way `text.ts` checks its own,
 * plus an address-shape check on top -- without that last part `!email` would say nothing `text`
 * does not.
 *
 * **The format check is a documented subset of RFC 5322, not the whole grammar**, and it is the
 * internet library's mailbox with its domain any `dot-atom-text`, judged as no host name.
 * Accepted is the `dot-atom "@" dot-atom` core: one or more dot-separated atoms of RFC 5322's
 * `atext` on each side, no leading, trailing or doubled dot. Deliberately *not* accepted, though RFC 5322's `addr-spec` admits them: a quoted-string
 * local part (`"a b"@example.com`), a domain literal (`user@[192.0.2.1]`), and comments or
 * folding whitespace anywhere (`user(note)@example.com`). Those forms are legal, essentially
 * unused in the data-interchange setting TSON targets, and accepting them would mean admitting
 * spaces and parentheses into a field most consumers treat as a simple token -- §5.5's own
 * scoping of the RFC 5322 pin, not a narrowing of it.
 *
 * **`pattern` (I-Regexp, RFC 9485) is enforced, but not by this module.** `email_type` composes
 * `text_type`'s `pattern`/`members` facets (§9); `compiler/atomBuilder.ts`'s own `withTextFacets`
 * wraps this parser's `read` with both, the same way `text.ts`'s own `createTextParser` enforces
 * them for `text_type`/`regex_type` directly -- one check reused by every family that composes
 * the facet, rather than a copy grown here too. `minLength`/`maxLength`/`length` are enforced
 * directly, below.
 *
 * Host value is `string`: an address IS-A piece of text (it composes `text_type`), so like
 * `regex.ts` it hands back the text itself rather than a parsed structure.
 */

import { TsonAtomParseError, TsonAtomValidationError } from '../../core/errors.js';
import { mailboxParser } from '../../internet/index.js';
import type { EmailType } from '../../schema/meta/atoms-text.js';
import type { AtomToken, AtomType } from '../contract.js';
import { codePointLength, quote } from '../../unicode-units/index.js';

/**
 * §5.5's `addr-spec`: RFC 5322's `dot-atom-text` on each side, with no length limit. The
 * library's mailbox is otherwise RFC 5321's, whose domain is a host name and whose local part is
 * at most 64 octets, which is narrower than §5.5.
 */
const ADDR_SPEC = mailboxParser({ allowDotAtomDomain: true });

/**
 * Builds the `AtomType` for one fully-parameterised `email_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'email'` for core.tn's unconstrained `email => !email_type {}`.
 */
export function createEmailParser(typeRef: string, constraints: EmailType): AtomType<string> {
  function read(token: AtomToken): string {
    const text = token.text;
    if (!ADDR_SPEC.isValid(text)) {
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid email address -- expected RFC 5322's dot-atom form, ` +
          `local@domain (quoted local parts, domain literals and comments are not accepted; ` +
          `see this module's own TSDoc)`,
        'an RFC 5322 dot-atom address',
      );
    }
    validate(text);
    return text;
  }

  function validate(text: string): void {
    const length = BigInt(codePointLength(text));
    if (constraints.length !== undefined && length !== constraints.length) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is ${length.toString()} characters, expected exactly ${constraints.length.toString()}`,
        `exactly ${constraints.length.toString()} characters`,
      );
    }
    if (constraints.minLength !== undefined && length < constraints.minLength) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is ${length.toString()} characters, less than the minimum ${constraints.minLength.toString()}`,
        `at least ${constraints.minLength.toString()} characters`,
      );
    }
    if (constraints.maxLength !== undefined && length > constraints.maxLength) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is ${length.toString()} characters, more than the maximum ${constraints.maxLength.toString()}`,
        `at most ${constraints.maxLength.toString()} characters`,
      );
    }
    // `pattern` (I-Regexp) is enforced by `compiler/atomBuilder.ts`'s own wrapper, not here --
    // see this module's own TSDoc.
  }

  function write(value: string): string {
    return value;
  }

  return { read, write };
}
