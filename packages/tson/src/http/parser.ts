import { asciiLowerCase, PLUS } from './chars.js';
import {
  MediaTypeConstraintError,
  MediaTypeSyntaxError,
  syntaxRefusal,
  type MediaTypeConstraint,
  type MediaTypeRefusal,
  type MediaTypeSyntaxRefusal,
} from './errors.js';
import { quote } from './quoting.js';
import { isMediaTypeName, isRefusal, scanMediaType, type MediaType } from './mediaType.js';

/**
 * What a parser of media types admits beyond the grammar. Every option is optional, and one
 * left out, or given as `undefined`, is unset, which refuses nothing. A list is the set of names
 * it holds: its order and a name given twice change nothing, and an empty one admits no media
 * type, so no parser is made with it.
 */
export interface MediaTypeParserOptions {
  /** Whether a media type may carry parameters. Default `true`. */
  readonly allowParameters?: boolean;
  /**
   * The top-level types admitted, compared without ASCII case: `['text', 'image']` admits
   * `Text/html` and refuses `application/json`. Each is a name as {@link isMediaTypeName}
   * judges it, and the list holds at least one. Unset, every type.
   */
  readonly types?: readonly string[];
  /**
   * The structured syntax suffixes of RFC 6839 admitted, compared without ASCII case. A suffix
   * admits a subtype that ends with `+` and it, and the subtype that is the suffix itself:
   * `['json']` admits `application/ld+json` and `application/json`, and refuses
   * `application/json+xml` and `application/geojson`. Each is a name as
   * {@link isMediaTypeName} judges it that holds no `+`, and the list holds at least one.
   * Unset, every subtype.
   */
  readonly suffixes?: readonly string[];
}

/**
 * The options a parser was made with: frozen, `allowParameters` stated, and each list as it was
 * given, absent where it was unset.
 */
export interface ResolvedMediaTypeParserOptions {
  readonly allowParameters: boolean;
  readonly types?: readonly string[];
  readonly suffixes?: readonly string[];
}

/**
 * What is wrong with options no parser can be made with, as
 * {@link mediaTypeOptionViolations} reports it:
 *
 * - `EMPTY`: `types` or `suffixes` is an empty list, which admits no media type.
 * - `OUT_OF_RANGE`: the entry of the list at {@link MediaTypeOptionViolation.index} is not one
 *   the option can hold: a name {@link isMediaTypeName} refuses, or a suffix holding `+`, a
 *   suffix being the text after a subtype's last `+`. A suffix that is both is told of the `+`.
 */
export type MediaTypeOptionRule = 'EMPTY' | 'OUT_OF_RANGE';

/** An option of a parser that a violation names, as the options object spells it. */
export type MediaTypeOption = 'types' | 'suffixes';

/** One reason options make no parser, as frozen plain data. */
export interface MediaTypeOptionViolation {
  /** What is wrong. */
  readonly rule: MediaTypeOptionRule;
  /** The option at fault. */
  readonly option: MediaTypeOption;
  /** For `CONFLICT`, the option it admits no value with: never present, no two conflicting. */
  readonly other?: MediaTypeOption;
  /** For `OUT_OF_RANGE`: the index in the list of the entry at fault. Absent otherwise. */
  readonly index?: number;
  /**
   * The violation in words, for reading: it may change. An entry is quoted as a refusal's
   * message quotes a text.
   */
  readonly message: string;
}

/**
 * A parser of media types made by {@link mediaTypeParser}: it reads the grammar as
 * `parseMediaType` does and judges what it read against its options. It is frozen, holds no
 * state, and its functions need no `this`, so each may be passed on by itself.
 */
export interface MediaTypeParser {
  /** The options, each one stated. */
  readonly options: ResolvedMediaTypeParserOptions;

  /**
   * The media type the text spells, if the options admit it.
   *
   * @throws MediaTypeSyntaxError if the text is not a media type, whatever the options
   * @throws MediaTypeConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => MediaType;

  /**
   * The media type the text spells, or `undefined` where it is not one or an option refuses it.
   * It throws nothing: a `text` that is not a string is `undefined`.
   */
  readonly tryParse: (text: string) => MediaType | undefined;

  /** Whether `parse` would return a media type. It throws nothing: what is not a string is not one. */
  readonly isValid: (text: string) => boolean;

  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return a media type: where the text is not a media type, the reason, the
   * index and the detail a `MediaTypeSyntaxError` states, and where it is one and an option
   * refuses it, the constraint and the media type a `MediaTypeConstraintError` states. The
   * answer is frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => MediaTypeRefusal | undefined;

  /**
   * The first option, in the order `ALLOW_PARAMETERS`, `TYPES`, `SUFFIXES`, that refuses the
   * media type, or `undefined` where every option admits it: what `parse` judges of the text of
   * one.
   */
  readonly violation: (mediaType: MediaType) => MediaTypeConstraint | undefined;
}

