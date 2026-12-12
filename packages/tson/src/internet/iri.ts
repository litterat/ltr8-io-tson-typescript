/**
 * URI references (RFC 3986 section 4.1) and IRI references (RFC 3987 section 2.2), recognised in
 * one left-to-right pass and split into their components.
 *
 * **What is recognised is exactly RFC 3986 Appendix A's `URI-reference`**, and under the IRI
 * grammar RFC 3987 section 2.2's `IRI-reference`: the same productions with `ucschar` admitted
 * wherever `unreserved` is, and `iprivate` in the query. An IP literal stays US-ASCII in both, as
 * RFC 3987 leaves it. ABNF literals are case-insensitive, so the `v` of an IPvFuture literal may
 * be written `V`.
 *
 * **Nothing is rewritten.** No component is resolved against a base, normalised, case-folded or
 * percent-decoded; a component is the substring the text holds, and two references are the same
 * exactly when their texts are -- RFC 3986 section 6.2.1's simple string comparison. A caller
 * that wants a higher rung of the comparison ladder builds it on the components. RFC 3987 section
 * 4's bidirectional-text rules are a SHOULD and are not checked.
 *
 * The grammar needs no backtracking once the delimiters are found, because RFC 3986 chose them
 * so: a scheme is the leading run of scheme characters exactly when a `:` ends it, an authority
 * is what follows a leading `//` up to the first `/`, `?` or `#`, userinfo is what precedes its
 * first `@`, a registered name's port follows its first `:`, and the query and fragment begin at
 * the first `?` and `#`. What is left is each component's own character set, checked over its
 * span, and the two host forms with structure, IPv6 and IPv4, which are the address grammars.
 */

import { scanIpv4, scanIpv6 } from './addressGrammar.js';
import {
  IriConstraintError,
  IriSyntaxError,
  type IriConstraint,
  type IriGrammar,
  type IriRefusal,
  type IriSyntaxReason,
  type IriSyntaxRefusal,
} from './errors.js';
import type { OptionViolation } from './addressParser.js';
import { charCount } from './idna.js';
import { codePointName, requireString } from './text.js';
import { quote } from './quoting.js';

declare const iriBrand: unique symbol;
declare const uriBrand: unique symbol;

/**
 * An IRI reference (RFC 3987 section 2.2), held as the text it was written as. It may be
 * relative: {@link isRelativeIri}.
 *
 * It is a string, so it is immutable, two are the same reference exactly when they are `===`,
 * which is RFC 3986 section 6.2.1's simple string comparison, and it is written wherever text
 * is. {@link iriComponents} splits it. Only {@link parseIri}, {@link tryParseIri}, the forms that
 * make a {@link Uri} and a configured parser make one.
 */
export type Iri = string & { readonly [iriBrand]: true };

/**
 * A URI reference (RFC 3986 section 4.1), held as the text it was written as: US-ASCII
 * throughout. Every URI reference is an IRI reference, so a `Uri` is an {@link Iri} wherever one
 * is asked for. Only {@link parseUri}, {@link tryParseUri} and a configured parser make one.
 */
export type Uri = Iri & { readonly [uriBrand]: true };

/**
 * The forms of RFC 3986 section 3.2.2's host, tried in its order: an IP literal, then IPv4, then
 * a registered name.
 *
 * - `REG_NAME`: a registered name -- RFC 3987's `ireg-name` under the IRI grammar.
 * - `IPV4`: a dotted-decimal IPv4 address.
 * - `IPV6`: an IPv6 address in brackets.
 * - `IP_FUTURE`: an IPvFuture literal in brackets.
 */
export type IriHostKind = 'REG_NAME' | 'IPV4' | 'IPV6' | 'IP_FUTURE';

/** RFC 3986 section 3.2.2's host. */
export interface IriHost {
  /** Which of the four forms it is. */
  readonly kind: IriHostKind;
  /** The host as written, an IP literal without its brackets. */
  readonly text: string;
}

/** RFC 3986 section 3.2's authority, each part as written. */
export interface IriAuthority {
  /** The userinfo, without its `@`; absent where the authority has no `@`. */
  readonly userinfo?: string;
  /** The host, which may be an empty registered name. */
  readonly host: IriHost;
  /** The port, without its `:`; present and empty for `http://a:/`, which RFC 3986 admits. */
  readonly port?: string;
}

