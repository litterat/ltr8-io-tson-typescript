/**
 * A media type (RFC 6838) with its parameters (RFC 9110 §8.3.1) -- `text/html;charset=utf-8`
 * ([TSON-DATA] §5.5's `!media_type`). The value is the type, the subtype and a map of parameters,
 * so every spelling of one is one value.
 *
 * **The text and the facets are the HTTP library's to judge** (`http/index.ts`): the grammar, the
 * equality and the canonical text are its media type's, and the facets of `media_type_type`
 * ([TSON-SCHEMA] §5.5), {@link MediaTypeFacets}, are the options of its parser. A token that is
 * not a media type is a parse failure; one outside a facet is a constraint violation, the value
 * being a media type. The library says which, and the errors here say it in this vocabulary's
 * words, quoting a facet's list as the schema wrote it.
 *
 * **Equality is the RFCs'.** The type, subtype and parameter names compare without ASCII case;
 * parameters are a map, so their order carries no meaning and a repeated name is refused; a quoted
 * value equals its token form. A parameter value keeps its case, except `charset`'s, which folds
 * (RFC 9110 §8.3.2).
 *
 * {@link MediaTypeValue.text} is the canonical text: lowercase names, the `charset` value folded,
 * parameters sorted by name with each value a token where it is one and a quoted-string
 * otherwise, joined by `;` with no whitespace. Two media types are one value exactly when their
 * canonical texts are equal.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import {
  mediaTypeParser,
  mediaTypeSuffix,
  mediaTypeText,
  type MediaType,
  type MediaTypeConstraint,
  type MediaTypeParser,
  type MediaTypeSyntaxReason,
} from '@ltr8/http';
import { libraryLimitRefusal } from '../../core/limits.js';

/**
 * TRIAL: the longest text the HTTP library reads as a media type, its ceiling for `maxLength`; it
 * reads 1,024 code points where it is given none, and exports neither figure.
 */
const MEDIA_TYPE_MAX_LENGTH = 8192;

/** What reads a media type's form, of any length the library reads, every option else open. */
const FORM = mediaTypeParser({ maxLength: MEDIA_TYPE_MAX_LENGTH, allowParameters: true });
import type { AtomToken, AtomType } from '../contract.js';
import { syntaxFailure, syntaxSuccess, type Syntax } from './hostName.js';
import { codePointLength, quote } from '@ltr8/unicode-units';

/** A media type, read: the value of a `!media_type` atom. */
export interface MediaTypeValue {
  readonly kind: 'media_type';
  /** The canonical text. */
  readonly text: string;
  /** The top-level type, lowercase: `text` in `text/html`. */
  readonly type: string;
  /** The subtype, lowercase: `ld+json` in `application/ld+json`. */
  readonly subtype: string;
  /** RFC 6839's structured suffix, the subtype's text after its last `+`: `json` in `ld+json`. */
  readonly suffix?: string;
  /** The parameters, names lowercase and in name order, values as read, `charset`'s folded. */
  readonly parameters: ReadonlyMap<string, string>;
}

/**
 * The facets of `media_type_type` ([TSON-SCHEMA] §5.5) a read applies. Absent members take the
 * constructor's defaults.
 */
export interface MediaTypeFacets {
  /** Whether parameters are admitted. Default `false`: a media type proper, not a `Content-Type` value. */
  readonly allowParameters?: boolean;
  /**
   * When present, the types a value's type is one of, compared without ASCII case: at least one
   * RFC 6838 name, as the coherence check holds it.
   */
  readonly types?: readonly string[];
  /**
   * When present, the structured suffixes a value's subtype is, or ends with after a `+`,
   * compared without ASCII case: at least one RFC 6838 name holding no `+`, as the coherence
   * check holds it.
   */
  readonly suffixes?: readonly string[];
}

/** The library's media type as this vocabulary's value of it. */
function valueOf(mediaType: MediaType): MediaTypeValue {
  const { type, subtype } = mediaType;
  const text = mediaTypeText(mediaType);
  const suffix = mediaTypeSuffix(mediaType);
  const parameters = new Map(mediaType.parameters.map(({ name, value }) => [name, value]));
  return suffix === undefined
    ? { kind: 'media_type', text, type, subtype, parameters }
    : { kind: 'media_type', text, type, subtype, suffix, parameters };
}