/**
 * Everything in the options that no parser can be made with, that of `types` first and then
 * that of `suffixes`: a list that is empty, or each entry of it that is refused, in its order.
 * Empty where {@link mediaTypeParser} takes the options.
 *
 * @throws TypeError if `options` is not an object, `allowParameters` is not a boolean, or
 *   `types` or `suffixes` is not an array of strings
 */
export function mediaTypeOptionViolations(
  options: MediaTypeParserOptions = {},
): readonly MediaTypeOptionViolation[] {
  return violationsOf(resolved(options));
}

/**
 * A parser of the media types the options admit. With no option it is the parser behind
 * `parseMediaType`, `tryParseMediaType` and `isValidMediaType`.
 *
 * A media type is judged in the order `ALLOW_PARAMETERS`, `TYPES`, `SUFFIXES`, after the
 * grammar: a text that is not a media type is refused as that, whatever the options.
 *
 * @throws RangeError if `types` or `suffixes` is empty or holds an entry no parser can be made
 *   with, with the message of the first that {@link mediaTypeOptionViolations} lists
 * @throws TypeError if `options` is not an object, `allowParameters` is not a boolean, or
 *   `types` or `suffixes` is not an array of strings
 */
export function mediaTypeParser(options: MediaTypeParserOptions = {}): MediaTypeParser {
  const settled = resolved(options);
  const first = violationsOf(settled)[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const allowParameters = settled.allowParameters;
  const types = settled.types?.map(asciiLowerCase);
  const suffixes = settled.suffixes?.map(asciiLowerCase);

  function violation(mediaType: MediaType): MediaTypeConstraint | undefined {
    if (!allowParameters && mediaType.parameters.length > 0) {
      return 'ALLOW_PARAMETERS';
    }
    if (types !== undefined && !types.includes(mediaType.type)) {
      return 'TYPES';
    }
    if (
      suffixes !== undefined &&
      !suffixes.some((suffix) => isOrEndsWith(mediaType.subtype, suffix))
    ) {
      return 'SUFFIXES';
    }
    return undefined;
  }

  function parse(text: string): MediaType {
    const scanned = scanMediaType(string(text));
    if (isRefusal(scanned)) {
      throw new MediaTypeSyntaxError(scanned.reason, scanned.index, text);
    }
    const broken = violation(scanned);
    if (broken !== undefined) {
      throw new MediaTypeConstraintError(broken, scanned);
    }
    return scanned;
  }

  function tryParse(text: string): MediaType | undefined {
    if (typeof text !== 'string') {
      return undefined;
    }
    const scanned = scanMediaType(text);
    return isRefusal(scanned) || violation(scanned) !== undefined ? undefined : scanned;
  }

  function isValid(text: string): boolean {
    return tryParse(text) !== undefined;
  }

  function refusal(text: string): MediaTypeRefusal | undefined {
    const scanned = scanMediaType(string(text));
    if (isRefusal(scanned)) {
      return syntaxRefusal(scanned.reason, scanned.index, text);
    }
    const broken = violation(scanned);
    return broken === undefined
      ? undefined
      : Object.freeze({ constraint: broken, mediaType: scanned });
  }

  return Object.freeze({ options: settled, parse, tryParse, isValid, refusal, violation });
}

/** Whether the subtype is the suffix, or ends with `+` and the suffix; both are in lower case. */
function isOrEndsWith(subtype: string, suffix: string): boolean {
  if (subtype === suffix) {
    return true;
  }
  const plus = subtype.length - suffix.length - 1;
  return plus >= 0 && subtype.charCodeAt(plus) === PLUS && subtype.endsWith(suffix);
}

function string(text: string): string {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  return text;
}

/**
 * The options with `allowParameters` stated and each list given copied, so that a later change
 * to the caller's array changes no parser.
 */
function resolved(options: MediaTypeParserOptions): ResolvedMediaTypeParserOptions {
  // `Object` answers its argument only where that is an object, so this refuses `null` too.
  if (Object(options) !== options) {
    throw new TypeError('options must be an object');
  }
  // Only `undefined` is an option left out: `null` is a value of the wrong type.
  const allowParameters: unknown = options.allowParameters;
  if (allowParameters !== undefined && typeof allowParameters !== 'boolean') {
    throw new TypeError('allowParameters must be a boolean');
  }
  const types = names('types', options.types);
  const suffixes = names('suffixes', options.suffixes);
  return Object.freeze({
    allowParameters: allowParameters !== false,
    ...(types === undefined ? {} : { types }),
    ...(suffixes === undefined ? {} : { suffixes }),
  });
}

function names(
  option: string,
  given: readonly string[] | undefined,
): readonly string[] | undefined {
  if (given === undefined) {
    return undefined;
  }
  if (!Array.isArray(given) || !given.every((name) => typeof name === 'string')) {
    throw new TypeError(`${option} must be an array of strings`);
  }
  return Object.freeze([...given]);
}

function violationsOf(
  options: ResolvedMediaTypeParserOptions,
): readonly MediaTypeOptionViolation[] {
  const found: MediaTypeOptionViolation[] = [];
  const { types, suffixes } = options;
  if (types?.length === 0) {
    found.push(empty('types'));
  }
  types?.forEach((name, index) => {
    if (!isMediaTypeName(name)) {
      found.push(notAName('types', index, name));
    }
  });
  if (suffixes?.length === 0) {
    found.push(empty('suffixes'));
  }
  suffixes?.forEach((name, index) => {
    // The `+` is judged first, so that an entry that also breaks the name's grammar is told of
    // the `+`, which is what a caller that listed a whole subtype needs to hear.
    if (name.includes('+')) {
      found.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option: 'suffixes',
          index,
          message: `suffixes holds ${quote(name)}, and a suffix is the text after a subtype's last '+'`,
        }),
      );
    } else if (!isMediaTypeName(name)) {
      found.push(notAName('suffixes', index, name));
    }
  });
  return Object.freeze(found);
}

