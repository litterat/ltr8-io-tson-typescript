/**
 * A reference the internet library refuses as a URI or an IRI, in TSON's words: the character
 * quoted or named by its code point, with its index, and the component it stands in -- the
 * reference's `IriDiagnostics`. The library's refusal holds a reason and an index and nothing of
 * the text, so the component and an IP literal's text are read back from the text, split as
 * RFC 3986 §3 splits a reference. The library's index is a string index; a diagnostic states it
 * in code points, as every position this processor reports is a code point's.
 */

import type { IriSyntaxReason } from '@ltr8/internet';
import { codePointIndex, quote } from '@ltr8/unicode-units';

/** A code point as `U+` and at least four hex digits. */
function hex(text: string, index: number): string {
  return (text.codePointAt(index) ?? 0).toString(16).toUpperCase().padStart(4, '0');
}

/** The character at `index`, quoted, and its index in code points. */
function at(text: string, index: number): string {
  const code = text.codePointAt(index) ?? 0;
  return `has ${quote(String.fromCodePoint(code))} at index ${String(codePointIndex(text, index))}`;
}

/** The IP literal an index inside its brackets falls in, brackets and all. */
function literal(text: string, index: number): string {
  const close = text.indexOf(']', index);
  return quote(`[${text.slice(index, close < 0 ? text.length : close)}]`);
}

function isAlpha(c: string): boolean {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

function isSchemeChar(c: string): boolean {
  return isAlpha(c) || (c >= '0' && c <= '9') || c === '+' || c === '-' || c === '.';
}

/** Where a scheme's `:` is, before `limit`, or -1 where the reference writes no scheme. */
function schemeEnd(text: string, limit: number): number {
  if (limit === 0 || !isAlpha(text.charAt(0))) return -1;
  let i = 1;
  while (i < limit && isSchemeChar(text.charAt(i))) i += 1;
  return i < limit && text.charAt(i) === ':' ? i : -1;
}

/** The component `index` stands in: the fragment, the query, or within the hierarchical part. */
function component(text: string, index: number): string {
  const fragmentAt = text.indexOf('#');
  if (fragmentAt >= 0 && index > fragmentAt) return 'the fragment';
  const afterQuery = fragmentAt < 0 ? text.length : fragmentAt;
  const question = text.indexOf('?');
  const queryAt = question >= 0 && question < afterQuery ? question : -1;
  if (queryAt >= 0 && index > queryAt) return 'the query';
  const hierEnd = queryAt >= 0 ? queryAt : afterQuery;
  const scheme = schemeEnd(text, hierEnd);
  const start = scheme < 0 ? 0 : scheme + 1;
  if (text.startsWith('//', start)) {
    let authorityEnd = text.indexOf('/', start + 2);
    if (authorityEnd < 0 || authorityEnd > hierEnd) authorityEnd = hierEnd;
    if (index < authorityEnd) {
      const atSign = text.indexOf('@', start + 2);
      return atSign >= 0 && atSign < authorityEnd && index < atSign ? 'the userinfo' : 'the host';
    }
  }
  return 'the path';
}

/**
 * What is wrong with `text`, which the grammar refuses for `reason` at `index`, a string index
 * into it, worded to follow `it `: `has "<" at index 4, which a URI may not hold in the path`.
 */
export function iriDetail(
  text: string,
  iri: boolean,
  reason: IriSyntaxReason,
  index: number,
): string {
  const ordinal = String(codePointIndex(text, index));
  switch (reason) {
    case 'NON_ASCII':
      return `has U+${hex(text, index)} at index ${ordinal}, beyond the US-ASCII of a URI (RFC 3986 §2)`;
    case 'CHARACTER':
      return `${at(text, index)}, which ${iri ? 'an IRI' : 'a URI'} may not hold in ${component(text, index)}`;
    case 'PERCENT_ENCODING':
      return `has a '%' at index ${ordinal} not followed by two hex digits`;
    case 'PRIVATE_USE':
      return `has U+${hex(text, index)} at index ${ordinal}, a private-use character RFC 3987 admits only in the query`;
    case 'NOT_UCSCHAR':
      return `has U+${hex(text, index)} at index ${ordinal}, which RFC 3987 admits nowhere in an IRI`;
    case 'UNCLOSED_IP_LITERAL':
      return `has an IP literal opened at index ${ordinal} and never closed`;
    case 'AFTER_IP_LITERAL':
      return `${at(text, index)}, where only a port may follow an IP literal`;
    case 'IPV6_ADDRESS':
      return `has ${literal(text, index)}, which is not an IPv6 address (RFC 3986 §3.2.2)`;
    case 'IP_FUTURE':
      return `has ${literal(text, index)}, which is not an IPvFuture literal (RFC 3986 §3.2.2)`;
    case 'PORT':
      return `${at(text, index)} in the port, which is digits only`;
    case 'COLON_IN_FIRST_SEGMENT':
      return `has ':' at index ${ordinal} in its first segment, which a relative reference may not hold (RFC 3986 §4.2) and a scheme may not precede`;
  }
}