/** The violation of the facet `constraint` names, its list quoted as the schema wrote it. */
function outside(
  typeRef: string,
  text: string,
  facets: MediaTypeFacets,
  constraint: Exclude<MediaTypeConstraint, 'MIN_LENGTH' | 'MAX_LENGTH'>,
  mediaType: MediaType,
): TsonAtomValidationError {
  switch (constraint) {
    case 'ALLOW_PARAMETERS':
      return new TsonAtomValidationError(
        typeRef,
        `${quote(text)} carries parameters, and this type admits a media type without them ` +
          '(allow_parameters: false)',
        'a media type without parameters',
      );
    case 'TYPES': {
      const types = (facets.types ?? []).join(', ');
      return new TsonAtomValidationError(
        typeRef,
        `${quote(text)} has the type ${quote(mediaType.type)}, which is not one of [${types}]`,
        `a media type of type ${types}`,
      );
    }
    case 'SUFFIXES': {
      const suffixes = (facets.suffixes ?? []).join(', ');
      return new TsonAtomValidationError(
        typeRef,
        `${quote(text)} has the subtype ${quote(mediaType.subtype)}, which is none of [${suffixes}] and ` +
          'has none of them as its suffix',
        `a media type with the suffix ${suffixes}`,
      );
    }
  }
}

/**
 * What reads a text under `facets`: the library's parser, whose options the facets are
 * (`allow_parameters` is `false` unless given `true`), with its refusals reworded.
 *
 * The library makes no parser of an empty list, nor of one holding a name that is no RFC 6838
 * name or a suffix holding `+`, and [TSON-SCHEMA] §7.4's coherence refuses each of them before a
 * reader is built. So a facet that reaches a reader so is an invariant broken, and no schema's
 * fault to report.
 *
 * @throws TsonInternalError if the library refuses the facets as options
 */
function readerOf(typeRef: string, facets: MediaTypeFacets): (text: string) => MediaTypeValue {
  const { types, suffixes } = facets;
  let parser: MediaTypeParser;
  try {
    parser = mediaTypeParser({
      maxLength: MEDIA_TYPE_MAX_LENGTH,
      allowParameters: facets.allowParameters === true,
      ...(types === undefined ? {} : { types }),
      ...(suffixes === undefined ? {} : { suffixes }),
    });
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new TsonInternalError(
      `'${typeRef}': a facet reached a reader without its coherence check -- ${e.message}`,
      { cause: e },
    );
  }
  return (text) => {
    // The form is read first, and the facets asked of the value: the library's constraint
    // refusal no longer carries the media type, which a facet's message quotes.
    const mediaType = FORM.tryParse(text);
    if (mediaType === undefined) throw notAMediaType(typeRef, text);
    const broken = parser.violation(mediaType);
    if (broken !== undefined) {
      if (broken === 'MIN_LENGTH' || broken === 'MAX_LENGTH') {
        throw new TsonInternalError(`'${typeRef}': a value was refused for a length`);
      }
      throw outside(typeRef, text, facets, broken, mediaType);
    }
    return valueOf(mediaType);
  };
}

/** Why `text`, which {@link FORM} refused, is no media type: a parse error, or the length. */
function notAMediaType(typeRef: string, text: string): Error {
  // The library is asked why only once it has refused, and makes no error of its own.
  const refused = FORM.refusal(text);
  if (refused === undefined) {
    throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
  }
  if ('constraint' in refused) {
    return libraryLimitRefusal('http', refused.constraint, MEDIA_TYPE_MAX_LENGTH, typeRef);
  }
  return new TsonAtomParseError(
    typeRef,
    `${quote(text)} is not a media type: it ${detailOf(refused.reason, refused.index ?? 0, text)}`,
    'a media type',
  );
}

/**
 * The media type `text` spells. Failing, the reason is worded to follow `it `: `has no '/', ...`.
 */
export function parseMediaTypeText(text: string): Syntax<MediaTypeValue> {
  const mediaType = FORM.tryParse(text);
  if (mediaType !== undefined) return syntaxSuccess(valueOf(mediaType));
  const refused = FORM.refusal(text);
  if (refused === undefined) {
    throw new TsonInternalError('media_type: a text refused has no refusal');
  }
  if ('constraint' in refused) {
    throw libraryLimitRefusal('http', refused.constraint, MEDIA_TYPE_MAX_LENGTH, 'media_type');
  }
  return syntaxFailure(detailOf(refused.reason, refused.index ?? 0, text));
}

/**
 * Reads a `!media_type` token against `media_type_type` ([TSON-SCHEMA] §5.5) and returns the media
 * type with its canonical text.
 *
 * @param text the token's decoded text, in any spelling of the media type
 * @param facets the constructor's facets; absent members take its defaults
 * @param typeRef the type's name, for error reporting
 * @throws {@link TsonAtomParseError} when `text` is not a media type; `expected` is `a media type`
 * @throws {@link TsonAtomValidationError} when `text` is a media type outside a facet:
 *   parameters where `allowParameters` is not `true`, a type not in `types`, or a subtype that is
 *   not, and has no `+` suffix in, `suffixes`; `expected` names the admitted shape
 * @throws {@link TsonInternalError} when a facet is one the coherence check refuses: a list that
 *   is empty, or holds a name that is none
 */
