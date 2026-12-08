import { TsonRegexSyntaxError, showCodePoints } from './errors.js';
import { type RegexCategory, isRegexCategory } from './regexCategory.js';

/**
 * The abstract syntax tree of a parsed I-Regexp pattern (RFC 9485), mirroring the RFC's own
 * grammar productions. Produced by {@link parseIRegex}; nodes are pure, immutable values with no
 * matching behaviour of their own — `nfa.ts` compiles them and `pike.ts` runs the result,
 * `disjoint.ts` decides emptiness over a product of them.
 *
 * I-Regexp has no anchors (`^`/`$` are ordinary literal characters, never assertions), no
 * capture, and no back-references — so there is no anchor, capture-group, or back-reference
 * node.
 *
 * A `position` is the code-point index in the pattern of the construct's first code point, held
 * so that `nfa.ts` can refuse the expansion limit at the construct that crosses it.
 */
export type RegexNode =
  Alternation | Sequence | Repeat | Group | AnyChar | Literal | CharClass | CategoryEscape;

/**
 * `a|b|c` — two or more alternative branches; a single branch is never wrapped in one. `bars`
 * holds the position of the `|` after each branch but the last.
 */
export interface Alternation {
  readonly kind: 'alternation';
  readonly alternatives: readonly RegexNode[];
  readonly bars: readonly number[];
}

/** A concatenation of pieces (a `branch`); an empty sequence matches the empty string. */
export interface Sequence {
  readonly kind: 'sequence';
  readonly pieces: readonly RegexNode[];
}

/**
 * A quantified atom (a `piece`). `min` is the lower bound; an absent `max` means unbounded.
 * `*` is `(0, ∞)`, `+` is `(1, ∞)`, `?` is `(0, 1)`, `{n}` is `(n, n)`, `{n,}` is `(n, ∞)`,
 * `{n,m}` is `(n, m)`. `position` is the quantifier's.
 */
export interface Repeat {
  readonly kind: 'repeat';
  readonly atom: RegexNode;
  readonly min: number;
  readonly max?: number;
  readonly position: number;
}

/** A parenthesised sub-expression `( ... )` — grouping only; I-Regexp has no capture. */
export interface Group {
  readonly kind: 'group';
  readonly body: RegexNode;
}

/** `.` — matches any single character except line feed (U+000A) and carriage return (U+000D). */
export interface AnyChar {
  readonly kind: 'any-char';
  readonly position: number;
}

/** A single literal code point — a `NormalChar` or a `SingleCharEsc`. Also a {@link ClassMember}. */
export interface Literal {
  readonly kind: 'literal';
  readonly codePoint: number;
  readonly position: number;
}

/** `[...]` / `[^...]` — a character class, optionally negated, over one or more members. */
export interface CharClass {
  readonly kind: 'char-class';
  readonly negated: boolean;
  readonly members: readonly ClassMember[];
  readonly position: number;
}

/**
 * `\p{Cat}` / `\P{Cat}` — a Unicode general-category class (`complement` for `\P`). A name the
 * grammar does not admit is refused at parse time, never carried into this node. Also a
 * {@link ClassMember}.
 */
export interface CategoryEscape {
  readonly kind: 'category-escape';
  readonly category: RegexCategory;
  readonly complement: boolean;
  readonly position: number;
}

/** `a-z` inside a class — an inclusive code-point range, `low <= high`. Member-only: never a bare atom. */
export interface ClassRange {
  readonly kind: 'class-range';
  readonly low: number;
  readonly high: number;
}

/** A member of a {@link CharClass}: a single {@link Literal}, a {@link ClassRange}, or a {@link CategoryEscape}. */
export type ClassMember = Literal | ClassRange | CategoryEscape;

/** The deepest nesting of groups admitted. */
export const MAX_NESTING = 1000;

/** The code points of an unknown category's name that its description quotes. */
const CATEGORY_NAME_SHOWN = 16;

/**
 * Splits `text` into an array of code points, iterating by code point rather than UTF-16 unit —
 * the string iterator protocol already does this, so a surrogate pair reads as one entry and a
 * lone surrogate as itself. I-Regexp is code-point addressed throughout (RFC 9485 §3), so a
 * supplementary-plane character — an emoji, for instance — is always a single atom, never two.
 */
export function toCodePoints(text: string): readonly number[] {
  const points: number[] = [];
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    // The string iterator never yields an empty string, so `codePointAt(0)` is always defined;
    // the check is stated rather than asserted away, matching this module's cursor functions.
    if (codePoint === undefined) {
      throw new RangeError('string iteration yielded an empty string');
    }
    points.push(codePoint);
  }
  return points;
}

/**
 * `i-regexp = branch *( "|" branch )` and `branch = *piece`, as far as they are read: the whole
 * pattern's, or a group's, opened at `start`.
 */
