import { uuidVariant, versionField } from './fields.js';
import type { Uuid } from './uuid.js';

/**
 * What was wrong with a text refused as a UUID:
 *
 * - `LENGTH`: every character the text has, up to the 36th, is as the form requires, but there
 *   are fewer than 36 or more.
 * - `SEPARATOR`: a character other than a hyphen where a hyphen belongs, at index 8, 13, 18 or
 *   23. Every character before it is as the form requires.
 * - `DIGIT`: a character where a hexadecimal digit belongs that is not one of `0`-`9`, `a`-`f`
 *   or `A`-`F`. A hyphen out of place, and a digit of any other script, are refused as this.
 *   Every character before it is as the form requires.
 */
export type UuidSyntaxReason = 'LENGTH' | 'SEPARATOR' | 'DIGIT';

/** The units of the text a message quotes at most; past that, the length shows the fault. */
const QUOTED = 40;

/**
 * The option of a parser that refused a UUID, named as the option is, in the order a parser
 * judges them:
 *
 * - `VARIANTS`: `variants` is set, and the UUID's variant is not one it lists.
 * - `VERSIONS`: `versions` is set, and the UUID is not of the variant `IETF`, the only one in
 *   which a UUID has a version, or its version is not one `versions` lists.
 *
 * So a UUID of another variant than `IETF` is refused by `VARIANTS` where that option is set
 * and does not list its variant, and by `VERSIONS` otherwise; `uuidVersion` of the UUID refused
 * says which of the two refusals of `VERSIONS` it is.
 */
export type UuidConstraint = 'VARIANTS' | 'VERSIONS';

/**
 * Why and where a text is not a UUID's, as data: what `uuidRefusal` answers and a
 * {@link UuidSyntaxError} states.
 */
export interface UuidSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: UuidSyntaxReason;
  /**
   * The index, from 0, of the character refused: into the UTF-16 units of a string and into the
   * octets of an array, as that of a {@link UuidSyntaxError} is. Every reason states one.
   */
  readonly index: number;
}

/**
 * The option of a parser that refused the UUID a text names, as data: what a
 * {@link UuidConstraintError} states.
 */
export interface UuidConstraintRefusal {
  /** The first option, in the order a parser judges them, that refused the UUID. */
  readonly constraint: UuidConstraint;
  /** The UUID the text names. */
  readonly uuid: Uuid;
}

/**
 * Why a parser refused a text, as data: `'reason' in refusal` where the text is not a UUID's,
 * `'constraint' in refusal` where it is and an option refused the UUID.
 */
export type UuidRefusal = UuidSyntaxRefusal | UuidConstraintRefusal;

/**
 * Thrown by `parseUuid`, and by the `parse` of a parser made by `uuidParser`, when the text is
 * not a UUID's 36-character form, and by nothing else. {@link reason} and {@link index} say what
 * was wrong and where, and are the same in every port of this library. The message is for
 * reading and may change: it quotes at most the first 40 UTF-16 units of a string, or octets of
 * an array, an octet as the character of its value, and shows each one outside printable ASCII,
 * and `"` and `\`, as `\uXXXX`, so that no text can break, forge or reorder a line of a log.
 */
export class UuidSyntaxError extends SyntaxError {
  override readonly name = 'UuidSyntaxError';

  /** Why the text was refused. */
  readonly reason: UuidSyntaxReason;

  /**
   * The index, from 0, of the character refused: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of an array. Where the
   * {@link reason} is `LENGTH` it is of the 37th character where there are more than 36, and the
   * end of the text where there are fewer. Every character before it is ASCII, so the index is
   * the same counted in UTF-16 units, in code points or in UTF-8 octets. Every reason states
   * one.
   */
  readonly index: number;

  constructor(reason: UuidSyntaxReason, index: number, text: string | Uint8Array) {
    super(message(reason, index, text));
    this.reason = reason;
    this.index = index;
  }
}

/**
 * Thrown by the `parse` of a parser made by `uuidParser` when the text is a UUID and the
 * parser's options refuse it: another class than {@link UuidSyntaxError}, so that text not of
 * the form and a UUID outside the options are told apart. {@link constraint} names the option
 * and {@link uuid} is the UUID refused. The message is for reading and may change; it holds the
 * UUID's own text and nothing else of the text given.
 */
export class UuidConstraintError extends RangeError {
  override readonly name = 'UuidConstraintError';

  /** The first option, in the order a parser judges them, that refused the UUID. */
  readonly constraint: UuidConstraint;

  /** The UUID the text names. */
  readonly uuid: Uuid;

  constructor(constraint: UuidConstraint, uuid: Uuid) {
    super(`${uuid} ${found(constraint, uuid)}, which is not admitted`);
    this.constraint = constraint;
    this.uuid = uuid;
  }
}

function found(constraint: UuidConstraint, uuid: Uuid): string {
  const variant = uuidVariant(uuid);
  if (constraint === 'VARIANTS') {
    return `is of the variant ${variant}`;
  }
  return variant === 'IETF'
    ? `is version ${String(versionField(uuid))}`
    : `is of the variant ${variant} and has no version`;
}

function message(reason: UuidSyntaxReason, index: number, text: string | Uint8Array): string {
  const quoted = ` in "${quote(text)}"`;
  switch (reason) {
    case 'SEPARATOR':
      return `expected '-' at index ${String(index)}${quoted}`;
    case 'DIGIT':
      return `expected a hexadecimal digit at index ${String(index)}${quoted}`;
    case 'LENGTH':
      return typeof text === 'string'
        ? `expected 36 characters, found ${String(codePoints(text))}${quoted}`
        : `expected 36 octets, found ${String(text.length)}${quoted}`;
  }
}

/** The code points of the text, a surrogate that is no half of a pair counting as one. */
function codePoints(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
      }
    }
    count++;
  }
  return count;
}

/**
 * Escapes by UTF-16 unit and not by code point, so that a lone surrogate, and the half of a pair
 * the 40th unit cuts, are written as what they are. An octet is the character of its value, so
 * one beyond ASCII is written as itself and never as a character it may be part of.
 */
function quote(text: string | Uint8Array): string {
  const end = Math.min(text.length, QUOTED);
  let out = '';
  for (let i = 0; i < end; i++) {
    const unit = typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
    if (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c) {
      out += String.fromCharCode(unit);
    } else {
      out += `\\u${unit.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return end < text.length ? `${out}...` : out;
}
