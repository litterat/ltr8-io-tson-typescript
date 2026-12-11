import {
  asciiLowerCase,
  BACKSLASH,
  codePointCount,
  DQUOTE,
  EQUALS,
  HTAB,
  isQdtext,
  isQuotedPairChar,
  isRestrictedNameChar,
  isRestrictedNameFirst,
  PLUS,
  SEMICOLON,
  SPACE,
  tokenEnd,
} from './chars.js';

declare const brand: unique symbol;

/** One parameter of a media type: `charset` and `utf-8` in `text/html;charset=utf-8`. */
export interface MediaTypeParameter {
  /** The name, in lower case: a token of RFC 9110. */
  readonly name: string;
  /**
   * The value, as it is whether it was written as a token or in quotes: the quotes are not part
   * of it and each `\` escape is the character escaped. It is tabs, spaces and visible ASCII
   * characters, and may be empty. It keeps its case, but `charset`'s, which is in lower case.
   */
  readonly value: string;
}

/**
 * A media type with its parameters, as in `text/html;charset=utf-8`: the type, the subtype and
 * the parameters, and nothing of how the text spelled them. Every spelling of one media type
 * reads to equal values ({@link mediaTypesEqual}), with one text ({@link mediaTypeText}).
 *
 * It is frozen plain data, its parameters included. Only a parse makes one, and the type says
 * so: an object that came from none is not assignable to it. So whatever holds a `MediaType`
 * holds names and values of the grammar, and its text can be written into a header as it is.
 */
export interface MediaType {
  /** The top-level type, in lower case: `text` in `text/html`. */
  readonly type: string;
  /** The subtype, in lower case: `ld+json` in `application/ld+json`. */
  readonly subtype: string;
  /**
   * The parameters, in the order of their names as strings, no name twice; empty where the media
   * type has none. An array of pairs and not an object keyed by name, since a name is the
   * text's own and may be `constructor` or `__proto__`; {@link mediaTypeParameter} finds one.
   */
  readonly parameters: readonly MediaTypeParameter[];
  readonly [brand]: true;
}

/**
 * What was wrong with a text refused as a media type. A text that breaks two rules is refused
 * for the first in this order: the `/`; then `MEDIA_RANGE`; then the type, then the subtype,
 * each by its length before its characters; then the parameters from the left, each wholly
 * before the next.
 *
 * - `NO_SLASH`: the text holds no `/`, and a media type is a type and a subtype. No index.
 * - `MEDIA_RANGE`: the type or the subtype is `*`, which is the pattern over media types that
 *   an `Accept` field holds, and not a media type. The index is the first `*`.
 * - `TYPE_LENGTH`: the type, the text before the first `/`, is empty or longer than 127
 *   characters, counted in code points. The index is 0.
 * - `TYPE_CHARACTER`: the type holds a character a name may not hold where it stands: a first
 *   that is not an ASCII letter or digit, or a later one that is neither of those nor one of
 *   `! # $ & - ^ _ . +`. The index is that character.
 * - `SUBTYPE_LENGTH`: the subtype, from the `/` to the first `;`, space or tab or to the end, is
 *   empty or longer than 127 characters, counted in code points. The index is where the subtype
 *   begins.
 * - `SUBTYPE_CHARACTER`: the subtype holds a character a name may not hold where it stands. The
 *   index is that character.
 * - `TRAILING_WHITESPACE`: the text ends in a space or tab. The index is the first of the
 *   whitespace that ends it.
 * - `SEPARATOR`: a character other than `;` stands after the subtype or after a parameter,
 *   where a `;` or the end belongs. The index is that character.
 * - `PARAMETER_NAME`: a parameter is not a token name followed at once by `=`. The index is the
 *   first character after the name's token characters, the text's length where it ends there.
 * - `UNCLOSED_QUOTE`: a quoted parameter value has no closing `"`. The index is the opening `"`.
 * - `QUOTED_PAIR`: a `\` in a quoted parameter value is followed by nothing it may escape,
 *   which is a tab, a space or a visible ASCII character. The index is the `\`.
 * - `QUOTED_CHARACTER`: a quoted parameter value holds, unescaped, a character other than a
 *   tab, a space and the visible ASCII characters. The index is that character.
 * - `NO_VALUE`: a parameter's `=` is followed by neither a `"` nor a token character. The index
 *   is the character after the `=`, the text's length where it ends there.
 * - `DUPLICATE_PARAMETER`: a parameter's name, compared without case, is an earlier
 *   parameter's. The index is the first character of the later name.
 *
 * A length counts code points, a character of two UTF-16 units being one: a name of 126 letters
 * and such a character is 127 long, and is refused for the character. Only a name holding a
 * character beyond ASCII, which is refused either way, has another length in another unit, so
 * the unit decides which of the length and the character is the reason, and never whether the
 * text is refused.
 */
