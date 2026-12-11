import {
  UuidConstraintError,
  UuidSyntaxError,
  type UuidConstraint,
  type UuidRefusal,
  type UuidSyntaxReason,
  type UuidSyntaxRefusal,
} from './errors.js';
import { uuidVariant, uuidVersion, type UuidVariant } from './fields.js';
import { minted, type Uuid } from './uuid.js';

/**
 * The options of a parser. Each is unset until given, and a list given is the set of what it
 * holds, in any order and any number of times: never a way of saying the option is unset. Each
 * list admits what it holds, so an empty one admits no UUID and makes no parser. The lists are
 * copied when the parser is made, so changing one later changes nothing.
 */
export interface UuidParserOptions {
  /** The variants admitted. Unset, every variant is admitted. */
  readonly variants?: readonly UuidVariant[];
  /**
   * The versions admitted, each a whole number from 0 to 15. Unset, every version is admitted.
   * Set, only the variant `IETF` is admitted, the only one in which a UUID has a version,
   * whatever else `variants` holds.
   */
  readonly versions?: readonly number[];
}

/** An option of a parser, named as the options object spells it. */
export type UuidOption = 'variants' | 'versions';

/**
 * What is wrong with options no parser can be made with:
 *
 * - `EMPTY`: the option is set to an empty list, which admits no UUID.
 * - `OUT_OF_RANGE`: the entry of `versions` at {@link UuidOptionViolation.index} is not one a
 *   UUID can have: a whole number from 0 to 15.
 * - `CONFLICT`: the option and {@link UuidOptionViolation.other} admit no UUID between them:
 *   `versions` is set while `variants` is set without `IETF`, the only variant in which a UUID
 *   has a version.
 */
export type UuidOptionRule = 'EMPTY' | 'OUT_OF_RANGE' | 'CONFLICT';

