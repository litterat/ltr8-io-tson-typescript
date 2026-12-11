/**
 * The values an HTTP field carries, each to its RFC. It holds one: the media type, as in
 * `text/html;charset=utf-8`, whose names are RFC 6838's and whose parameters are RFC 9110's.
 *
 * A media type is read from its text in any spelling to one value, written back as one
 * canonical text, compared, and asked for its parts. A parser made with options also refuses a
 * media type that has parameters, or whose type or structured syntax suffix is not one listed.
 * Nothing here knows a registry: any type, subtype and parameter of the grammar is read.
 *
 * This is the whole surface, an explicit list.
 */

// The value: from and to its text, its parts, and whether two are the same.
export {
  isMediaTypeName,
  mediaTypeParameter,
  mediaTypesEqual,
  mediaTypeSuffix,
  mediaTypeText,
  type MediaType,
  type MediaTypeParameter,
} from './mediaType.js';

// Reading: every media type, and those that options admit.
export {
  isValidMediaType,
  mediaTypeOptionViolations,
  mediaTypeParser,
  mediaTypeRefusal,
  parseMediaType,
  tryParseMediaType,
  type MediaTypeOption,
  type MediaTypeOptionRule,
  type MediaTypeOptionViolation,
  type MediaTypeParser,
  type MediaTypeParserOptions,
  type ResolvedMediaTypeParserOptions,
} from './parser.js';

// Why and where a text was refused, and which option refused a media type: thrown, and as data.
export {
  MediaTypeConstraintError,
  MediaTypeSyntaxError,
  type MediaTypeConstraint,
  type MediaTypeConstraintRefusal,
  type MediaTypeRefusal,
  type MediaTypeSyntaxRefusal,
} from './errors.js';
export { type MediaTypeSyntaxReason } from './mediaType.js';