/**
 * A reference split into its components, each the substring the text holds. A component is
 * absent when the text has no delimiter for it, and present but empty when it has the delimiter
 * and nothing after it: `a:?` has an empty query and `a:` none, which RFC 3986 section 5.3 says
 * are different.
 */
export interface IriComponents {
  /** The scheme, without its `:`. */
  readonly scheme?: string;
  /** The authority, present exactly when the text has `//` where the hierarchical part begins. */
  readonly authority?: IriAuthority;
  /** The path, which every reference has and which may be empty. */
  readonly path: string;
  /** The query, without its `?`. */
  readonly query?: string;
  /** The fragment, without its `#`. */
  readonly fragment?: string;
}

const SUB_DELIMS = "!$&'()*+,;=";
const COLON = 0x3a;

function isAlpha(unit: number): boolean {
  return (unit >= 0x61 && unit <= 0x7a) || (unit >= 0x41 && unit <= 0x5a);
}

function isDigit(unit: number): boolean {
  return unit >= 0x30 && unit <= 0x39;
}

function isHex(unit: number): boolean {
  return isDigit(unit) || (unit >= 0x61 && unit <= 0x66) || (unit >= 0x41 && unit <= 0x46);
}

function isUnreserved(unit: number): boolean {
  return (
    isAlpha(unit) ||
    isDigit(unit) ||
    unit === 0x2d ||
    unit === 0x2e ||
    unit === 0x5f ||
    unit === 0x7e
  );
}

function isSchemeChar(unit: number): boolean {
  return isAlpha(unit) || isDigit(unit) || unit === 0x2b || unit === 0x2d || unit === 0x2e;
}

/**
 * Whether `codePoint` is RFC 3987 section 2.2's `ucschar`: a character beyond US-ASCII an IRI may
 * hold as itself outside its query. It is the Basic Multilingual Plane's letters and marks from
 * U+00A0, then each plane from 1 to 14 but for its last two code points and plane 14's first
 * 0x1000.
 */
export function isUcschar(codePoint: number): boolean {
  if (
    (codePoint >= 0xa0 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xf900 && codePoint <= 0xfdcf) ||
    (codePoint >= 0xfdf0 && codePoint <= 0xffef)
  ) {
    return true;
  }
  const plane = codePoint >>> 16;
  return (
    plane >= 1 &&
    plane <= 14 &&
    (codePoint & 0xffff) <= 0xfffd &&
    (plane !== 14 || codePoint >= 0xe1000)
  );
}

/** RFC 3987 section 2.2's `iprivate`: the private-use area and planes 15 and 16. */
export function isIprivate(codePoint: number): boolean {
  return (
    (codePoint >= 0xe000 && codePoint <= 0xf8ff) ||
    (codePoint >= 0xf0000 && codePoint <= 0x10ffff && (codePoint & 0xffff) <= 0xfffd)
  );
}

/**
 * A reference refused, as the grammar answers it: plain data, so that a read that only asks
 * whether a text is a reference builds no sentence. {@link syntaxRefusal} makes of it what a
 * caller is answered and an error states.
 */
interface IriFault {
  readonly reason: IriSyntaxReason;
  readonly index: number;
  /** The component a `CHARACTER` refusal stands in. */
  readonly component?: string;
}

function isIriFault(read: unknown): read is IriFault {
  return typeof read === 'object' && read !== null && 'reason' in read;
}

/**
 * Every character of `[from, to)` is unreserved, a sub-delimiter, one of `extra`, or a whole
 * `pct-encoded` triplet -- with `ucschar` beside unreserved under the IRI grammar, and `iprivate`
 * where `privateUse` says the component is the query. The refusal where one is not.
 */