interface Level {
  readonly start: number;
  readonly branches: RegexNode[];
  readonly bars: number[];
  pieces: RegexNode[];
}

/** A parsed quantifier's bounds; an absent `max` means unbounded. */
interface Quant {
  readonly min: number;
  readonly max?: number;
}

/**
 * Parses `pattern` as I-Regexp (RFC 9485 §3), returning its {@link RegexNode} AST.
 *
 * Code-point addressed (a surrogate pair is a single atom), so supplementary-plane characters
 * parse. The grammar itself is the subset gate: anything the productions don't admit —
 * `\d`/`\w`/`\s`, character-class subtraction, capture/back-references, lookaround, Unicode
 * blocks, non-greedy quantifiers — is a {@link TsonRegexSyntaxError}, no separate rejection pass
 * needed. Each refusal is reported at the first code point of the construct refused, which is why
 * a production records where it starts before it advances. A fragment of the pattern a
 * description quotes is shown as {@link showCodePoints} makes it.
 *
 * The groups open are kept on a stack of their own rather than the call stack, so that a parse
 * takes the same call stack however deeply the pattern nests; {@link MAX_NESTING} bounds that
 * stack and the tree's depth.
 *
 * The ABNF productions quoted on the functions below are from section 3 of RFC 9485, and carry
 * its terms:
 *
 * Copyright (c) 2023 IETF Trust and the persons identified as authors of the code. All rights
 * reserved.
 *
 * Redistribution and use in source and binary forms, with or without modification, is permitted
 * pursuant to, and subject to the license terms contained in, the Revised BSD License set forth
 * in Section 4.c of the IETF Trust's Legal Provisions Relating to IETF Documents
 * (https://trustee.ietf.org/license-info).
 *
 * @throws TsonRegexSyntaxError if `pattern` is not valid I-Regexp, or nests groups deeper than
 *   {@link MAX_NESTING}; `position` is a code-point index into `pattern`.
 */
