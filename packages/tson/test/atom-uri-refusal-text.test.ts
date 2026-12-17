/**
 * Each refusal of the URI and IRI atoms by its error class and its message, one per sentence TSON
 * words from the internet library's reason and index (`atom/network/iriDiagnostic.ts`): the URI
 * and IRI rows of the reference's `HostUriMacRefusalTextTest`. Characters beyond ASCII are
 * escapes, and no row's index follows a character beyond U+FFFF, so its index is the same in code
 * points as in the reference's UTF-16 units.
 */

import { describe, expect, it } from 'vitest';

import { createUriParser } from '../src/atom/network/uri.js';
import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import type { IriType, UriType } from '../src/schema/meta/atoms-text.js';

type Read = (text: string) => unknown;

const URI_TYPE: UriType = {
  kind: 'uri_type',
  spec: 'https://www.rfc-editor.org/rfc/rfc3986',
  allowRelative: true,
  allowFragment: true,
  normalization: 'NONE',
};
const IRI_TYPE: IriType = {
  kind: 'iri_type',
  spec: 'https://www.rfc-editor.org/rfc/rfc3987',
  allowRelative: true,
  allowFragment: true,
  normalization: 'NFC',
};

const reader =
  (typeRef: string, type: UriType | IriType): Read =>
  (text) =>
    createUriParser(typeRef, type).read({ text, form: 'single-line' });

const URI_REFERENCE = reader('uri_reference', URI_TYPE);
const URI = reader('uri', { ...URI_TYPE, allowRelative: false });
const IRI_REFERENCE = reader('iri_reference', IRI_TYPE);
const IRI = reader('iri', { ...IRI_TYPE, allowRelative: false });