function characters(
  text: string,
  from: number,
  to: number,
  extra: string,
  privateUse: boolean,
  component: string,
): IriFault | undefined {
  for (let i = from; i < to;) {
    const c = text.codePointAt(i) ?? 0;
    if (c === 0x25) {
      if (i + 2 >= to || !isHex(text.charCodeAt(i + 1)) || !isHex(text.charCodeAt(i + 2))) {
        return { reason: 'PERCENT_ENCODING', index: i };
      }
      i += 3;
      continue;
    }
    if (c < 0x80) {
      const character = text.charAt(i);
      if (!isUnreserved(c) && !SUB_DELIMS.includes(character) && !extra.includes(character)) {
        return { reason: 'CHARACTER', index: i, component };
      }
    } else if (!isUcschar(c) && !(privateUse && isIprivate(c))) {
      return { reason: isIprivate(c) ? 'PRIVATE_USE' : 'NOT_UCSCHAR', index: i };
    }
    i += charCount(c);
  }
  return undefined;
}

/**
 * The index of the `:` ending a scheme, or -1 where the text has none: `ALPHA *( ALPHA / DIGIT /
 * "+" / "-" / "." )` and then `:`, before anything that ends the hierarchical part.
 */
function schemeEnd(text: string, limit: number): number {
  if (limit === 0 || !isAlpha(text.charCodeAt(0))) return -1;
  let i = 1;
  while (i < limit && isSchemeChar(text.charCodeAt(i))) i++;
  return i < limit && text.charCodeAt(i) === COLON ? i : -1;
}

/** `IPv6address / IPvFuture` between the brackets, which stay US-ASCII under either grammar. */
function ipLiteral(text: string, from: number, to: number): IriHost | IriFault {
  const literal = text.slice(from, to);
  const first = literal.charCodeAt(0);
  if (first === 0x76 || first === 0x56) {
    const dot = literal.indexOf('.');
    let version = dot > 1;
    for (let i = 1; version && i < dot; i++) {
      version = isHex(literal.charCodeAt(i));
    }
    let tail = version && dot + 1 < literal.length;
    for (let i = dot + 1; tail && i < literal.length; i++) {
      const unit = literal.charCodeAt(i);
      tail = isUnreserved(unit) || SUB_DELIMS.includes(literal.charAt(i)) || unit === COLON;
    }
    return tail ? { kind: 'IP_FUTURE', text: literal } : { reason: 'IP_FUTURE', index: from };
  }
  if (scanIpv6(text, from, to, undefined) !== undefined) {
    return { reason: 'IPV6_ADDRESS', index: from };
  }
  return { kind: 'IPV6', text: literal };
}

/** `[ userinfo "@" ] host [ ":" port ]` over `[from, to)`. */
function authority(text: string, from: number, to: number): IriAuthority | IriFault {
  let userinfo: string | undefined;
  let hostFrom = from;
  const at = text.indexOf('@', from);
  if (at >= 0 && at < to) {
    const refused = characters(text, from, at, ':', false, 'the userinfo');
    if (refused !== undefined) return refused;
    userinfo = text.slice(from, at);
    hostFrom = at + 1;
  }
  let host: IriHost;
  let hostTo: number;
  if (hostFrom < to && text.charCodeAt(hostFrom) === 0x5b) {
    const close = text.indexOf(']', hostFrom);
    if (close < 0 || close >= to) {
      return { reason: 'UNCLOSED_IP_LITERAL', index: hostFrom };
    }
    const literal = ipLiteral(text, hostFrom + 1, close);
    if (isIriFault(literal)) return literal;
    host = literal;
    hostTo = close + 1;
    if (hostTo < to && text.charCodeAt(hostTo) !== COLON) {
      return { reason: 'AFTER_IP_LITERAL', index: hostTo };
    }
  } else {
    const colon = text.indexOf(':', hostFrom);
    hostTo = colon >= 0 && colon < to ? colon : to;
    if (scanIpv4(text, hostFrom, hostTo, undefined, 0) === undefined) {
      host = { kind: 'IPV4', text: text.slice(hostFrom, hostTo) };
    } else {
      const refused = characters(text, hostFrom, hostTo, '', false, 'the host');
      if (refused !== undefined) return refused;
      host = { kind: 'REG_NAME', text: text.slice(hostFrom, hostTo) };
    }
  }
  let port: string | undefined;
  if (hostTo < to) {
    for (let i = hostTo + 1; i < to; i++) {
      if (!isDigit(text.charCodeAt(i))) return { reason: 'PORT', index: i };
    }
    port = text.slice(hostTo + 1, to);
  }
  return Object.freeze({
    ...(userinfo === undefined ? {} : { userinfo }),
    host: Object.freeze(host),
    ...(port === undefined ? {} : { port }),
  });
}

