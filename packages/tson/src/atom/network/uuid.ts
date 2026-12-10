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
 * **`version` is the version field, whatever the variant** ([TSON-SCHEMA] §5.5: "a UUID whose RFC
 * 9562 version field equals it"). The four bits are compared as they are, so a UUID of a variant
 * RFC 9562 does not define, in which they are no version and the library answers none, is
 * admitted where they equal it. The field is read here, from the seventh octet.
 *
 * **The host value is {@link Uuid}'s 16 bytes**, so every 128-bit value round-trips, and the text
 * written is always lower case, whichever case was read.
 */

import { TsonAtomParseError, TsonAtomValidationError } from '../../core/errors.js';
import type { UuidType } from '../../schema/meta/atoms-text.js';
import {
  parseUuid,
  uuidFromBytes,
  UuidSyntaxError,
  uuidToBytes,
  type Uuid as UuidText,
} from '../../uuid/index.js';
import type { Uuid } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';

/**
 * Where the text stopped being a UUID's. The index is of a character every one before which is
 * ASCII, so it is the same counted in code points, as every position this processor reports is.
 */
function fault(refusal: UuidSyntaxError): string {
  switch (refusal.reason) {
    case 'SEPARATOR':
      return `a hyphen belongs at index ${String(refusal.index)}`;
    case 'DIGIT':
      return `a hexadecimal digit belongs at index ${String(refusal.index)}`;
    case 'LENGTH':
      return 'it is not 36 characters long';
  }
}

/** The high four bits of the seventh octet: the first digit of the third group of the text. */
function versionField(bytes: Uint8Array): number {
  return (bytes[6] ?? 0) >> 4;
}

function parse(typeRef: string, text: string): UuidText {
  try {
    return parseUuid(text);
  } catch (e) {
    if (!(e instanceof UuidSyntaxError)) throw e;
    throw new TsonAtomParseError(
      typeRef,
      `'${text}' is not a valid UUID -- expected RFC 9562's 8-4-4-4-12 hex-and-hyphen form (§5.5): ${fault(e)}`,
      'a UUID',
    );
  }
}

/**
 * Builds the `AtomType` for one fully-parameterised `uuid_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'uuid'` for §5.5's unconstrained `uuid => !uuid_type {}`.
 *
 * `write` throws a `RangeError` for a host value whose `bytes` are not 16: there is no UUID to
 * write, and text made from them would not read back.
 */
export function createUuidParser(typeRef: string, constraints: UuidType): AtomType<Uuid> {
  function read(token: AtomToken): Uuid {
    const text = token.text;
    const bytes = uuidToBytes(parse(typeRef, text));
    if (constraints.version !== undefined) {
      const version = versionField(bytes);
      if (BigInt(version) !== constraints.version) {
        throw new TsonAtomValidationError(
          typeRef,
          `'${text}' is version ${String(version)}, expected version ${constraints.version.toString()}`,
          `version ${constraints.version.toString()}`,
        );
      }
    }
    return { bytes };
  }

  function write(value: Uuid): string {
    return uuidFromBytes(value.bytes);
  }

  return { read, write };
}
