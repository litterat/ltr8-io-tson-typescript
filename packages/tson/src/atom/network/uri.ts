/**
 * Parses and validates against the meta's `uri_type` and the kernel's `iri_type` constructors
 * (§5.5's `!uri_reference`/`!uri` and `!iri_reference`/`!iri`, RFC 3986 and RFC 3987). The
 * grammar is the internet library's. A URI is US-ASCII, and a character beyond it is a parse
 * error that points at `!iri`; a relative reference under a type that withdraws `allow_relative`
 * is a validation error, since it is well-formed and outside the value space.
 *
 * Length facets count code points, never UTF-16 units.
 *
 * **`pattern` (I-Regexp, RFC 9485) is enforced, but not by this module** -- see `email.ts`'s own
 * TSDoc for where and why: `compiler/atomBuilder.ts`'s own `withTextFacets` wraps this parser's
 * `read` with the same `pattern`/`members` checks `text.ts` runs for `text_type`/`regex_type`
 * directly. `minLength`/`maxLength`/`length`/`schemes` are enforced directly, below, in this
 * atom's own order, which puts the length facets between the scheme being required and the
 * scheme being one of a list.
 *
 * Host value is `string`, the authored text unchanged, which is also what the library's value
 * is: a reference is the text it was written as, and nothing rewrites its percent-encoding case
 * or its components.
 */

import { iriDetail } from './iriDiagnostic.js';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import { iriComponents, iriParser, uriParser } from '@ltr8/internet';
import { lengthRefusal } from '../../core/limits.js';

/**
 * The readers of a reference, each at the internet library's default length, 8,192: a longer
 * text is refused under §9.1, and the type's own length facets are judged on the text after the
 * read.
 */
const IRI = iriParser();
const URI = uriParser();
/** The internet library's default length for a reference, where its refusal states none. */
const REFERENCE_MAX_LENGTH = 8192;
import type { IriType, UriType } from '../../schema/meta/atoms-text.js';
import type { AtomToken, AtomType } from '../contract.js';
import type { UriShape } from './uriGrammar.js';
import { codePointLength, quote } from '@ltr8/unicode-units';

/**
 * Parses `text` as a reference under the grammar of `iri`, returning its shape. A character beyond
 * US-ASCII under the URI grammar is a {@link TsonAtomParseError} that points at the IRI family;
 * any other grammar failure is one too. Shared with the directive-argument check (§2.2.1, §3.3).
 */
export function parseReference(text: string, iri: boolean, typeRef: string): UriShape {
  const family = iri ? 'IRI' : 'URI';
  const reference = iri ? IRI.tryParse(text) : URI.tryParse(text);
  if (reference !== undefined) {
    const components = iriComponents(reference);
    const fragment = components.fragment !== undefined;
    return components.scheme === undefined ? { fragment } : { scheme: components.scheme, fragment };
  }
  // The library is asked why only once it has refused, and makes no error of its own.
  const refused = iri ? IRI.refusal(text) : URI.refusal(text);
  if (refused === undefined) {
    throw new TsonInternalError(`'${typeRef}': a text refused as a reference has no refusal`);
  }
  if ('constraint' in refused) {
    throw lengthRefusal('internet', iri ? 'iri' : 'uri', refused.bound ?? REFERENCE_MAX_LENGTH);
  }
  // A character beyond US-ASCII makes the text an IRI (RFC 3987), which is iri_type's family, so
  // the refusal points at the other family rather than at the URI grammar.
  if (!iri && refused.reason === 'NON_ASCII') {
    throw new TsonAtomParseError(
      typeRef,
      `${quote(text)} ${iriDetail(text, false, refused.reason, refused.index)}; an IRI is written !iri`,
      'a URI',
    );
  }
  throw new TsonAtomParseError(
    typeRef,
    `${quote(text)} is not a valid ${family} (${iri ? 'RFC 3987' : 'RFC 3986'}): it ${iriDetail(text, iri, refused.reason, refused.index)}`,
    iri ? 'an IRI' : 'a URI',
  );
}

/**
 * Whether `text` is an RFC 3987 `IRI-reference` -- the grammar of a directive's argument (§2.2.1,
 * §3.3), which may be relative and may carry characters beyond US-ASCII.
 *
 * @throws TsonLimitRefusedError if `text` is longer than the internet library reads a reference:
 *   another processor may read it, so it is refused under §9.1 and is no verdict.
 */
export function isIriReference(text: string): boolean {
  return iriReferenceFault(text) === undefined;
}

/**
 * What is wrong with `text` as an RFC 3987 `IRI-reference`, worded to follow `it `, or
 * `undefined` where it is one.
 *
 * @throws TsonLimitRefusedError if `text` is longer than the internet library reads a reference.
 */
export function iriReferenceFault(text: string): string | undefined {
  if (IRI.isValid(text)) return undefined;
  const refused = IRI.refusal(text);
  if (refused === undefined) {
    throw new TsonInternalError('an IRI-reference refused has no refusal');
  }
  if ('constraint' in refused) {
    throw lengthRefusal('internet', 'iri', refused.bound ?? REFERENCE_MAX_LENGTH);
  }
  return iriDetail(text, true, refused.reason, refused.index);
}

/**
 * Builds the `AtomType` for one fully-parameterised `uri_type` or `iri_type` instance. `typeRef`
 * names the type for error reporting, e.g. `'uri'` for core's `uri => !uri_reference ^ {
 * allow_relative: false }`.
 */
export function createUriParser(typeRef: string, constraints: UriType | IriType): AtomType<string> {
  const iri = constraints.kind === 'iri_type';
  const absolute = iri ? 'an RFC 3987 IRI' : 'an RFC 3986 URI';

  function read(token: AtomToken): string {
    const text = token.text;
    validate(text, parseReference(text, iri, typeRef));
    return text;
  }

  function validate(text: string, parsed: UriShape): void {
    if (!constraints.allowRelative && parsed.scheme === undefined) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is a relative reference, and the type requires a scheme`,
        absolute,
      );
    }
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
    if (constraints.schemes !== undefined) {
      const actual = parsed.scheme === undefined ? undefined : foldAscii(parsed.scheme);
      if (actual === undefined || !constraints.schemes.some((s) => foldAscii(s) === actual)) {
        const admitted = `scheme one of (${constraints.schemes.join(', ')})`;
        throw new TsonAtomValidationError(
          typeRef,
          parsed.scheme === undefined
            ? `${quote(text)} has no scheme, and the type admits ${admitted}`
            : `${quote(text)} has scheme ${quote(parsed.scheme)}, and the type admits ${admitted}`,
          admitted,
        );
      }
    }
    if (!constraints.allowFragment && parsed.fragment) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} has a fragment, which the type refuses`,
        'no fragment',
      );
    }
  }

  function write(value: string): string {
    return value;
  }

  return { read, write };
}

/** ASCII case folding of a scheme (RFC 3986 §3.1): only A-Z move. */
function foldAscii(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out += code >= 0x41 && code <= 0x5a ? String.fromCharCode(code + 0x20) : text.charAt(i);
  }
  return out;
}
