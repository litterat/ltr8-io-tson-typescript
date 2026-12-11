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
  mediaTypeRefusal,
  mediaTypeSuffix,
  mediaTypeText,
  tryParseMediaType,
  type MediaType,
  type MediaTypeConstraint,
  type MediaTypeParser,
  type MediaTypeSyntaxRefusal,
} from '../../http/index.js';
import type { AtomToken, AtomType } from '../contract.js';
import { syntaxFailure, syntaxSuccess, type Syntax } from './hostName.js';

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

/**
 * Why `text` is not a media type, worded to follow `it `: `has no '/', ...`. The sentence is the
 * library's, which names a character outside printable ASCII by its code point. The three of its
 * sentences that quote the character refused are worded here for such a character, which a
 * message that already quotes the whole text quotes as it is written.
 */
function sentence(text: string, refusal: MediaTypeSyntaxRefusal): string {
  const { reason, index } = refusal;
  // A refusal that names no position quotes no character.
  if (index === undefined) return refusal.detail;
  const part =
    reason === 'TYPE_CHARACTER' && index === 0
      ? 'type'
      : reason === 'SUBTYPE_CHARACTER' && text.charAt(index - 1) === '/'
        ? 'subtype'
        : undefined;
  if (part === undefined && reason !== 'SEPARATOR') return refusal.detail;
  const point = text.codePointAt(index);
  if (point === undefined || (point >= 0x20 && point <= 0x7e)) return refusal.detail;
  const written = String.fromCodePoint(point);
  return part === undefined
    ? `has '${written}' where ';' or the end belongs`
    : `has a ${part} beginning with '${written}', and a ${part} begins with a letter or digit (RFC 6838 §4.2)`;
}

/** The violation of the facet `constraint` names, its list quoted as the schema wrote it. */
function outside(
  typeRef: string,
  text: string,
  facets: MediaTypeFacets,
  constraint: MediaTypeConstraint,
  mediaType: MediaType,
): TsonAtomValidationError {
  switch (constraint) {
    case 'ALLOW_PARAMETERS':
      return new TsonAtomValidationError(
        typeRef,
        `'${text}' carries parameters, and this type admits a media type without them ` +
          '(allow_parameters: false)',
        'a media type without parameters',
      );
    case 'TYPES': {
      const types = (facets.types ?? []).join(', ');
      return new TsonAtomValidationError(
        typeRef,
        `'${text}' has the type '${mediaType.type}', which is not one of [${types}]`,
        `a media type of type ${types}`,
      );
    }
    case 'SUFFIXES': {
      const suffixes = (facets.suffixes ?? []).join(', ');
      return new TsonAtomValidationError(
        typeRef,
        `'${text}' has the subtype '${mediaType.subtype}', which is none of [${suffixes}] and ` +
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
    const mediaType = parser.tryParse(text);
    if (mediaType === undefined) {
      // The library is asked why only once it has refused, and makes no error of its own.
      const refused = parser.refusal(text);
      if (refused === undefined) {
        throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
      }
      throw 'reason' in refused
        ? new TsonAtomParseError(
            typeRef,
            `'${text}' is not a media type: it ${sentence(text, refused)}`,
            'a media type',
          )
        : outside(typeRef, text, facets, refused.constraint, refused.mediaType);
    }
    return valueOf(mediaType);
  };
}

/**
 * The media type `text` spells. Failing, the reason is worded to follow `it `: `has no '/', ...`.
 */
export function parseMediaTypeText(text: string): Syntax<MediaTypeValue> {
  const mediaType = tryParseMediaType(text);
  if (mediaType !== undefined) return syntaxSuccess(valueOf(mediaType));
  const refused = mediaTypeRefusal(text);
  if (refused === undefined) {
    throw new TsonInternalError('media_type: a text refused has no refusal');
  }
  return syntaxFailure(sentence(text, refused));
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
