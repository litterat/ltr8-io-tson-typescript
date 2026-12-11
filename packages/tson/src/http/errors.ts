import { asciiLowerCase, codePointCount, isTchar, tokenEnd } from './chars.js';
import {
  mediaTypeText,
  subtypeEnd,
  type MediaType,
  type MediaTypeSyntaxReason,
} from './mediaType.js';

/**
 * The option of a parser that refused a media type, in the order a parser judges them, so that
 * a media type that breaks two is refused for the first:
 *
 * - `ALLOW_PARAMETERS`: the media type has parameters, and `allowParameters` is false.
 * - `TYPES`: the media type's type is not one that `types` lists.
 * - `SUFFIXES`: the media type's subtype neither is, nor ends with `+` and, a suffix that
 *   `suffixes` lists.
 *
 * Each is named as the option that refuses, in upper case.
 */
export type MediaTypeConstraint = 'ALLOW_PARAMETERS' | 'TYPES' | 'SUFFIXES';

/**
 * Why and where a text is not a media type, as data: what `mediaTypeRefusal` answers and a
 * {@link MediaTypeSyntaxError} states.
 */
export interface MediaTypeSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: MediaTypeSyntaxReason;
  /**
   * The index, from 0, that the {@link reason} names, in the text's UTF-16 units; absent where
   * the reason is `NO_SLASH`, which names none.
   */
  readonly index?: number;
  /**
   * What is wrong, as words that follow the text or a name for it: the `detail` of a
   * {@link MediaTypeSyntaxError}, for reading, which may change.
   */
  readonly detail: string;
}

/**
 * The option of a parser that refused the media type a text spells, as data: what a
 * {@link MediaTypeConstraintError} states.
 */
export interface MediaTypeConstraintRefusal {
  /** The first option, in the order they are judged, that refused the media type. */
  readonly constraint: MediaTypeConstraint;
  /** The media type the text spells. */
  readonly mediaType: MediaType;
}

/**
 * Why a parser refused a text, as data: `'reason' in refusal` where the text is not a media
 * type, `'constraint' in refusal` where it is one and an option refused it.
 */
export type MediaTypeRefusal = MediaTypeSyntaxRefusal | MediaTypeConstraintRefusal;

/**
 * The refusal of `text` for `reason` at `index`, frozen, with the detail a
 * {@link MediaTypeSyntaxError} of the same three states. It has no `index` where it is given
 * none.
 */
export function syntaxRefusal(
  reason: MediaTypeSyntaxReason,
  index: number | undefined,
  text: string,
): MediaTypeSyntaxRefusal {
  // Only `NO_SLASH` names no index, and its sentence reads none.
  const detail = detailOf(reason, index ?? 0, text);
  return Object.freeze(index === undefined ? { reason, detail } : { reason, index, detail });
}

/** The UTF-16 units of a text a message quotes at most: a media type is seldom longer. */
const QUOTED = 80;

/**
 * Thrown when a text is not a media type. {@link reason} and {@link index} say what was wrong
 * and where, and are the same in every port of this library. {@link detail} and the message are
 * for reading and may change. Neither can break, forge or reorder a line of a log, whatever the
 * text: the message quotes at most the first 80 characters of it, each one outside printable
 * ASCII, and `"` and `\`, as `\uXXXX`.
 */
export class MediaTypeSyntaxError extends SyntaxError {
  override readonly name = 'MediaTypeSyntaxError';

  /** Why the text was refused. */
  readonly reason: MediaTypeSyntaxReason;

  /**
   * The index, from 0, that the {@link reason} names, absent where it is `NO_SLASH`, which names
   * none. It counts UTF-16 units, as `String.prototype.charCodeAt` takes it. Every character
   * before it is ASCII, so it is the same counted in code points or in UTF-8 octets, but where
   * the reason is `MEDIA_RANGE` and the index is the subtype's `*`: the type before it is not
   * judged yet, and may hold any character.
   */
  declare readonly index?: number;

  /**
   * What is wrong, as words that follow the text or a name for it: `is a media range, Accept's
   * pattern over media types, and not a media type`. A caller's own message leads with its own
   * subject and ends with this. It quotes a character of the text only where that character is
   * printable ASCII, and names any other by its code point, `U+00E9`; a parameter's name it
   * quotes whole, a name being printable ASCII.
   */
  readonly detail: string;

  constructor(reason: MediaTypeSyntaxReason, index: number | undefined, text: string) {
    // Only `NO_SLASH` names no index, and its sentence reads none.
    const detail = detailOf(reason, index ?? 0, text);
    super(`"${quote(text)}" ${detail}`);
    this.reason = reason;
    if (index !== undefined) {
      this.index = index;
    }
    this.detail = detail;
  }
}

