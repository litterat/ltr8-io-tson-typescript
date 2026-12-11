/**
 * UUIDs, the Universally Unique Identifiers of RFC 9562: values of 128 bits, written as 32
 * hexadecimal digits in five groups, whose version says how they were made.
 *
 * A UUID is read from its text, a string or the text's octets, and from its 16 octets,
 * converted back to each, ordered, and asked what its bits mean: the variant, the version, and
 * for the time-based versions the time it carries. A parser made with options admits only some
 * variants or versions. No UUID is made: there is no clock, no randomness and no hashing here.
 *
 * This is the whole surface, an explicit list.
 */

// The value: from and to its 16 octets, the two the RFC sets aside, and the order.
export { MAX_UUID, NIL_UUID, compareUuids, uuidFromBytes, uuidToBytes, type Uuid } from './uuid.js';

// The value from its text, and a parser that admits only some variants or versions.
export {
  isValidUuid,
  parseUuid,
  tryParseUuid,
  uuidOptionViolations,
  uuidParser,
  uuidRefusal,
  type UuidOption,
  type UuidOptionRule,
  type UuidOptionViolation,
  type UuidParser,
  type UuidParserOptions,
} from './parser.js';

// What the bits mean.
export {
  uuidEpochMilliseconds,
  uuidTimestamp,
  uuidTimestampField,
  uuidVariant,
  uuidVersion,
  type UuidTimestamp,
  type UuidVariant,
} from './fields.js';

// Why and where a text was refused, and which option refused a UUID: thrown, and as data.
export {
  UuidConstraintError,
  UuidSyntaxError,
  type UuidConstraint,
  type UuidConstraintRefusal,
  type UuidRefusal,
  type UuidSyntaxReason,
  type UuidSyntaxRefusal,
} from './errors.js';