export function parseMediaType(
  text: string,
  facets: MediaTypeFacets = {},
  typeRef = 'media_type',
): MediaTypeValue {
  return readerOf(typeRef, facets)(text);
}

/**
 * The `AtomType` for one `media_type_type` instance, whose host value is the media type's
 * canonical text: two media types are one value exactly when their canonical texts are equal.
 *
 * @throws {@link TsonInternalError} when a facet is one the coherence check refuses: a list that
 *   is empty, or holds a name that is none
 */
export function createMediaTypeParser(
  typeRef: string,
  facets: MediaTypeFacets = {},
): AtomType<string> {
  const read = readerOf(typeRef, facets);
  return {
    read: (token: AtomToken): string => read(token.text).text,
    write: (value: string): string => value,
  };
}

// ── TSON's wording of a refusal ─────────────────────────────────────────────────────────────────
//
// The library's `detail` holds nothing of the text, so that it is safe to log; TSON's diagnostic
// quotes the text and names the character, so it words the refusal itself, from the reason and
// the index, which are the same in every port.

/** What is wrong with `text`, refused for `reason` at `index`, as words that follow `it `. */
function detailOf(reason: MediaTypeSyntaxReason, index: number, text: string): string {
  switch (reason) {
    case 'NO_SLASH':
      return "has no '/', and a media type is a type and a subtype";
    case 'MEDIA_RANGE':
      return "is a media range, Accept's pattern over media types, and not a media type";
    case 'TYPE_LENGTH':
      return partLength('type', codePointLength(text, 0, slash(text)));
    case 'TYPE_CHARACTER':
      return character('type', text, index, index === 0);
    case 'SUBTYPE_LENGTH':
      return partLength('subtype', codePointLength(text, index, subtypeEnd(text, index)));
    case 'SUBTYPE_CHARACTER':
      return character('subtype', text, index, index === slash(text) + 1);
    case 'TRAILING_WHITESPACE':
      return 'ends in whitespace';
    case 'SEPARATOR':
      return `has ${quoteAt(text, index)} where ';' or the end belongs`;
    case 'PARAMETER_NAME':
      return "has a parameter that is not a token name, '=', and a value";
    case 'UNCLOSED_QUOTE':
      return "has a quoted parameter value with no closing '\"'";
    case 'QUOTED_PAIR':
      return "has a '\\' escaping nothing it may escape";
    case 'QUOTED_CHARACTER':
      return `holds ${codePointAt(text, index)} in a quoted parameter value, where it may not stand`;
    case 'NO_VALUE':
      return `has the parameter ${quote(asciiLowerCase(text.slice(tokenStart(text, index - 1), index - 1)))} with no value`;
    case 'DUPLICATE_PARAMETER':
      return `has the parameter ${quote(asciiLowerCase(text.slice(index, tokenEnd(text, index))))} twice, and parameters are a map`;
  }
}

function partLength(part: string, characters: number): string {
  return `has a ${part} of ${String(characters)} characters, and a ${part} is 1 to 127 (RFC 6838 §4.2)`;
}

function character(part: string, text: string, index: number, first: boolean): string {
  return first
    ? `has a ${part} beginning with ${quoteAt(text, index)}, and a ${part} begins with a letter or digit (RFC 6838 §4.2)`
    : `has ${codePointAt(text, index)} in its ${part}, and a ${part} is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)`;
}

function slash(text: string): number {
  const at = text.indexOf('/');
  return at < 0 ? text.length : at;
}

/** Where a subtype starting at `from` ends: at `;`, a space, a tab or the end. */
function subtypeEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length && !';\t '.includes(text.charAt(i))) i++;
  return i;
}

/** RFC 9110's tchar. */
function isTchar(unit: number): boolean {
  return (
    (unit >= 0x30 && unit <= 0x39) ||
    (unit >= 0x41 && unit <= 0x5a) ||
    (unit >= 0x61 && unit <= 0x7a) ||
    "!#$%&'*+-.^_`|~".includes(String.fromCharCode(unit))
  );
}

function tokenStart(text: string, end: number): number {
  let i = end;
  while (i > 0 && isTchar(text.charCodeAt(i - 1))) i--;
  return i;
}

function tokenEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length && isTchar(text.charCodeAt(i))) i++;
  return i;
}

function asciiLowerCase(text: string): string {
  let out = '';
  for (const c of text) out += c >= 'A' && c <= 'Z' ? c.toLowerCase() : c;
  return out;
}

function quoteAt(text: string, index: number): string {
  return quote(String.fromCodePoint(text.codePointAt(index) ?? 0));
}

function codePointAt(text: string, index: number): string {
  const point = text.codePointAt(index) ?? 0;
  return `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;
}
