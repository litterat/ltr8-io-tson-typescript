/**
 * The I-Regexp engine's own error type.
 *
 * This extends `Error` rather than `TsonError`, deliberately, and it is not a gap to be closed
 * later. `regex/` is a leaf: an `import-x/no-restricted-paths` zone forbids it reaching anything
 * outside itself, `core/` included, because the engine names no TSON type and could reasonably
 * ship as its own package. An error class living in `core/` and thrown from here would violate
 * that zone. The reference implementation makes the same call: its syntax exception extends
 * `RuntimeException`, not any TSON base.
 *
 * The consequence is worth stating rather than discovering: `instanceof TsonError` does **not**
 * catch this. The schema layer that compiles a pattern is what wraps it — a bad pattern in a
 * schema surfaces to a caller as a `TsonSchemaValidationError`, never as this type.
 */

/** The code points of the pattern a message shows at most. */
const EXCERPT = 64;

/**
 * Thrown by `parseRegex` when a pattern is not an I-Regexp: outside the grammar RFC 9485 defines,
 * or within it and compiling to more than the expansion limit allows or nesting groups deeper
 * than the nesting limit. `Regex.matches` never throws it.
 *
 * `message` is {@link description}, then the position and the pattern, as in
 * `'\d' is not a valid I-Regexp escape (at position 0 in "\d{4}")`. It can be logged whatever the
 * pattern: a pattern longer than 64 code points is shown as the 64 around the position refused,
 * each end cut off marked `...`, and a code point that could break, forge or reorder a line of a
 * log is shown as `\uXXXX` ({@link showCodePoints}). The message is for reading; {@link pattern}
 * is the pattern exactly as passed.
 */
export class TsonRegexSyntaxError extends Error {
  override readonly name = 'TsonRegexSyntaxError';

  /**
   * Why the pattern was refused, without its position or the pattern, for a caller that words its
   * own message. A fragment of the pattern it quotes is shown as `message` shows the pattern.
   */
  readonly description: string;

  /** The pattern refused, exactly as passed. */
  readonly pattern: string;

  /**
   * The index, counted in **code points** from 0, of the first code point of the construct
   * refused: the `\` of an escape, the `[` of a class, the `(` of a group, the first character of
   * a class range, the quantifier of a piece, or the character the grammar admits nowhere. A
   * construct cut short by the end of the pattern is reported at its start, never at the end.
   *
   * Code points, not UTF-16 units: a pattern containing an astral character would otherwise
   * report a position that does not correspond to any character a reader can count to.
   */
  readonly position: number;

  constructor(description: string, pattern: string, position: number) {
    super(`${description} (at position ${String(position)} in "${excerpt(pattern, position)}")`);
    // Restores the prototype chain across the ES5 target that `extends Error` otherwise breaks,
    // so `instanceof` holds for this class and for any subclass.
    Object.setPrototypeOf(this, new.target.prototype);
    this.description = description;
    this.pattern = pattern;
    this.position = position;
  }
}

/**
 * `text` with each code point that could break, forge or reorder a line of a log shown as
 * `\uXXXX`, its code in four hexadecimal digits: a control character (U+0000 to U+001F and U+007F
 * to U+009F), a line or paragraph separator (U+2028, U+2029), a bidirectional control and a lone
 * surrogate. Whatever a description or a message quotes of a pattern goes through here.
 */
export function showCodePoints(text: string): string {
  let out = '';
  for (let i = 0; i < text.length;) {
    const codePoint = text.codePointAt(i) ?? 0;
    out += shown(codePoint);
    i += codePoint > 0xffff ? 2 : 1;
  }
  return out;
}

function shown(codePoint: number): string {
  if (
    codePoint < 0x20 ||
    (codePoint >= 0x7f && codePoint <= 0x9f) ||
    codePoint === 0x2028 ||
    codePoint === 0x2029 ||
    isBidiControl(codePoint) ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  ) {
    return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return String.fromCodePoint(codePoint);
}

/**
 * Whether `codePoint` has Unicode's Bidi_Control property. Each such code point is invisible and
 * changes the order in which a terminal or a log viewer displays the text about it, the rest of
 * the message included.
 */
function isBidiControl(codePoint: number): boolean {
  return (
    codePoint === 0x061c ||
    codePoint === 0x200e ||
    codePoint === 0x200f ||
    (codePoint >= 0x202a && codePoint <= 0x202e) ||
    (codePoint >= 0x2066 && codePoint <= 0x2069)
  );
}

/**
 * The pattern as a message shows it: whole when it is at most {@link EXCERPT} code points, and
 * otherwise the {@link EXCERPT} about `position`, a cut end marked `...`. It walks the pattern by
 * code point without copying it, so a refusal costs no more memory for a longer pattern.
 */
function excerpt(pattern: string, position: number): string {
  let length = 0;
  for (let i = 0; i < pattern.length; i += unitsAt(pattern, i)) length++;

  let from = 0;
  let to = length;
  if (length > EXCERPT) {
    from = Math.max(0, Math.min(position - EXCERPT / 2, length - EXCERPT));
    to = from + EXCERPT;
  }

  let offset = 0;
  for (let skipped = 0; skipped < from; skipped++) offset += unitsAt(pattern, offset);

  let out = from > 0 ? '...' : '';
  for (let i = from; i < to; i++) {
    const codePoint = pattern.codePointAt(offset) ?? 0;
    out += shown(codePoint);
    offset += codePoint > 0xffff ? 2 : 1;
  }
  return to < length ? `${out}...` : out;
}

/** The UTF-16 units of the code point at `index`: two for a surrogate pair, otherwise one. */
function unitsAt(text: string, index: number): number {
  return (text.codePointAt(index) ?? 0) > 0xffff ? 2 : 1;
}