/** The components the text holds under a grammar, or the refusal. */
function read(text: string, iri: boolean): IriComponents | IriFault {
  if (!iri) {
    // RFC 3986 section 2: a URI is US-ASCII throughout, so one character beyond it is said
    // first, wherever it is.
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) > 0x7f) return { reason: 'NON_ASCII', index: i };
    }
  }
  const end = text.length;
  const fragmentAt = text.indexOf('#');
  const afterQuery = fragmentAt < 0 ? end : fragmentAt;
  let queryAt = text.indexOf('?');
  if (queryAt > afterQuery) queryAt = -1;
  const hierEnd = queryAt >= 0 ? queryAt : afterQuery;
  const schemeAt = schemeEnd(text, hierEnd);
  const scheme = schemeAt < 0 ? undefined : text.slice(0, schemeAt);
  let at = schemeAt < 0 ? 0 : schemeAt + 1;
  let auth: IriAuthority | undefined;
  if (text.startsWith('//', at)) {
    let authorityEnd = text.indexOf('/', at + 2);
    authorityEnd = authorityEnd < 0 || authorityEnd > hierEnd ? hierEnd : authorityEnd;
    const readAuthority = authority(text, at + 2, authorityEnd);
    if (isIriFault(readAuthority)) return readAuthority;
    auth = readAuthority;
    at = authorityEnd;
  }
  if (scheme === undefined && auth === undefined) {
    // `path-noscheme`: a relative reference's first segment holds no `:`, which is what keeps it
    // from reading as a scheme.
    let firstSegmentEnd = text.indexOf('/', at);
    firstSegmentEnd = firstSegmentEnd < 0 || firstSegmentEnd > hierEnd ? hierEnd : firstSegmentEnd;
    const colon = text.indexOf(':', at);
    if (colon >= 0 && colon < firstSegmentEnd) {
      return { reason: 'COLON_IN_FIRST_SEGMENT', index: colon };
    }
  }
  const pathRefused = characters(text, at, hierEnd, ':@/', false, 'the path');
  if (pathRefused !== undefined) return pathRefused;
  const path = text.slice(at, hierEnd);
  let query: string | undefined;
  if (queryAt >= 0) {
    const refused = characters(text, queryAt + 1, afterQuery, ':@/?', true, 'the query');
    if (refused !== undefined) return refused;
    query = text.slice(queryAt + 1, afterQuery);
  }
  let fragment: string | undefined;
  if (fragmentAt >= 0) {
    const refused = characters(text, fragmentAt + 1, end, ':@/?', false, 'the fragment');
    if (refused !== undefined) return refused;
    fragment = text.slice(fragmentAt + 1);
  }
  return Object.freeze({
    ...(scheme === undefined ? {} : { scheme }),
    ...(auth === undefined ? {} : { authority: auth }),
    path,
    ...(query === undefined ? {} : { query }),
    ...(fragment === undefined ? {} : { fragment }),
  });
}