export function parseIRegex(pattern: string): RegexNode {
  const cp = toCodePoints(pattern);
  let pos = 0;

  // ── Cursor ─────────────────────────────────────────────────────────────

  function atEnd(): boolean {
    return pos >= cp.length;
  }

  /** The code point at the cursor, or -1 at the end, which no production admits. */
  function current(): number {
    return cp[pos] ?? -1;
  }

  function peekAt(index: number): number {
    return cp[index] ?? -1;
  }

  function advance(): void {
    pos += 1;
  }

  /** Consumes `ch`, or refuses the construct begun at `start` that needed it. */
  function expect(ch: number, start: number): void {
    if (current() !== ch) {
      throw error(`expected '${display(ch)}'`, start);
    }
    pos += 1;
  }

  function error(description: string, at = pos): TsonRegexSyntaxError {
    return new TsonRegexSyntaxError(description, pattern, at);
  }

  function display(codePoint: number): string {
    return showCodePoints(String.fromCodePoint(codePoint));
  }

  /** The pattern's code points `[from, to)` as text. */
  function text(from: number, to: number): string {
    let out = '';
    for (let i = from; i < to; i++) out += String.fromCodePoint(peekAt(i));
    return out;
  }

  // ── Grammar productions ───────────────────────────────────────────────

  function openLevel(start: number): Level {
    return { start, branches: [], bars: [], pieces: [] };
  }

  function branchOf(pieces: readonly RegexNode[]): RegexNode {
    const only = pieces[0];
    return pieces.length === 1 && only !== undefined ? only : { kind: 'sequence', pieces };
  }

  function closeLevel(level: Level): RegexNode {
    level.branches.push(branchOf(level.pieces));
    const only = level.branches[0];
    return level.branches.length === 1 && only !== undefined
      ? only
      : { kind: 'alternation', alternatives: level.branches, bars: level.bars };
  }

  /** `i-regexp` to end of input, with the `"(" i-regexp ")"` of each group. */
  function iRegexp(): RegexNode {
    const open: Level[] = [];
    let level = openLevel(-1);
    while (!atEnd()) {
      const c = current();
      if (c === 0x7c /* | */) {
        level.branches.push(branchOf(level.pieces));
        level.bars.push(pos);
        level.pieces = [];
        advance();
      } else if (c === 0x29 /* ) */) {
        const outer = open.pop();
        if (outer === undefined) {
          throw error("unexpected ')'");
        }
        advance();
        const group: Group = { kind: 'group', body: closeLevel(level) };
        level = outer;
        level.pieces.push(piece(group));
      } else if (c === 0x28 /* ( */) {
        if (open.length === MAX_NESTING) {
          throw error('groups are nested too deeply');
        }
        open.push(level);
        level = openLevel(pos);
        advance();
      } else {
        level.pieces.push(piece(atom()));
      }
    }
    if (open.length > 0) {
      throw error("expected ')'", level.start);
    }
    return closeLevel(level);
  }

  /** `piece = atom [ quantifier ]`, the atom read. */
  function piece(atomNode: RegexNode): RegexNode {
    const start = pos;
    const q = quantifier();
    if (q === undefined) return atomNode;
    return q.max === undefined
      ? { kind: 'repeat', atom: atomNode, min: q.min, position: start }
      : { kind: 'repeat', atom: atomNode, min: q.min, max: q.max, position: start };
  }

  /** `atom = NormalChar / charClass`; a group is read by {@link iRegexp}. */
  function atom(): RegexNode {
    const c = current();
    const start = pos;
    if (c === 0x2e /* . */) {
      advance();
      return { kind: 'any-char', position: start };
    }
    if (c === 0x5c /* \ */) {
      return escape();
    }
    if (c === 0x5b /* [ */) {
      return charClassExpr();
    }
    if (isNormalChar(c)) {
      advance();
      return { kind: 'literal', codePoint: c, position: start };
    }
    throw error(`unexpected '${display(c)}' where an atom was expected`);
  }

  /** `SingleCharEsc` (a literal) or `charClassEsc` (`\p`/`\P`). */
  function escape(): RegexNode {
    const start = pos;
    advance(); // the backslash
    if (atEnd()) {
      throw error("trailing '\\' escape", start);
    }
    const c = current();
    if (c === 0x70 /* p */ || c === 0x50 /* P */) {
      return categoryEscape(start);
    }
    return { kind: 'literal', codePoint: singleCharEsc(start), position: start };
  }

  /** `catEsc`/`complEsc` — `\p{Cat}`/`\P{Cat}`, begun at `start`; the cursor is on `p`/`P`. */
  function categoryEscape(start: number): CategoryEscape {
    const complement = current() === 0x50; /* P */
    advance(); // 'p' or 'P'
    expect(0x7b /* { */, start);
    const from = pos;
    while (!atEnd() && current() !== 0x7d /* } */) {
      advance();
    }
    const to = pos;
    expect(0x7d /* } */, start);
    // Every name admitted is one or two code points, so a longer one is never built whole.
    const name = to - from <= 2 ? text(from, to) : undefined;
    if (name === undefined || !isRegexCategory(name)) {
      const cut = to - from > CATEGORY_NAME_SHOWN;
      const quoted = cut ? `${text(from, from + CATEGORY_NAME_SHOWN)}...` : text(from, to);
      throw error(
        `'\\${complement ? 'P' : 'p'}{${showCodePoints(quoted)}}' is not a valid I-Regexp Unicode category`,
        start,
      );
    }
    return { kind: 'category-escape', category: name, complement, position: start };
  }

  /** `charClassExpr = "[" [ "^" ] ( "-" / CCE1 ) *CCE1 [ "-" ] "]"` */
  function charClassExpr(): CharClass {
    const start = pos;
    advance(); // '['
    const negated = current() === 0x5e; /* ^ */
    if (negated) advance();
    const members: ClassMember[] = [];
    let first = true;
    for (;;) {
      if (atEnd()) {
        throw error('unterminated character class', start);
      }
      const c = current();
      if (c === 0x5d /* ] */) {
        if (first) {
          throw error('empty character class', start);
        }
        break;
      }
      if (c === 0x2d /* - */ && peekAt(pos + 1) === -1) {
        // Only a range or the closing ']' may follow a '-', so the class, not the '-', is cut short.
        throw error('unterminated character class', start);
      }
      if (c === 0x2d /* - */ && (first || peekAt(pos + 1) === 0x5d) /* ] */) {
        // A '-' is a literal only as the first member or immediately before the closing ']'.
        members.push({ kind: 'literal', codePoint: 0x2d, position: pos });
        advance();
      } else if (
        c === 0x5c /* \ */ &&
        (peekAt(pos + 1) === 0x70 /* p */ || peekAt(pos + 1) === 0x50) /* P */
      ) {
        const escapeStart = pos;
        advance(); // '\'
        members.push(categoryEscape(escapeStart));
      } else {
        const low = pos;
        const lo = ccChar();
        if (
          current() === 0x2d /* - */ &&
          peekAt(pos + 1) !== -1 &&
          peekAt(pos + 1) !== 0x5d /* ] */
        ) {
          advance(); // '-'
          const hi = ccChar();
          if (hi < lo) {
            throw error(`character range '${display(lo)}-${display(hi)}' is out of order`, low);
          }
          members.push({ kind: 'class-range', low: lo, high: hi });
        } else {
          members.push({ kind: 'literal', codePoint: lo, position: low });
        }
      }
      first = false;
    }
    advance(); // ']'
    return { kind: 'char-class', negated, members, position: start };
  }

  /** `CCchar` — a bare class character or a `SingleCharEsc`. */
  function ccChar(): number {
    const c = current();
    const start = pos;
    if (c === 0x5c /* \ */) {
      advance();
      if (atEnd()) {
        throw error("trailing '\\' in character class", start);
      }
      return singleCharEsc(start);
    }
    if (isCCchar(c)) {
      advance();
      return c;
    }
    throw error(`'${display(c)}' is not valid inside a character class`, start);
  }

  /**
   * A `SingleCharEsc` body (the character after the `\` at `start`); returns the literal code
   * point it denotes.
   */
  function singleCharEsc(start: number): number {
    const c = current();
    let decoded: number;
    switch (c) {
      case 0x6e /* n */:
        decoded = 0x0a; // \n
        break;
      case 0x72 /* r */:
        decoded = 0x0d; // \r
        break;
      case 0x74 /* t */:
        decoded = 0x09; // \t
        break;
      default:
        if (isSingleCharEscMeta(c)) {
          decoded = c;
        } else {
          throw error(`'\\${display(c)}' is not a valid I-Regexp escape`, start);
        }
    }
    advance();
    return decoded;
  }

  /** `quantifier` — `* + ?` or a `{n}`/`{n,}`/`{n,m}` range; `undefined` if none. */
  function quantifier(): Quant | undefined {
    switch (current()) {
      case 0x2a /* * */:
        advance();
        return { min: 0 };
      case 0x2b /* + */:
        advance();
        return { min: 1 };
      case 0x3f /* ? */:
        advance();
        return { min: 0, max: 1 };
      case 0x7b /* { */:
        return rangeQuantifier();
      default:
        return undefined;
    }
  }

  /** `range-quantifier = "{" QuantExact [ "," [ QuantExact ] ] "}"` */
  function rangeQuantifier(): Quant {
    const start = pos;
    advance(); // '{'
    const min = quantExact(start);
    let max: number | undefined;
    if (current() === 0x2c /* , */) {
      advance();
      if (current() === 0x7d /* } */) {
        max = undefined; // {n,}
      } else {
        const m = quantExact(start);
        if (m < min) {
          throw error(`quantifier {${String(min)},${String(m)}} is out of order`, start);
        }
        max = m;
      }
    } else {
      max = min; // {n}
    }
    expect(0x7d /* } */, start);
    return max === undefined ? { min } : { min, max };
  }

  /** `QuantExact = 1*DIGIT`, inside the quantifier at `start`. */
  function quantExact(start: number): number {
    if (!isDigit(current())) {
      throw error('expected a decimal quantity', start);
    }
    let value = 0;
    while (isDigit(current())) {
      value = value * 10 + (current() - 0x30);
      // The reference's ceiling, the largest Java int. Sizes computed from a quantity stay exact
      // in a double below it: the largest, 2^31 times the expansion limit, is under 2^53.
      if (value > 0x7fffffff) {
        throw error('quantifier is too large', start);
      }
      advance();
    }
    return value;
  }

  // ── Character-class predicates (verbatim from the RFC's code-point ranges) ─

  /** `NormalChar` — every code point except the twelve metacharacters and the surrogate range. */
  function isNormalChar(c: number): boolean {
    return (
      (c >= 0x00 && c <= 0x27) || // up to '
      c === 0x2c || // ,
      c === 0x2d || // -
      (c >= 0x2f && c <= 0x3e) || // / .. > (excludes '.')
      (c >= 0x40 && c <= 0x5a) || // @ A-Z
      (c >= 0x5e && c <= 0x7a) || // ^ _ ` a-z
      (c >= 0x7e && c <= 0xd7ff) || // ~ .. (before surrogates)
      (c >= 0xe000 && c <= 0x10ffff) // (after surrogates)
    );
  }

  /** `CCchar` — a bare character permitted inside a class (excludes `- [ \ ]` and surrogates). */
  function isCCchar(c: number): boolean {
    return (
      (c >= 0x00 && c <= 0x2c) || // up to ',' (excludes '-')
      (c >= 0x2e && c <= 0x5a) || // . .. Z (excludes '[')
      (c >= 0x5e && c <= 0xd7ff) || // ^ .. (excludes '\' and ']')
      (c >= 0xe000 && c <= 0x10ffff)
    );
  }

  /** The metacharacters a `SingleCharEsc` may escape (besides `\n \r \t`). */
  function isSingleCharEscMeta(c: number): boolean {
    return (
      (c >= 0x28 && c <= 0x2b) || // ( ) * +
      c === 0x2d || // -
      c === 0x2e || // .
      c === 0x3f || // ?
      (c >= 0x5b && c <= 0x5e) || // [ \ ] ^
      (c >= 0x7b && c <= 0x7d) // { | }
    );
  }

  function isDigit(c: number): boolean {
    return c >= 0x30 && c <= 0x39;
  }

  return iRegexp();
}