/**
 * Thrown by a parser of {@link mediaTypeParser} when the text is a media type and an option of
 * the parser refuses it: a different class from {@link MediaTypeSyntaxError}, so that text not
 * of the grammar and a media type outside the options are told apart. The message is for
 * reading and may change.
 */
export class MediaTypeConstraintError extends RangeError {
  override readonly name = 'MediaTypeConstraintError';

  /** The first option, in the order they are judged, that refused the media type. */
  readonly constraint: MediaTypeConstraint;

  /** The media type the text spells, which a caller that admits it after all has no need to read again. */
  readonly mediaType: MediaType;

  constructor(constraint: MediaTypeConstraint, mediaType: MediaType) {
    super(`"${quote(mediaTypeText(mediaType))}" ${refusalOf(constraint, mediaType)}`);
    this.constraint = constraint;
    this.mediaType = mediaType;
  }
}

function refusalOf(constraint: MediaTypeConstraint, mediaType: MediaType): string {
  switch (constraint) {
    case 'ALLOW_PARAMETERS':
      return 'carries parameters, which are not admitted';
    case 'TYPES':
      return `has the type '${mediaType.type}', which is not admitted`;
    case 'SUFFIXES':
      return `has the subtype '${mediaType.subtype}', which neither is nor ends with an admitted suffix`;
  }
}

function detailOf(reason: MediaTypeSyntaxReason, index: number, text: string): string {
  switch (reason) {
    case 'NO_SLASH':
      return "has no '/', and a media type is a type and a subtype";
    case 'MEDIA_RANGE':
      return "is a media range, Accept's pattern over media types, and not a media type";
    case 'TYPE_LENGTH':
      return length('type', codePointCount(text, 0, slash(text)));
    case 'TYPE_CHARACTER':
      return character('type', text, index, index === 0);
    case 'SUBTYPE_LENGTH':
      return length('subtype', codePointCount(text, index, subtypeEnd(text, index)));
    case 'SUBTYPE_CHARACTER':
      return character('subtype', text, index, index === slash(text) + 1);
    case 'TRAILING_WHITESPACE':
      return 'ends in whitespace';
    case 'SEPARATOR':
      return `has ${shown(text, index)} where ';' or the end belongs`;
    case 'PARAMETER_NAME':
      return "has a parameter that is not a token name, '=', and a value";
    case 'UNCLOSED_QUOTE':
      return "has a quoted parameter value with no closing '\"'";
    case 'QUOTED_PAIR':
      return "has a '\\' escaping nothing it may escape";
    case 'QUOTED_CHARACTER':
      return `holds ${codePoint(text, index)} in a quoted parameter value, where it may not stand`;
    case 'NO_VALUE':
      return `has the parameter '${asciiLowerCase(text.slice(tokenStart(text, index - 1), index - 1))}' with no value`;
    case 'DUPLICATE_PARAMETER':
      return `has the parameter '${asciiLowerCase(text.slice(index, tokenEnd(text, index)))}' twice, and parameters are a map`;
  }
}

function length(part: string, characters: number): string {
  return `has a ${part} of ${String(characters)} characters, and a ${part} is 1 to 127 (RFC 6838 §4.2)`;
}

function character(part: string, text: string, index: number, first: boolean): string {
  return first
    ? `has a ${part} beginning with ${shown(text, index)}, and a ${part} begins with a letter or digit (RFC 6838 §4.2)`
    : `has ${codePoint(text, index)} in its ${part}, and a ${part} is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)`;
}

/** The index of the first `/`, or the text's length where it has none. */
function slash(text: string): number {
  const at = text.indexOf('/');
  return at < 0 ? text.length : at;
}

/** Where the run of token characters ending at `end` begins. */
function tokenStart(text: string, end: number): number {
  let i = end;
  while (i > 0 && isTchar(text.charCodeAt(i - 1))) {
    i--;
  }
  return i;
}

/** The character at `index` in quotes where it is printable ASCII, and otherwise its code point. */
function shown(text: string, index: number): string {
  const unit = text.charCodeAt(index);
  return unit >= 0x20 && unit <= 0x7e ? `'${text.charAt(index)}'` : codePoint(text, index);
}

/**
 * The character at `index` as `U+` and its code point in at least four hexadecimal digits: the
 * whole character where two units make it, and the unit itself where a surrogate stands alone.
 */
function codePoint(text: string, index: number): string {
  const point = text.codePointAt(index) ?? 0;
  return `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * The text as a message quotes it: at most its first 80 UTF-16 units, each outside printable
 * ASCII, and `"` and `\`, as `\uXXXX`. It escapes by unit and not by code point, so that a lone
 * surrogate, and the half of a pair the last unit quoted cuts, are written as what they are.
 */
export function quote(text: string): string {
  const end = Math.min(text.length, QUOTED);
  let out = '';
  for (let i = 0; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c) {
      out += text.charAt(i);
    } else {
      out += `\\u${unit.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return end < text.length ? `${out}...` : out;
}