/** The refusal's sentence, every part of which the text and the index recover. */
function detail(text: string, iri: boolean, refused: IriFault): string {
  const i = refused.index;
  const codePoint = text.codePointAt(i) ?? 0;
  const has = `has ${quote(String.fromCodePoint(codePoint))} at index ${String(i)}`;
  const named = `has ${codePointName(codePoint)} at index ${String(i)}`;
  switch (refused.reason) {
    case 'NON_ASCII':
      return `${named}, beyond the US-ASCII of a URI (RFC 3986 §2)`;
    case 'CHARACTER':
      return `${has}, which ${iri ? 'an IRI' : 'a URI'} may not hold in ${refused.component ?? 'it'}`;
    case 'PERCENT_ENCODING':
      return `has a '%' at index ${String(i)} not followed by two hex digits`;
    case 'PRIVATE_USE':
      return `${named}, a private-use character RFC 3987 admits only in the query`;
    case 'NOT_UCSCHAR':
      return `${named}, which RFC 3987 admits nowhere in an IRI`;
    case 'UNCLOSED_IP_LITERAL':
      return `has an IP literal opened at index ${String(i)} and never closed`;
    case 'AFTER_IP_LITERAL':
      return `${has}, where only a port may follow an IP literal`;
    // An IP literal is refused at its first character, and runs to the first `]` after its `[`.
    case 'IPV6_ADDRESS':
      return `has '[${text.slice(i, text.indexOf(']', i))}]', which is not an IPv6 address (RFC 3986 §3.2.2)`;
    case 'IP_FUTURE':
      return `has '[${text.slice(i, text.indexOf(']', i))}]', which is not an IPvFuture literal (RFC 3986 §3.2.2)`;
    case 'PORT':
      return `${has} in the port, which is digits only`;
    case 'COLON_IN_FIRST_SEGMENT':
      return (
        `has ':' at index ${String(i)} in its first segment, which a relative reference may not ` +
        'hold (RFC 3986 §4.2) and a scheme may not precede'
      );
  }
}

/**
 * The grammar's refusal of `text` as it is answered to a caller and as the error states it:
 * frozen, with its sentence, or `undefined` where the text is a reference.
 */
function syntaxRefusal(text: string, grammar: IriGrammar): IriSyntaxRefusal | undefined {
  requireString(text);
  const iri = grammar === 'IRI';
  const components = read(text, iri);
  return isIriFault(components)
    ? Object.freeze({
        reason: components.reason,
        index: components.index,
        text,
        detail: detail(text, iri, components),
      })
    : undefined;
}

function parse(text: string, grammar: IriGrammar): Iri {
  const refused = syntaxRefusal(text, grammar);
  if (refused !== undefined) {
    throw new IriSyntaxError(grammar, refused.reason, refused.index, refused.detail, refused.text);
  }
  return text as Iri;
}

function isValid(text: string, grammar: IriGrammar): boolean {
  return typeof text === 'string' && !isIriFault(read(text, grammar === 'IRI'));
}

/**
 * Reads an IRI reference: text that RFC 3987 section 2.2's `IRI-reference` admits, absolute or
 * relative. Nothing is rewritten.
 *
 * @returns the reference, which is the text as given
 * @throws IriSyntaxError if the grammar does not admit the text
 * @throws TypeError if `text` is not a string
 */
export function parseIri(text: string): Iri {
  return parse(text, 'IRI');
}

/** The reference as {@link parseIri} reads it, or `undefined`; throws nothing. */
export function tryParseIri(text: string): Iri | undefined {
  return isValid(text, 'IRI') ? (text as Iri) : undefined;
}

/** Whether {@link parseIri} would return a reference; throws nothing. */
export function isValidIri(text: string): boolean {
  return isValid(text, 'IRI');
}

/**
 * Why and where {@link parseIri} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a reference. The answer is frozen, and is what the
 * `IriSyntaxError` of {@link parseIri} states: the same reason, index, text and detail.
 *
 * @throws TypeError if `text` is not a string
 */
export function iriRefusal(text: string): IriSyntaxRefusal | undefined {
  return syntaxRefusal(text, 'IRI');
}

/**
 * Reads a URI reference: text that RFC 3986 Appendix A's `URI-reference` admits, absolute or
 * relative, which is US-ASCII throughout. Nothing is rewritten.
 *
 * @returns the reference, which is the text as given
 * @throws IriSyntaxError if the grammar does not admit the text, `NON_ASCII` said first where it
 *   holds a character beyond US-ASCII
 * @throws TypeError if `text` is not a string
 */
export function parseUri(text: string): Uri {
  return parse(text, 'URI') as Uri;
}

/** The reference as {@link parseUri} reads it, or `undefined`; throws nothing. */
export function tryParseUri(text: string): Uri | undefined {
  return isValid(text, 'URI') ? (text as Uri) : undefined;
}

/** Whether {@link parseUri} would return a reference; throws nothing. */
export function isValidUri(text: string): boolean {
  return isValid(text, 'URI');
}

