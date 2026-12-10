import { digitAt, type Uuid } from './uuid.js';

/**
 * The family a UUID's layout belongs to, which the leading bits of its ninth octet say: the
 * first hexadecimal digit of the fourth group of its text. RFC 9562 defines the layouts of one
 * family, `RFC_9562`, and sets aside the others; every UUID belongs to exactly one of the four.
 *
 * - `NCS_COMPATIBLE`: the digit is `0` to `7`. The layout of the Network Computing System, which
 *   predates RFC 9562. The all-zero UUID is one.
 * - `RFC_9562`: the digit is `8`, `9`, `a` or `b`. The family whose layouts RFC 9562 defines,
 *   and the only one in which the version field is a version.
 * - `MICROSOFT_COMPATIBLE`: the digit is `c` or `d`. Kept apart for UUIDs that Microsoft
 *   Corporation made before RFC 9562.
 * - `RESERVED_FUTURE`: the digit is `e` or `f`. Kept for a family not yet defined. The all-one
 *   UUID is one.
 */
export type UuidVariant =
  'NCS_COMPATIBLE' | 'RFC_9562' | 'MICROSOFT_COMPATIBLE' | 'RESERVED_FUTURE';

/**
 * The time a UUID carries, as the two counts the host's own instants are made from:
 * `new Date(epochMilliseconds)`, and `Temporal.Instant.fromEpochNanoseconds(epochNanoseconds)`
 * where the host has `Temporal`. Both count from 1970-01-01T00:00:00Z, leap seconds not counted.
 */
export interface UuidTimestamp {
  /** Whole milliseconds, rounded towards the past: before 1970 it is negative. */
  readonly epochMilliseconds: number;
  /** Nanoseconds, exactly: a multiple of 100 for versions 1 and 6, of 1,000,000 for version 7. */
  readonly epochNanoseconds: bigint;
}

/** The index in the text of the first digit of the third group, the version field. */
const VERSION = 14;
/** The index in the text of the first digit of the fourth group, which holds the variant. */
const VARIANT = 19;

/** From 1582-10-15T00:00:00Z, where the time of versions 1 and 6 counts from, to 1970-01-01. */
const GREGORIAN_TO_UNIX_MILLISECONDS = 12_219_292_800_000;
const GREGORIAN_TO_UNIX_NANOSECONDS = 12_219_292_800n * 1_000_000_000n;
const INTERVALS_PER_MILLISECOND = 10_000n;
const NANOSECONDS_PER_INTERVAL = 100n;
const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

/** The family whose layout the UUID follows. */
export function uuidVariant(uuid: Uuid): UuidVariant {
  const top = digitAt(uuid, VARIANT);
  if (top < 0x8) {
    return 'NCS_COMPATIBLE';
  }
  if (top < 0xc) {
    return 'RFC_9562';
  }
  if (top < 0xe) {
    return 'MICROSOFT_COMPATIBLE';
  }
  return 'RESERVED_FUTURE';
}

/**
 * The version, which says how the UUID was made, answered only where the variant is `RFC_9562`
 * and `undefined` in every other, the all-zero and the all-one UUIDs among them: there the same
 * 4 bits are part of a layout RFC 9562 does not define, and are no version.
 *
 * Within the variant it is the version field as it is, 0 to 15: the first digit of the third
 * group of the text. 1 and 6 count time from 1582, 7 counts time from 1970, 3 and 5 are made
 * from a name by hashing, 4 is random, 8 is for a layout of the maker's own, 2 is kept for DCE
 * security, and 0 and 9 to 15 are answered though RFC 9562 gives them no meaning.
 */
export function uuidVersion(uuid: Uuid): number | undefined {
  return uuidVariant(uuid) === 'RFC_9562' ? versionField(uuid) : undefined;
}

/** The four bits a version is held in, whatever the variant: a version only in `RFC_9562`. */
export function versionField(uuid: Uuid): number {
  return digitAt(uuid, VERSION);
}