export type MediaTypeSyntaxReason =
  | 'NO_SLASH'
  | 'MEDIA_RANGE'
  | 'TYPE_LENGTH'
  | 'TYPE_CHARACTER'
  | 'SUBTYPE_LENGTH'
  | 'SUBTYPE_CHARACTER'
  | 'TRAILING_WHITESPACE'
  | 'SEPARATOR'
  | 'PARAMETER_NAME'
  | 'UNCLOSED_QUOTE'
  | 'QUOTED_PAIR'
  | 'QUOTED_CHARACTER'
  | 'NO_VALUE'
  | 'DUPLICATE_PARAMETER';

/** Why and where a scan stopped: what a `MediaTypeSyntaxError` carries, before one is built. */
export interface SyntaxRefusal {
  readonly reason: MediaTypeSyntaxReason;
  /** The index the reason names, in UTF-16 units; absent for `NO_SLASH`, which names none. */
  readonly index?: number;
}

/** RFC 6838's longest name. */
const MAX_NAME = 127;

const NO_PARAMETERS: readonly MediaTypeParameter[] = Object.freeze([]);

function refused(reason: MediaTypeSyntaxReason, index: number): SyntaxRefusal {
  return { reason, index };
}

const NO_SLASH: SyntaxRefusal = Object.freeze({ reason: 'NO_SLASH' });

export function isRefusal(scanned: object): scanned is SyntaxRefusal {
  return 'reason' in scanned;
}

/**
 * The one scanner behind every form of reading: the media type the text spells, or the first
 * rule it breaks, in the order {@link MediaTypeSyntaxReason} states. It throws nothing, so that
 * the forms that answer a refusal without an error build none.
 */
export function scanMediaType(text: string): MediaType | SyntaxRefusal {
  const slash = text.indexOf('/');
  if (slash < 0) {
    return NO_SLASH;
  }
  const end = subtypeEnd(text, slash + 1);
  if (isStar(text, 0, slash)) {
    return refused('MEDIA_RANGE', 0);
  }
  if (isStar(text, slash + 1, end)) {
    return refused('MEDIA_RANGE', slash + 1);
  }
  if (!isNameLength(text, 0, slash)) {
    return refused('TYPE_LENGTH', 0);
  }
  let character = nameCharacterRefused(text, 0, slash);
  if (character >= 0) {
    return refused('TYPE_CHARACTER', character);
  }
  if (!isNameLength(text, slash + 1, end)) {
    return refused('SUBTYPE_LENGTH', slash + 1);
  }
  character = nameCharacterRefused(text, slash + 1, end);
  if (character >= 0) {
    return refused('SUBTYPE_CHARACTER', character);
  }
  const parameters = scanParameters(text, end);
  if (isRefusal(parameters)) {
    return parameters;
  }
  const mediaType = {
    type: asciiLowerCase(text.slice(0, slash)),
    subtype: asciiLowerCase(text.slice(slash + 1, end)),
    parameters,
  };
  // The one place an object becomes a `MediaType`: its parts were judged above.
  return Object.freeze(mediaType) as MediaType;
}

/** Where the subtype beginning at `from` ends: the first `;`, space or tab, or the text's end. */
export function subtypeEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length && !isSeparatorOrWhitespace(text.charCodeAt(i))) {
    i++;
  }
  return i;
}

function isSeparatorOrWhitespace(unit: number): boolean {
  return unit === SEMICOLON || unit === SPACE || unit === HTAB;
}

function isStar(text: string, from: number, to: number): boolean {
  return to - from === 1 && text.charCodeAt(from) === 0x2a;
}