/**
 * Why and where {@link parseUri} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a reference. The answer is frozen, and is what the
 * `IriSyntaxError` of {@link parseUri} states: the same reason, index, text and detail.
 *
 * @throws TypeError if `text` is not a string
 */
export function uriRefusal(text: string): IriSyntaxRefusal | undefined {
  return syntaxRefusal(text, 'URI');
}

/**
 * The components of a reference, each as written, in a frozen object. They are a function of the
 * text, found again on each call.
 */
export function iriComponents(iri: Iri): IriComponents {
  requireString(iri, 'iri');
  const components = read(iri, true);
  if (isIriFault(components)) {
    throw new TypeError('not an Iri');
  }
  return components;
}

/** Whether the reference is relative (RFC 3986 section 4.2): one with no scheme. */
export function isRelativeIri(iri: Iri): boolean {
  requireString(iri, 'iri');
  return schemeEnd(iri, hierarchicalEnd(iri)) < 0;
}

/** Where the hierarchical part ends: the first `?` or `#`, or the text's length. */
function hierarchicalEnd(text: string): number {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit === 0x3f || unit === 0x23) return i;
  }
  return text.length;
}

/** The scheme of a reference without its `:`, or `undefined` where it is relative. */
function schemeOf(iri: string): string | undefined {
  const end = schemeEnd(iri, hierarchicalEnd(iri));
  return end < 0 ? undefined : iri.slice(0, end);
}

/**
 * The options of a reference parser, each at its default until given. A list is the set it
 * holds: an empty `schemes` admits no reference, so no parser is made with it.
 */
export interface IriParserOptions {
  /** The schemes a reference must have one of; unset, every reference is admitted. */
  readonly schemes?: readonly string[];
  /** Whether a relative reference, one with no scheme, is admitted; true by default. */
  readonly allowRelative?: boolean;
  /** Whether a reference with a fragment is admitted; true by default. */
  readonly allowFragment?: boolean;
}

/**
 * A reference parser's options as resolved: every one stated, the schemes as given and frozen,
 * empty where they are unset, no parser holding an empty list.
 */
export interface ResolvedIriParserOptions {
  readonly schemes: readonly string[];
  readonly allowRelative: boolean;
  readonly allowFragment: boolean;
}

/**
 * Reads a reference under one grammar and judges it against the options, in this order: it must
 * have a scheme where `allowRelative` is false; its scheme must be one of `schemes` where that
 * list is given, so a reference with no scheme is outside every list; and it must have no
 * fragment where `allowFragment` is false, an empty one included. A scheme is compared without
 * ASCII case, as RFC 3986 section 3.1 compares one. Frozen, and safe to share.
 */
export interface IriParser<R extends Iri> {
  /**
   * The reference `text` is, if the options admit it.
   *
   * @throws IriSyntaxError if the text is not a reference under the grammar
   * @throws IriConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => R;
  /** The reference `text` is, or `undefined` where it is not one or an option refuses it. */
  readonly tryParse: (text: string) => R | undefined;
  /** Whether {@link parse} would return a reference. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return a reference: where the text is not a reference under the grammar, what
   * an `IriSyntaxError` states, and where it is and an option refuses it, the constraint and the
   * reference an `IriConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => IriRefusal | undefined;
  /** The first option `iri` breaks, or `undefined`; the grammar is not judged. */
  readonly violation: (iri: Iri) => IriConstraint | undefined;
  /** The grammar a text is read under. */
  readonly grammar: IriGrammar;
  /** The options as resolved. */
  readonly options: ResolvedIriParserOptions;
}

/** ASCII letters alone: a fold beyond ASCII would admit the scheme `s` where U+017F is given. */
function asciiLowercase(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out += unit >= 0x41 && unit <= 0x5a ? String.fromCharCode(unit + 0x20) : text.charAt(i);
  }
  return out;
}

function flag(value: unknown, option: string): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'boolean') {
    throw new TypeError(`${option} must be a boolean`);
  }
  return value;
}

/** The schemes given, `undefined` where they are unset, each a string. */
function givenSchemes(options: IriParserOptions): readonly string[] | undefined {
  const given: unknown = options.schemes;
  if (given === undefined) return undefined;
  if (!Array.isArray(given)) {
    throw new TypeError('schemes must be an array of strings');
  }
  for (const scheme of given as readonly unknown[]) {
    requireString(scheme, 'a scheme');
  }
  return given as readonly string[];
}