/**
 * The timestamp field exactly as RFC 9562 lays it out, present only where the variant is
 * `RFC_9562` and the version is 1, 6 or 7. Its unit depends on that version, which
 * {@link uuidVersion} says:
 *
 * - Versions 1 and 6: a count of 100-nanosecond intervals since 1582-10-15T00:00:00Z, the start
 *   of the Gregorian calendar, in 60 bits, so from 0 to 2^60 - 1. Version 1 holds its lowest 32
 *   bits first, then the next 16, then the highest 12 after the version; version 6 holds the
 *   highest 48 first, then the lowest 12 after the version. The latest time either can hold is
 *   in the year 5236.
 * - Version 7: a count of milliseconds since 1970-01-01T00:00:00Z, leap seconds not counted, in
 *   its first 48 bits, so from 0 to 2^48 - 1. The latest time it can hold is in the year 10889.
 *   Whatever finer fraction of a millisecond its maker may have put in the bits that follow the
 *   version is not read.
 *
 * It is a `bigint` because 60 bits are more than a `number` holds exactly. `undefined` for every
 * other version, version 2 among them, whose time RFC 9562 does not lay out, and for every other
 * variant.
 */
export function uuidTimestampField(uuid: Uuid): bigint | undefined {
  const first = uuid.slice(0, 8);
  const second = uuid.slice(9, 13);
  const third = uuid.slice(15, 18);
  switch (uuidVersion(uuid)) {
    case 1:
      return BigInt(`0x${third}${second}${first}`);
    case 6:
      return BigInt(`0x${first}${second}${third}`);
    case 7:
      return BigInt(`0x${first}${second}`);
    // No version, in a variant RFC 9562 does not define, and every version that holds no time.
    default:
      return undefined;
  }
}

/**
 * The time the UUID carries as milliseconds since 1970-01-01T00:00:00Z, leap seconds not
 * counted, which is what `new Date` takes. Present where {@link uuidTimestampField} is, and the
 * `epochMilliseconds` of {@link uuidTimestamp}. Exact for version 7. For versions 1 and 6 it is
 * the millisecond the time falls in, rounded towards the past, so a time before 1970 is negative
 * and never rounded up to the millisecond after it. Every value is from -12,219,292,800,000, the
 * start of 1582-10-15, to 2^48 - 1, so a `number` holds each exactly.
 */
export function uuidEpochMilliseconds(uuid: Uuid): number | undefined {
  const field = uuidTimestampField(uuid);
  return field === undefined ? undefined : milliseconds(field, uuidVersion(uuid) === 7);
}

/**
 * The time the UUID carries, present where {@link uuidTimestampField} is, and exact: to the 100
 * nanoseconds for versions 1 and 6, to the millisecond for version 7.
 *
 * The time is read as UTC. RFC 9562 lets a maker of version 1 that has no UTC use its local time
 * instead, so such a UUID's time is off by its maker's offset, which nothing in the UUID
 * records.
 */
export function uuidTimestamp(uuid: Uuid): UuidTimestamp | undefined {
  const field = uuidTimestampField(uuid);
  if (field === undefined) {
    return undefined;
  }
  const unix = uuidVersion(uuid) === 7;
  return Object.freeze({
    epochMilliseconds: milliseconds(field, unix),
    epochNanoseconds: unix
      ? field * NANOSECONDS_PER_MILLISECOND
      : field * NANOSECONDS_PER_INTERVAL - GREGORIAN_TO_UNIX_NANOSECONDS,
  });
}

/** The milliseconds since 1970 of a field that counts them (`unix`), or that counts from 1582. */
function milliseconds(field: bigint, unix: boolean): number {
  // The count is divided while it is not negative, before the epoch moves, so that the division
  // rounds towards the past on both sides of 1970.
  return unix
    ? Number(field)
    : Number(field / INTERVALS_PER_MILLISECOND) - GREGORIAN_TO_UNIX_MILLISECONDS;
}