function empty(option: MediaTypeOption): MediaTypeOptionViolation {
  return Object.freeze({
    rule: 'EMPTY',
    option,
    message: `${option} is empty, and admits no media type`,
  });
}

function notAName(option: MediaTypeOption, index: number, name: string): MediaTypeOptionViolation {
  return Object.freeze({
    rule: 'OUT_OF_RANGE',
    option,
    index,
    message: `${option} holds ${quote(name)}, which is not an RFC 6838 name`,
  });
}

const ANY = mediaTypeParser();

/**
 * Reads a media type with its parameters from its text, in any spelling: the type, `/`, the
 * subtype, and then any number of parameters, each after a `;` that may have spaces and tabs
 * on either side, as a name, `=` and a value with nothing between them.
 *
 * The type and the subtype are each a name of RFC 6838: 1 to 127 characters, the first an ASCII
 * letter or digit and each other a letter, a digit or one of `! # $ & - ^ _ . +`. A parameter's
 * name is a token of RFC 9110, one or more of the letters, the digits and
 * `! # $ % & ' * + - . ^ _ ` | ~`. Its value is a token, or a string in `"` quotes that may be
 * empty and holds tabs, spaces and visible ASCII characters, with `\` before a `"` or a `\` and,
 * if the writer chose, before any other. A `;` may be followed by no parameter, so `text/html;`
 * is `text/html`.
 *
 * Refused: a text with no `/`; a media range, `text/*`; whitespace before the type, around the
 * `/`, around an `=` or at the end; a name given to two parameters, whatever its case; and any
 * character beyond US-ASCII, anywhere.
 *
 * A quoted value is refused for a character beyond US-ASCII too, quoted or escaped, though RFC
 * 9110 §5.6.4 admits `obs-text` there. `obs-text` is octets, U+0080 to U+00FF one character an
 * octet, and a text cannot say whether a field was held so or decoded as UTF-8: for the second
 * the refusal is right, and it is taken for both.
 *
 * @returns the media type, frozen, which holds nothing of the spelling
 * @throws MediaTypeSyntaxError if the text is not a media type, with the reason and the index
 *   of the first rule it breaks
 * @throws TypeError if `text` is not a string
 */
export function parseMediaType(text: string): MediaType {
  return ANY.parse(text);
}

/**
 * The media type the text spells, as {@link parseMediaType} reads it, or `undefined` where it
 * is not one. It throws nothing: a `text` that is not a string is `undefined`.
 */
export function tryParseMediaType(text: string): MediaType | undefined {
  return ANY.tryParse(text);
}

/**
 * Whether the text is a media type, as {@link parseMediaType} reads it. It throws nothing: what
 * is not a string is not one.
 */
export function isValidMediaType(text: string): boolean {
  return ANY.isValid(text);
}

/**
 * Why and where {@link parseMediaType} would refuse `text`, as data and without an error made,
 * or `undefined` where it would return a media type. The answer is frozen, and is what the
 * `MediaTypeSyntaxError` of {@link parseMediaType} states: the same reason, the same index or
 * none, and the same detail.
 *
 * @throws TypeError if `text` is not a string
 */
export function mediaTypeRefusal(text: string): MediaTypeSyntaxRefusal | undefined {
  const scanned = scanMediaType(string(text));
  return isRefusal(scanned) ? syntaxRefusal(scanned.reason, scanned.index, text) : undefined;
}