function optionViolations(options: IriParserOptions): OptionViolation<'schemes'>[] {
  const schemes = givenSchemes(options);
  flag(options.allowRelative, 'allowRelative');
  flag(options.allowFragment, 'allowFragment');
  return schemes?.length === 0
    ? [
        Object.freeze({
          rule: 'EMPTY',
          option: 'schemes',
          message: 'schemes is empty, so the parser would admit nothing',
        }),
      ]
    : [];
}

function referenceParser(grammar: IriGrammar, options: IriParserOptions): IriParser<Iri> {
  const first = optionViolations(options)[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const given = givenSchemes(options);
  const schemes = Object.freeze([...(given ?? [])]);
  const folded = given === undefined ? undefined : schemes.map(asciiLowercase);
  const allowRelative = flag(options.allowRelative, 'allowRelative');
  const allowFragment = flag(options.allowFragment, 'allowFragment');

  function judge(iri: string): IriConstraint | undefined {
    const scheme = schemeOf(iri);
    if (!allowRelative && scheme === undefined) return 'ALLOW_RELATIVE';
    if (
      folded !== undefined &&
      (scheme === undefined || !folded.includes(asciiLowercase(scheme)))
    ) {
      return 'SCHEMES';
    }
    return !allowFragment && iri.includes('#') ? 'ALLOW_FRAGMENT' : undefined;
  }

  return Object.freeze({
    parse(text: string): Iri {
      const iri = parse(text, grammar);
      const broken = judge(iri);
      if (broken !== undefined) {
        throw new IriConstraintError(broken, iri, schemeOf(iri) === undefined);
      }
      return iri;
    },
    tryParse(text: string): Iri | undefined {
      return isValid(text, grammar) && judge(text) === undefined ? (text as Iri) : undefined;
    },
    isValid(text: string): boolean {
      return isValid(text, grammar) && judge(text) === undefined;
    },
    refusal(text: string): IriRefusal | undefined {
      const syntax = syntaxRefusal(text, grammar);
      if (syntax !== undefined) {
        return syntax;
      }
      const broken = judge(text);
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, iri: text as Iri });
    },
    violation(iri: Iri): IriConstraint | undefined {
      requireString(iri, 'iri');
      return judge(iri);
    },
    grammar,
    options: Object.freeze({ schemes, allowRelative, allowFragment }),
  });
}

/**
 * Every reason `options` makes no reference parser: an empty `schemes`. Empty where a parser can
 * be made. The options are the same under either grammar.
 *
 * @throws TypeError if an option is of the wrong type
 */
export function iriOptionViolations(
  options: IriParserOptions = {},
): readonly OptionViolation<'schemes'>[] {
  return Object.freeze(optionViolations(options));
}

/**
 * Every reason `options` makes no URI reference parser, as {@link iriOptionViolations} answers
 * for an IRI reference parser.
 *
 * @throws TypeError if an option is of the wrong type
 */
export function uriOptionViolations(
  options: IriParserOptions = {},
): readonly OptionViolation<'schemes'>[] {
  return Object.freeze(optionViolations(options));
}

/**
 * A parser of IRI references (RFC 3987) that may refuse a relative one, a scheme or a fragment.
 * With no option set it reads every IRI reference, as {@link parseIri} does.
 *
 * @throws RangeError at the first of {@link iriOptionViolations}
 * @throws TypeError if an option is of the wrong type
 */
export function iriParser(options: IriParserOptions = {}): IriParser<Iri> {
  return referenceParser('IRI', options);
}

/**
 * A parser of URI references (RFC 3986) that may refuse a relative one, a scheme or a fragment.
 * With no option set it reads every URI reference, as {@link parseUri} does.
 *
 * @throws RangeError at the first of {@link uriOptionViolations}
 * @throws TypeError if an option is of the wrong type
 */
export function uriParser(options: IriParserOptions = {}): IriParser<Uri> {
  return referenceParser('URI', options) as IriParser<Uri>;
}