/**
 * Whether the name over `[from, to)` is 1 to 127 code points long. A name of at most 127 UTF-16
 * units is no longer in code points, and one of more than twice that is too long however many
 * of its characters are two units, so the code points are counted only between the two.
 */
function isNameLength(text: string, from: number, to: number): boolean {
  const units = to - from;
  return (
    units >= 1 &&
    (units <= MAX_NAME || (units <= 2 * MAX_NAME && codePointCount(text, from, to) <= MAX_NAME))
  );
}

/** The first character of the name over `[from, to)`, not empty, that may not stand where it does, or -1. */
function nameCharacterRefused(text: string, from: number, to: number): number {
  if (!isRestrictedNameFirst(text.charCodeAt(from))) {
    return from;
  }
  for (let i = from + 1; i < to; i++) {
    if (!isRestrictedNameChar(text.charCodeAt(i))) {
      return i;
    }
  }
  return -1;
}

function skipWhitespace(text: string, from: number): number {
  let i = from;
  while (i < text.length && (text.charCodeAt(i) === SPACE || text.charCodeAt(i) === HTAB)) {
    i++;
  }
  return i;
}

/**
 * RFC 9110's `parameters = *( OWS ";" OWS [ parameter ] )` from `from`, where the subtype ends,
 * to the end of the text: the parameters in the order of their names, or the first refusal.
 */
function scanParameters(text: string, from: number): readonly MediaTypeParameter[] | SyntaxRefusal {
  const end = text.length;
  const found: MediaTypeParameter[] = [];
  // A set and never an object keyed by name: the names are the text's own.
  const names = new Set<string>();
  let i = from;
  while (i < end) {
    const whitespace = i;
    i = skipWhitespace(text, i);
    if (i === end) {
      return refused('TRAILING_WHITESPACE', whitespace);
    }
    if (text.charCodeAt(i) !== SEMICOLON) {
      return refused('SEPARATOR', i);
    }
    i = skipWhitespace(text, i + 1);
    if (i === end || text.charCodeAt(i) === SEMICOLON) {
      continue;
    }
    const nameStart = i;
    const nameEnd = tokenEnd(text, nameStart);
    if (nameEnd === nameStart || nameEnd === end || text.charCodeAt(nameEnd) !== EQUALS) {
      return refused('PARAMETER_NAME', nameEnd);
    }
    const valueStart = nameEnd + 1;
    let value: string;
    if (valueStart < end && text.charCodeAt(valueStart) === DQUOTE) {
      const quoted = scanQuotedString(text, valueStart);
      if (isRefusal(quoted)) {
        return quoted;
      }
      value = quoted.value;
      i = quoted.end;
    } else {
      i = tokenEnd(text, valueStart);
      if (i === valueStart) {
        return refused('NO_VALUE', valueStart);
      }
      value = text.slice(valueStart, i);
    }
    const name = asciiLowerCase(text.slice(nameStart, nameEnd));
    if (names.has(name)) {
      return refused('DUPLICATE_PARAMETER', nameStart);
    }
    names.add(name);
    // RFC 9110 matches a charset's name without case; of no other parameter can that be said
    // without its registration.
    found.push(Object.freeze({ name, value: name === 'charset' ? asciiLowerCase(value) : value }));
  }
  if (found.length === 0) {
    return NO_PARAMETERS;
  }
  return Object.freeze(found.sort((a, b) => (a.name < b.name ? -1 : 1)));
}

/**
 * RFC 9110's `quoted-string` whose opening `"` is at `open`: the text it holds, each escape
 * resolved, and the index after its closing `"`.
 */
function scanQuotedString(
  text: string,
  open: number,
): { readonly value: string; readonly end: number } | SyntaxRefusal {
  const end = text.length;
  let value = '';
  let copied = open + 1;
  let i = open + 1;
  for (;;) {
    if (i >= end) {
      return refused('UNCLOSED_QUOTE', open);
    }
    const unit = text.charCodeAt(i);
    if (unit === DQUOTE) {
      return { value: value + text.slice(copied, i), end: i + 1 };
    }
    if (unit === BACKSLASH) {
      if (i + 1 >= end || !isQuotedPairChar(text.charCodeAt(i + 1))) {
        return refused('QUOTED_PAIR', i);
      }
      value += text.slice(copied, i) + text.charAt(i + 1);
      i += 2;
      copied = i;
    } else if (isQdtext(unit)) {
      i++;
    } else {
      return refused('QUOTED_CHARACTER', i);
    }
  }
}

