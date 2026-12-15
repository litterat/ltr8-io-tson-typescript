/**
 * Parses and validates against the `net.uuid_type` constructor (§5.5's `!uuid` atom, RFC 9562).
 * A pure format check (§5.2: "the remaining atoms are pure format checks") unless `version` is
 * set, which no built-in instance does: `uuid => !uuid_type {}` is unconstrained.
 *
 * **The text is the UUID library's to judge** (`uuid/index.ts`): RFC 9562's 36 characters, groups
 * of 8, 4, 4, 4 and 12 hexadecimal digits in either case, and nothing else. A group a digit short
 * is a parse failure, never 16 bytes built from the wrong digit boundaries. The library says
 * which character was out of place, and the error here repeats it.
 *
 * **`version` admits a UUID of RFC 9562's variant whose version it is** ([TSON-SCHEMA] §5.5: "a
 * UUID whose RFC 9562 version field equals it"). The field is a version only in the variant the
 * RFC defines; in each other variant the same four bits belong to a layout it does not define.
 * §5.5 does not say whether the variant is part of the test, and the reading here is that it is:
 * the facet is the library's parser of that one version, which refuses a UUID of any other
 * variant, the all-zero and the all-one UUIDs among them, as having no version. The literal
 * reading compares four bits that are no version, and so admits under `version: 7` a value the
 * facet exists to refuse.
 *
 * **A `version` no UUID can have never reaches here.** The field is four bits, and §7.4's coherence
 * check refuses a body whose `version` lies outside 0 to 15 when its schema loads
 * (`compiler/atomChecks.ts`), so the library refusing to make a parser of one is an invariant
 * broken, a `TsonInternalError`, and never a diagnostic of the data.
 *
 * **The host value is {@link Uuid}'s 16 bytes**, so every 128-bit value round-trips, and the text
 * written is always lower case, whichever case was read.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import type { UuidType } from '../../schema/meta/atoms-text.js';
import {
  tryParseUuid,
  uuidFromBytes,
  uuidParser,
  uuidRefusal,
  uuidToBytes,
  uuidVersion,
  type Uuid as UuidText,
  type UuidSyntaxRefusal,
} from '../../uuid/index.js';
import type { Uuid } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { coherent } from '../temporal/facets.js';
import { quote } from '../../unicode-units/index.js';

/**
 * Where the text stopped being a UUID's. The index is of a character every one before which is
 * ASCII, so it is the same counted in code points, as every position this processor reports is.
 */
function fault(refusal: UuidSyntaxRefusal): string {
  switch (refusal.reason) {
    case 'SEPARATOR':
      return `a hyphen belongs at index ${String(refusal.index)}`;
    case 'DIGIT':
      return `a hexadecimal digit belongs at index ${String(refusal.index)}`;
    case 'LENGTH':
      return 'it is not 36 characters long';
  }
}

function parse(typeRef: string, text: string): UuidText {
  const uuid = tryParseUuid(text);
  if (uuid !== undefined) return uuid;
  // The library is asked why only once it has refused, and makes no error of its own.
  const refused = uuidRefusal(text);
  if (refused === undefined) {
    throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
  }
  throw new TsonAtomParseError(
    typeRef,
    `${quote(text)} is not a valid UUID -- expected RFC 9562's 8-4-4-4-12 hex-and-hyphen form (§5.5): ${fault(refused)}`,
    'a UUID',
  );
}

/** Why a UUID is not of the version expected: it has another, or its variant gives it none. */
function mismatch(
  typeRef: string,
  text: string,
  uuid: UuidText,
  expected: bigint,
): TsonAtomValidationError {
  const found = uuidVersion(uuid);
  const why =
    found === undefined
      ? "is not of RFC 9562's variant and has no version"
      : `is version ${String(found)}`;
  return new TsonAtomValidationError(
    typeRef,
    `${quote(text)} ${why}, expected version ${expected.toString()}`,
    `version ${expected.toString()}`,
  );
}

/**
 * Builds the `AtomType` for one fully-parameterised `uuid_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'uuid'` for §5.5's unconstrained `uuid => !uuid_type {}`.
 *
 * `write` throws a `RangeError` for a host value whose `bytes` are not 16: there is no UUID to
 * write, and text made from them would not read back.
 *
 * @throws TsonInternalError if `version` lies outside 0 to 15, which the coherence check refuses
 */
export function createUuidParser(typeRef: string, constraints: UuidType): AtomType<Uuid> {
  const expected = constraints.version;
  // The library's parser of the one version: the version as a number is a whole number outside
  // 0 to 15 wherever the bigint is, so the library refuses each that the coherence check does.
  const admitting =
    expected === undefined
      ? undefined
      : coherent(typeRef, () => uuidParser({ versions: [Number(expected)] }));

  function read(token: AtomToken): Uuid {
    const text = token.text;
    const uuid = parse(typeRef, text);
    if (expected !== undefined && admitting?.violation(uuid) !== undefined) {
      throw mismatch(typeRef, text, uuid, expected);
    }
    return { bytes: uuidToBytes(uuid) };
  }

  function write(value: Uuid): string {
    return uuidFromBytes(value.bytes);
  }

  return { read, write };
}
