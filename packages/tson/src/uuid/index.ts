/**
 * UUIDs, the Universally Unique Identifiers of RFC 9562: values of 128 bits, written as 32
 * hexadecimal digits in five groups, whose version says how they were made.
 *
 * A UUID is read from its text and from its 16 octets, converted back to each, ordered, and
 * asked what its bits mean: the variant, the version, and for the time-based versions the time
 * it carries. None is made: there is no clock, no randomness and no hashing here.
 *
 * This is the whole surface, an explicit list.
 */

// The value: from and to its text and its 16 octets, the two the RFC sets aside, and the order.
export {
  MAX_UUID,
  NIL_UUID,
  compareUuids,
  parseUuid,
  uuidFromBytes,
  uuidToBytes,
  type Uuid,
} from './uuid.js';

// What the bits mean.
export {
  uuidTimestamp,
  uuidVariant,
  uuidVersion,
  type UuidTimestamp,
  type UuidVariant,
} from './fields.js';

// Why and where a text was refused.
export { UuidSyntaxError, type UuidSyntaxReason } from './errors.js';