/**
 * The canonical text of a media type, the one every spelling of it is written as: the type, `/`
 * and the subtype in lower case, then each parameter in the order of the names as `;`, the name
 * in lower case, `=` and the value, with no whitespace. A value that is a token is written as
 * it is; any other, the empty value included, is written in quotes with a `\` before each `"`
 * and `\` it holds and before nothing else.
 *
 * The text reads back to an equal media type, and two media types have the same text exactly
 * when they are equal, so the text is a key of a `Map` and a member of a `Set` where the value,
 * an object, is not.
 */
export function mediaTypeText(mediaType: MediaType): string {
  let text = `${mediaType.type}/${mediaType.subtype}`;
  for (const parameter of mediaType.parameters) {
    text += `;${parameter.name}=${isToken(parameter.value) ? parameter.value : quoted(parameter.value)}`;
  }
  return text;
}

function isToken(value: string): boolean {
  return value.length > 0 && tokenEnd(value, 0) === value.length;
}

function quoted(value: string): string {
  let out = '"';
  let copied = 0;
  for (let i = 0; i < value.length; i++) {
    const unit = value.charCodeAt(i);
    if (unit === DQUOTE || unit === BACKSLASH) {
      out += `${value.slice(copied, i)}\\`;
      copied = i;
    }
  }
  return `${out}${value.slice(copied)}"`;
}

/**
 * The structured syntax suffix of RFC 6839, which says what syntax the content is written in:
 * the subtype's text after its last `+`, in lower case, as `json` in `application/ld+json`.
 *
 * @returns the suffix, which is empty where the subtype ends in `+`, or `undefined` where the
 *   subtype holds no `+`
 */
export function mediaTypeSuffix(mediaType: MediaType): string | undefined {
  const subtype = mediaType.subtype;
  for (let i = subtype.length - 1; i >= 0; i--) {
    if (subtype.charCodeAt(i) === PLUS) {
      return subtype.slice(i + 1);
    }
  }
  return undefined;
}

/**
 * The value of the parameter of this name, compared without ASCII case, so that `Charset`
 * finds `charset`.
 *
 * @returns the value, which may be empty, or `undefined` where the media type has no parameter
 *   of the name
 * @throws TypeError if `name` is not a string
 */
export function mediaTypeParameter(mediaType: MediaType, name: string): string | undefined {
  if (typeof name !== 'string') {
    throw new TypeError('name must be a string');
  }
  const folded = asciiLowerCase(name);
  for (const parameter of mediaType.parameters) {
    if (parameter.name === folded) {
      return parameter.value;
    }
  }
  return undefined;
}

/**
 * Whether two media types are the same: the same type, the same subtype, and the same
 * parameters with the same values. However each was spelled does not enter into it: the case of
 * the type, the subtype, the parameter names and a `charset` value, the order of the
 * parameters, the whitespace, and whether a value was a token or in quotes. The case of any
 * other parameter's value does: `boundary=AbC` and `boundary=abc` are two media types.
 */
export function mediaTypesEqual(a: MediaType, b: MediaType): boolean {
  if (a.type !== b.type || a.subtype !== b.subtype || a.parameters.length !== b.parameters.length) {
    return false;
  }
  // Both are in the order of their names, so equal media types hold equal pairs at each index.
  return a.parameters.every((parameter, i) => {
    const other = b.parameters[i];
    return parameter.name === other?.name && parameter.value === other.value;
  });
}

/**
 * Whether `name` may be a type, a subtype or a structured syntax suffix: RFC 6838's
 * `restricted-name`, which is 1 to 127 characters, the first an ASCII letter or digit and each
 * other a letter, a digit or one of `! # $ & - ^ _ . +`. Its case does not enter into it. A
 * name is judged as the type of a media type is: by its length, then by its characters.
 *
 * @throws TypeError if `name` is not a string
 */
export function isMediaTypeName(name: string): boolean {
  if (typeof name !== 'string') {
    throw new TypeError('name must be a string');
  }
  return isNameLength(name, 0, name.length) && nameCharacterRefused(name, 0, name.length) < 0;
}