/** One reason options make no parser, as frozen plain data. */
export interface UuidOptionViolation {
  /** What is wrong. */
  readonly rule: UuidOptionRule;
  /** The option at fault. */
  readonly option: UuidOption;
  /** For `CONFLICT`: the option it admits no UUID with. Absent otherwise. */
  readonly other?: UuidOption;
  /** For `OUT_OF_RANGE`: the index in the list of the entry at fault. Absent otherwise. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

/**
 * Reads a UUID as `parseUuid` does, from a string or from the octets of its text, and judges it
 * against its options, in the order `UuidConstraint` lists: `variants`, then `versions`. It is
 * frozen, and each function may be taken from it and called alone.
 */
export interface UuidParser {
  /**
   * The UUID the text names, if the options admit it.
   *
   * @throws UuidSyntaxError if the text is not a UUID's 36-character form
   * @throws UuidConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => Uuid;
  /**
   * The UUID the text names, or `undefined` where it is not one or an option refuses it. It
   * throws nothing: a value that is neither a string nor a `Uint8Array` is no UUID's text.
   */
  readonly tryParse: (text: string | Uint8Array) => Uuid | undefined;
  /** Whether `parse` would return a UUID. It throws nothing. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or `undefined` where it
   * would return a UUID: where the text is not a UUID's, the reason and the index a
   * `UuidSyntaxError` states, and where it is and an option refuses the UUID, the constraint and
   * the UUID a `UuidConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => UuidRefusal | undefined;
  /** The first option the UUID breaks, or `undefined` where every one admits it. */
  readonly violation: (uuid: Uuid) => UuidConstraint | undefined;
  /**
   * The options as the parser holds them: each list as given, an unset one empty, which is
   * unambiguous since no parser holds an empty list. Frozen.
   */
  readonly options: Readonly<Required<UuidParserOptions>>;
}

const LENGTH = 36;
const EMPTY: readonly never[] = Object.freeze([]);
const HYPHEN = 0x2d;
const VERSIONS = 16;

/** Each variant once: the type refuses a table that lacks one or names another. */
const VARIANTS: Readonly<Record<UuidVariant, true>> = {
  NCS_COMPATIBLE: true,
  IETF: true,
  MICROSOFT_COMPATIBLE: true,
  RESERVED_FUTURE: true,
};

/**
 * Reads a UUID from its text: exactly 36 characters, groups of 8, 4, 4, 4 and 12 hexadecimal
 * digits separated by single hyphens. A digit is `0` to `9`, `a` to `f` or `A` to `F`, and the
 * cases may be mixed. Nothing else is accepted: no braces, no `urn:uuid:` prefix, no form
 * without hyphens, no space before or after, and no digit of another script.
 *
 * The text is a string, or a `Uint8Array` of its octets as ASCII or UTF-8, which is read in
 * place and not kept: no string is made of octets that are refused. Each octet is judged as it
 * stands, so one beyond ASCII is never a digit nor a hyphen, and octets that are no UTF-8 are
 * refused as any other text is. The octets of a text are refused exactly where the text is,
 * for the same reason and at the same index, since every character before a refusal is ASCII.
 * A range of a larger array is read as `octets.subarray(from, to)`, a view and no copy, and a
 * refusal's index is then into that view.
 *
 * @returns the UUID the text names, which is the text in lower case
 * @throws UuidSyntaxError if the text is not in that form, naming the first character that is
 *   out of place, or the length where every character up to the 36th is as the form requires
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseUuid(text: string | Uint8Array): Uuid {
  const refusal = uuidRefusal(text);
  if (refusal !== undefined) {
    throw new UuidSyntaxError(refusal.reason, refusal.index, text);
  }
  return lowerCase(text);
}

/**
 * The UUID the text names, or `undefined` where {@link parseUuid} would refuse it. It throws
 * nothing: a value that is neither a string nor a `Uint8Array` is no UUID's text.
 */
export function tryParseUuid(text: string | Uint8Array): Uuid | undefined {
  return isValidUuid(text) ? lowerCase(text) : undefined;
}

/** Whether {@link parseUuid} would return a UUID. It throws nothing. */
export function isValidUuid(text: string | Uint8Array): boolean {
  return isText(text) && faultIndex(text) === undefined;
}

/**
 * Why and where {@link parseUuid} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a UUID. The answer is frozen, and is what the
 * `UuidSyntaxError` of {@link parseUuid} states: the same reason and the same index, which
 * counts the UTF-16 units of a string and the octets of an array.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function uuidRefusal(text: string | Uint8Array): UuidSyntaxRefusal | undefined {
  if (!isText(text)) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  const index = faultIndex(text);
  return index === undefined ? undefined : Object.freeze({ reason: reasonAt(index, text), index });
}

/** Judged as `unknown`: a caller without types can pass anything. */
function isText(text: unknown): text is string | Uint8Array {
  return typeof text === 'string' || text instanceof Uint8Array;
}

/** The UUID of a text every character of which is in place: the text in lower case. */
function lowerCase(text: string | Uint8Array): Uuid {
  return minted((typeof text === 'string' ? text : String.fromCharCode(...text)).toLowerCase());
}

/**
 * The index a refusal of `text` states, and `undefined` where the text is a UUID's: of the
 * first character out of place, and, where only the length is wrong, of the 37th character
 * where there are more and the end of the text where there are fewer.
 */
function faultIndex(text: string | Uint8Array): number | undefined {
  const end = Math.min(text.length, LENGTH);
  // Each character is judged before the length, so that the refusal names the same index in
  // every port, whose strings count a character outside ASCII in units of their own, and the
  // same index over a text's octets.
  for (let i = 0; i < end; i++) {
    const unit = typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
    if (isSeparatorPlace(i) ? unit !== HYPHEN : !isHexDigit(unit)) {
      return i;
    }
  }
  return text.length === LENGTH ? undefined : end;
}

/** The reason for a refusal at `index`: a character within the first 36 is judged before the length. */
function reasonAt(index: number, text: string | Uint8Array): UuidSyntaxReason {
  if (index === Math.min(text.length, LENGTH)) {
    return 'LENGTH';
  }
  return isSeparatorPlace(index) ? 'SEPARATOR' : 'DIGIT';
}

function isSeparatorPlace(index: number): boolean {
  return index === 8 || index === 13 || index === 18 || index === 23;
}

/** By unit and not by the host's own conversion, which takes the digits of every script. */
function isHexDigit(unit: number): boolean {
  return (
    (unit >= 0x30 && unit <= 0x39) ||
    (unit >= 0x61 && unit <= 0x66) ||
    (unit >= 0x41 && unit <= 0x46)
  );
}

/**
 * Judges options without making a parser: every violation, in this order. First `variants`, and
 * then `versions`, set to an empty list, as `EMPTY`. Then each entry of `versions` that is not a
 * whole number from 0 to 15, in the order given, as `OUT_OF_RANGE` with its index. Then
 * `versions` set while `variants` is set without `IETF`, as `CONFLICT` with `variants`. Options a
 * parser can be made with answer an empty list. The list and each violation are frozen.
 *
 * @throws TypeError if `options` is not an object, an option is not an array, `variants` holds
 *   a value that is not one of the four variants, or `versions` holds a value that is not a
 *   number
 */
export function uuidOptionViolations(
  options: UuidParserOptions = {},
): readonly UuidOptionViolation[] {
  return violationsOf(resolved(options));
}

/**
 * Makes a parser that admits only the variants and versions given. With no option set it admits
 * every UUID, and its `parse`, `tryParse` and `isValid` answer as {@link parseUuid},
 * {@link tryParseUuid} and {@link isValidUuid} do.
 *
 * A UUID is judged in the order `UuidConstraint` lists, and a refusal names the option that
 * refused it. Its variant must be one of `variants` where that is set. Then, where `versions`
 * is set, its variant must be `IETF` and its version one of `versions`. So `versions` refuses a
 * UUID of any other variant whether or not `variants` is set, the all-zero and the all-one
 * UUIDs among them.
 *
 * @throws RangeError for options no parser can be made with, at the first violation
 *   {@link uuidOptionViolations} lists
 * @throws TypeError as {@link uuidOptionViolations} does
 */
export function uuidParser(options: UuidParserOptions = {}): UuidParser {
  const held = resolved(options);
  const [first] = violationsOf(held);
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const { variants, versions } = held;

  function violation(uuid: Uuid): UuidConstraint | undefined {
    if (variants !== undefined && !variants.includes(uuidVariant(uuid))) {
      return 'VARIANTS';
    }
    if (versions !== undefined) {
      const version = uuidVersion(uuid);
      if (version === undefined || !versions.includes(version)) {
        return 'VERSIONS';
      }
    }
    return undefined;
  }

  function parse(text: string | Uint8Array): Uuid {
    const uuid = parseUuid(text);
    const broken = violation(uuid);
    if (broken !== undefined) {
      throw new UuidConstraintError(broken, uuid);
    }
    return uuid;
  }

  function tryParse(text: string | Uint8Array): Uuid | undefined {
    const uuid = tryParseUuid(text);
    return uuid !== undefined && violation(uuid) === undefined ? uuid : undefined;
  }

  function isValid(text: string | Uint8Array): boolean {
    return tryParse(text) !== undefined;
  }

  function refusal(text: string | Uint8Array): UuidRefusal | undefined {
    const syntax = uuidRefusal(text);
    if (syntax !== undefined) {
      return syntax;
    }
    const uuid = lowerCase(text);
    const broken = violation(uuid);
    return broken === undefined ? undefined : Object.freeze({ constraint: broken, uuid });
  }

  return Object.freeze({
    parse,
    tryParse,
    isValid,
    refusal,
    violation,
    options: Object.freeze({ variants: variants ?? EMPTY, versions: versions ?? EMPTY }),
  });
}

/** The options as a parser holds them, each list set a frozen copy, or a `TypeError`. */
function resolved(options: UuidParserOptions): Readonly<UuidParserOptions> {
  // A caller without types can pass anything: `null` is an object to `typeof`.
  if (typeof options !== 'object' || (options as unknown) === null) {
    throw new TypeError('options must be an object');
  }
  const variants = copied<UuidVariant>(options.variants, 'variants');
  if (
    variants !== undefined &&
    !variants.every((variant) => typeof variant === 'string' && Object.hasOwn(VARIANTS, variant))
  ) {
    throw new TypeError('variants must hold only variants of a UUID');
  }
  const versions = copied<number>(options.versions, 'versions');
  if (versions !== undefined && !versions.every((version) => typeof version === 'number')) {
    throw new TypeError('versions must hold only numbers');
  }
  return Object.freeze({
    ...(variants === undefined ? {} : { variants }),
    ...(versions === undefined ? {} : { versions }),
  });
}

function copied<T>(list: readonly T[] | undefined, option: string): readonly T[] | undefined {
  // Judged as `unknown`, so that the list keeps its element type once it is known to be one.
  const given: unknown = list;
  if (given === undefined) {
    return undefined;
  }
  if (!Array.isArray(given)) {
    throw new TypeError(`${option} must be an array`);
  }
  return Object.freeze([...(given as readonly T[])]);
}

function violationsOf(options: Readonly<UuidParserOptions>): readonly UuidOptionViolation[] {
  const { variants, versions } = options;
  const violations: UuidOptionViolation[] = [];
  const admitsNothing = (option: UuidOption): UuidOptionViolation =>
    Object.freeze({
      rule: 'EMPTY',
      option,
      message: `${option} is empty, so the parser would admit nothing`,
    });
  if (variants?.length === 0) {
    violations.push(admitsNothing('variants'));
  }
  if (versions?.length === 0) {
    violations.push(admitsNothing('versions'));
  }
  (versions ?? []).forEach((value, index) => {
    if (!(Number.isInteger(value) && value >= 0 && value < VERSIONS)) {
      violations.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option: 'versions',
          index,
          // A number is written in ASCII, so the message is safe to log.
          message: `versions holds ${String(value)}, outside 0-15, the versions a UUID can have`,
        }),
      );
    }
  });
  if (
    versions !== undefined &&
    versions.length > 0 &&
    variants !== undefined &&
    variants.length > 0 &&
    !variants.includes('IETF')
  ) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'versions',
        other: 'variants',
        // Every part is a variant's own name, so the message is safe to log.
        message:
          `versions is set and variants [${variants.join(', ')}] does not hold IETF, the only ` +
          'variant in which a UUID has a version, so the parser would admit nothing',
      }),
    );
  }
  return Object.freeze(violations);
}