const REFUSALS: readonly (readonly [
  Read,
  string,
  typeof TsonAtomParseError | typeof TsonAtomValidationError,
  string,
])[] = [
  [
    URI_REFERENCE,
    'https://example.com/caf\u00E9',
    TsonAtomParseError,
    '"https://example.com/caf\u00E9" has U+00E9 at index 23, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    'a b\u00E9',
    TsonAtomParseError,
    '"a b\u00E9" has U+00E9 at index 3, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    'a\u00E9:x',
    TsonAtomParseError,
    '"a\u00E9:x" has U+00E9 at index 1, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    '//[::1]\u00E9',
    TsonAtomParseError,
    '"//[::1]\u00E9" has U+00E9 at index 7, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    '//[\u00E9]',
    TsonAtomParseError,
    '"//[\u00E9]" has U+00E9 at index 3, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    '//a:\u00E9',
    TsonAtomParseError,
    '"//a:\u00E9" has U+00E9 at index 4, beyond the US-ASCII of a URI (RFC 3986 \u00A72); an IRI is written !iri',
  ],
  [
    URI_REFERENCE,
    'http://a:b/',
    TsonAtomParseError,
    '"http://a:b/" is not a valid URI (RFC 3986): it has "b" at index 9 in the port, which is digits only',
  ],
  [
    URI_REFERENCE,
    'http://[::1/',
    TsonAtomParseError,
    '"http://[::1/" is not a valid URI (RFC 3986): it has an IP literal opened at index 7 and never closed',
  ],
  [
    URI_REFERENCE,
    'http://[::1]x/',
    TsonAtomParseError,
    '"http://[::1]x/" is not a valid URI (RFC 3986): it has "x" at index 12, where only a port may follow an IP literal',
  ],
  [
    URI_REFERENCE,
    'http://[1::2::3]/',
    TsonAtomParseError,
    '"http://[1::2::3]/" is not a valid URI (RFC 3986): it has "[1::2::3]", which is not an IPv6 address (RFC 3986 \u00A73.2.2)',
  ],
  [
    URI_REFERENCE,
    'http://[v1]/',
    TsonAtomParseError,
    '"http://[v1]/" is not a valid URI (RFC 3986): it has "[v1]", which is not an IPvFuture literal (RFC 3986 \u00A73.2.2)',
  ],
  [
    URI_REFERENCE,
    'a:b/%4',
    TsonAtomParseError,
    '"a:b/%4" is not a valid URI (RFC 3986): it has a \'%\' at index 4 not followed by two hex digits',
  ],
  [
    URI_REFERENCE,
    'http://example.com/a b',
    TsonAtomParseError,
    '"http://example.com/a b" is not a valid URI (RFC 3986): it has " " at index 20, which a URI may not hold in the path',
  ],
  [
    URI_REFERENCE,
    '1a:b',
    TsonAtomParseError,
    '"1a:b" is not a valid URI (RFC 3986): it has \':\' at index 2 in its first segment, which a relative reference may not hold (RFC 3986 \u00A74.2) and a scheme may not precede',
  ],
  [
    URI_REFERENCE,
    'http://u^@h/',
    TsonAtomParseError,
    '"http://u^@h/" is not a valid URI (RFC 3986): it has "^" at index 8, which a URI may not hold in the userinfo',
  ],
  [
    URI_REFERENCE,
    'a:b?q^',
    TsonAtomParseError,
    '"a:b?q^" is not a valid URI (RFC 3986): it has "^" at index 5, which a URI may not hold in the query',
  ],
  [
    URI_REFERENCE,
    'a:b#f#',
    TsonAtomParseError,
    '"a:b#f#" is not a valid URI (RFC 3986): it has "#" at index 5, which a URI may not hold in the fragment',
  ],
  [
    URI_REFERENCE,
    'http://h^/',
    TsonAtomParseError,
    '"http://h^/" is not a valid URI (RFC 3986): it has "^" at index 8, which a URI may not hold in the host',
  ],
  [
    URI,
    'foo/bar',
    TsonAtomValidationError,
    '"foo/bar" is a relative reference, and the type requires a scheme',
  ],
  [
    IRI_REFERENCE,
    'https://example.com/\uE000',
    TsonAtomParseError,
    '"https://example.com/\uE000" is not a valid IRI (RFC 3987): it has U+E000 at index 20, a private-use character RFC 3987 admits only in the query',
  ],
  [
    IRI_REFERENCE,
    'https://example.com/a#\uE000',
    TsonAtomParseError,
    '"https://example.com/a#\uE000" is not a valid IRI (RFC 3987): it has U+E000 at index 22, a private-use character RFC 3987 admits only in the query',
  ],
  [
    IRI_REFERENCE,
    'https://example.com/\uFDD0',
    TsonAtomParseError,
    '"https://example.com/\uFDD0" is not a valid IRI (RFC 3987): it has U+FDD0 at index 20, which RFC 3987 admits nowhere in an IRI',
  ],
  [
    IRI_REFERENCE,
    'https://example.com/a b',
    TsonAtomParseError,
    '"https://example.com/a b" is not a valid IRI (RFC 3987): it has " " at index 21, which an IRI may not hold in the path',
  ],
  [
    IRI_REFERENCE,
    'http://[v1.\u00E9]/',
    TsonAtomParseError,
    '"http://[v1.\u00E9]/" is not a valid IRI (RFC 3987): it has "[v1.\u00E9]", which is not an IPvFuture literal (RFC 3986 \u00A73.2.2)',
  ],
  [
    IRI_REFERENCE,
    'http://[::1]/\uD800',
    TsonAtomParseError,
    '"http://[::1]/\\uD800" is not a valid IRI (RFC 3987): it has U+D800 at index 13, which RFC 3987 admits nowhere in an IRI',
  ],
  [
    IRI,
    'caf\u00E9/men\u00FC',
    TsonAtomValidationError,
    '"caf\u00E9/men\u00FC" is a relative reference, and the type requires a scheme',
  ],
];

describe('the URI and IRI refusals, in the reference words', () => {
  it.each(REFUSALS.map((row, i) => [i, ...row] as const))(
    'row %i',
    (_, read, text, kind, message) => {
      let thrown: unknown;
      try {
        read(text);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(kind);
      expect((thrown as Error).message).toBe(message);
    },
  );
});
