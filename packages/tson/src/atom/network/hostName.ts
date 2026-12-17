/**
 * A domain name as a host names it ([TSON-DATA] §5.5's `!hostname`): labels of letters, digits and
 * hyphens (RFC 1123 §2.1), or internationalized labels judged by IDNA2008 (RFC 5890-5893), written
 * as U-labels or as their A-labels in any mix. The value is the name, so every spelling of one
 * name is one value: `Example.COM` and `example.com`, and `xn--bcher-kva.example` and
 * `bücher.example`.
 *
 * **The grammar is the internet library's.** What is a host name, its two forms and why a text is
 * not one are `internet/`'s; what is here is the atom: the value's shape, the facet, and the
 * error a refusal is reported as.
 *
 * **Two forms of one value.** {@link HostnameValue.unicode} is the name with each label as its
 * U-label where it has one, for display and an IRI; {@link HostnameValue.ascii} is the name with
 * each such label as its A-label, for DNS, a URI and HTTP. Each is recovered from the other by
 * Punycode alone, so neither is lost. {@link HostnameValue.text} is the U-label form, the
 * canonical text, and two names are one value exactly when their `ascii` forms are equal -- which
 * is when their `text` forms are.
 *
 * The facet `allow_idn` of `hostname_type` ([TSON-SCHEMA] §5.5) is {@link HostnameFacets}: `false`
 * refuses an internationalized name as a constraint violation, the name being one.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import {
  hostNameAscii,
  hostNameRefusal,
  isIdnHostName,
  tryParseHostName as tryParseName,
  type HostName,
} from '@ltr8/internet';
import type { AtomToken, AtomType } from '../contract.js';
import { hostDetail } from './hostDiagnostic.js';
import { quote } from '@ltr8/unicode-units';

/** The outcome of reading text under a grammar: the value, or why the text is not one. */
export type Syntax<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

/** A {@link Syntax} that failed. */
export function syntaxFailure(reason: string): { readonly ok: false; readonly reason: string } {
  return { ok: false, reason };
}

/** A {@link Syntax} that succeeded. */
export function syntaxSuccess<T>(value: T): { readonly ok: true; readonly value: T } {
  return { ok: true, value };
}

/**
 * A host name, read: the value of a `!hostname` atom. Two host names are one value when their
 * {@link ascii} forms are equal.
 */
export interface HostnameValue {
  readonly kind: 'hostname';
  /** The canonical text: {@link unicode}. */
  readonly text: string;
  /** The name with each internationalized label as its U-label, for display and an IRI. */
  readonly unicode: string;
  /** The name with each internationalized label as its A-label, for DNS, a URI and HTTP. */
  readonly ascii: string;
  /** Whether any label is internationalized -- written as a U-label or an A-label alike. */
  readonly isIdn: boolean;
}

/**
 * The facets of `hostname_type` ([TSON-SCHEMA] §5.5) a read applies. Absent members take the
 * constructor's defaults.
 */
export interface HostnameFacets {
  /** Whether an internationalized name is admitted. Default `true`. */
  readonly allowIdn?: boolean;
}

/** The atom's value for a name the library read. */
export function hostnameValue(name: HostName): HostnameValue {
  return {
    kind: 'hostname',
    text: name,
    unicode: name,
    ascii: hostNameAscii(name),
    isIdn: isIdnHostName(name),
  };
}

/**
 * The host name `text` spells, in any spelling of it. Failing, the reason is worded to follow
 * `it `: `is empty, ...`, `has the label ...`.
 */
export function parseHostName(text: string): Syntax<HostnameValue> {
  const name = tryParseName(text);
  if (name !== undefined) return syntaxSuccess(hostnameValue(name));
  // The library is asked why only once it has refused, and makes no error of its own.
  const refused = hostNameRefusal(text);
  if (refused === undefined) {
    throw new TsonInternalError('a text refused as a host name has no refusal');
  }
  return syntaxFailure(hostDetail(text, refused));
}

/**
 * Reads a `!hostname` token against `hostname_type` ([TSON-SCHEMA] §5.5) and returns the name with
 * its canonical text.
 *
 * @param text the token's decoded text, in any spelling of the name
 * @param facets the constructor's facets; absent members take its defaults
 * @param typeRef the type's name, for error reporting
 * @throws {@link TsonAtomParseError} when `text` is not a host name -- outside the family's
 *   grammar (§5.2); `expected` is `a host name`
 * @throws {@link TsonAtomValidationError} when `text` is a host name outside a facet:
 *   `allowIdn: false` and the name internationalized; `expected` is
 *   `a host name with no internationalized label`
 */
export function parseHostname(
  text: string,
  facets: HostnameFacets = {},
  typeRef = 'hostname',
): HostnameValue {
  const parsed = parseHostName(text);
  if (!parsed.ok) {
    throw new TsonAtomParseError(
      typeRef,
      `${quote(text)} is not a host name: it ${parsed.reason}`,
      'a host name',
    );
  }
  if (facets.allowIdn === false && parsed.value.isIdn) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} is an internationalized host name, and this type admits only names of ASCII ` +
        'labels (allow_idn: false)',
      'a host name with no internationalized label',
    );
  }
  return parsed.value;
}

/**
 * The `AtomType` for one `hostname_type` instance, whose host value is the name's canonical text:
 * two names are one value exactly when their canonical texts are equal, so the string carries the
 * equality §5.5 gives the type and a list of names compares by name in either spelling.
 */
export function createHostnameParser(
  typeRef: string,
  facets: HostnameFacets = {},
): AtomType<string> {
  return {
    read: (token: AtomToken): string => parseHostname(token.text, facets, typeRef).text,
    write: (value: string): string => value,
  };
}
