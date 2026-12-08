import type { CodePointTest } from './codePointSet.js';
import { CONSUME, JUMP, MATCH, type NfaProgram, SPLIT } from './nfa.js';

/**
 * Matching a program `nfa.ts` compiled: a set of active threads advanced in lockstep over the
 * input, so a match is linear in `input.length × program size` with **no backtracking**, and
 * hence no catastrophic blow-up (ReDoS) on an adversarial pattern: `(a+)+b` runs in linear time.
 *
 * Matching is **full-match** (RFC 9485 §3's XSD Boolean semantics): the whole of the input must
 * be consumed reaching the accepting instruction, never "does some prefix or substring match".
 * The input is read by code point, so a supplementary-plane character is one step, never two —
 * and RFC 9485 matches sequences of Unicode scalar values, so an input holding a lone surrogate
 * matches no pattern, and a category source is never asked about one.
 *
 * A program is matched one of two ways, which must answer alike. A program of at most
 * {@link MAX_WORDS} words of stopping instructions and {@link MAX_PROGRAM} instructions in all is
 * matched by sets of bits ({@link bitsOf}), its closures taken once when it is built; a larger one
 * by thread lists ({@link matchThreads}), its closures taken as it runs. Neither keeps anything
 * between calls, so a category source may itself match from within a match.
 */
export type Matcher = (input: string) => boolean;

/** The matcher of `program`: by sets of bits where the program is small enough, else by thread lists. */
export function matcherOf(program: NfaProgram): Matcher {
  const bits = bitsOf(program);
  if (bits === undefined) return (input) => matchThreads(program, input);
  return bits.words === 1
    ? (input) => matchOneWord(bits, input)
    : (input) => matchWords(bits, input);
}

/**
 * The code point at `i`, or -1 where a lone surrogate stands: RFC 9485 matches scalar values, and
 * a category source is never asked about a surrogate.
 */
function scalarAt(input: string, i: number): number {
  const ch = input.codePointAt(i);
  return ch === undefined || (ch >= 0xd800 && ch <= 0xdfff) ? -1 : ch;
}

// ── Thread lists ──────────────────────────────────────────────────────────

/**
 * Whether the whole of `input` matches `program`, by thread lists: the way of matching that fits
 * a program of any size. One allocation a call, of four numbers an instruction.
 */
export function matchThreads(program: NfaProgram, input: string): boolean {
  const { op, consume } = program;
  const n = op.length;
  // One allocation: the seen marks, then the two thread lists, then the closure stack, each as
  // long as the program, which none outgrows (see addThreads).
  const work = new Int32Array(4 * n);
  let current = n;
  let next = 2 * n;
  let gen = 1;
  let currentSize = addThreads(program, work, current, 0, 0, gen);
  for (let i = 0; i < input.length;) {
    const ch = scalarAt(input, i);
    if (ch < 0) return false;
    i += ch > 0xffff ? 2 : 1;
    if (currentSize === 0) return false; // no live threads and input remains -- cannot full-match
    gen++;
    let nextSize = 0;
    for (let k = 0; k < currentSize; k++) {
      const pc = work[current + k] ?? 0;
      if (consume[pc]?.(ch) === true) {
        nextSize = addThreads(program, work, next, nextSize, pc + 1, gen);
      }
    }
    const swap = current;
    current = next;
    next = swap;
    currentSize = nextSize;
  }
  for (let k = 0; k < currentSize; k++) {
    if (op[work[current + k] ?? 0] === MATCH) return true;
  }
  return false;
}

/**
 * Adds a thread and its epsilon-closure to the list at `list` in `work`, holding `size`, deduped
 * by the marks at the front of `work`; returns the list's new size. Neither a list nor the stack
 * outgrows the program: an instruction joins a step's list at most once, and in a closure only a
 * `SPLIT` first reached leaves the stack deeper than before, by one, so it never holds more than
 * one entry beyond the program's `SPLIT`s, and the program ends with a `MATCH`.
 */
function addThreads(
  program: NfaProgram,
  work: Int32Array,
  list: number,
  size: number,
  start: number,
  gen: number,
): number {
  const { op, x, y } = program;
  const bottom = 3 * op.length;
  let top = bottom;
  work[top++] = start;
  while (top > bottom) {
    const pc = work[--top] ?? 0;
    if (work[pc] === gen) continue;
    work[pc] = gen;
    switch (op[pc]) {
      case JUMP:
        work[top++] = x[pc] ?? 0;
        break;
      case SPLIT:
        work[top++] = x[pc] ?? 0;
        work[top++] = y[pc] ?? 0;
        break;
      default:
        work[list + size++] = pc; // CONSUME or MATCH -- a stopping instruction
    }
  }
  return size;
}

// ── Sets of bits ──────────────────────────────────────────────────────────

/** The bits of a word: what a JavaScript bitwise operation works on. */
const WORD = 32;
/** The most words of stopping instructions matched as sets of bits. */
const MAX_WORDS = 8;
/** The longest program matched as sets of bits. */
const MAX_PROGRAM = 1024;

const NEVER: CodePointTest = () => false;

/**
 * A program of at most {@link MAX_WORDS} words of stopping instructions (`CONSUME` and `MATCH`)
 * as sets of them, one bit each, with every epsilon closure taken once: a step is a test of each
 * live thread and the union of the closures of those that pass. A match of one word allocates
 * nothing, and of more, one array of two sets. It asks each test exactly what the thread lists
 * would ask, the live threads being the same set.
 */
interface Bits {
  readonly words: number;
  readonly start: Int32Array;
  /** The bit of the `MATCH`. */
  readonly accept: number;
  /** By bit, `words` each: the closure after the `CONSUME`; the `MATCH`'s is unused. */
  readonly follow: Int32Array;
  /** By bit; the `MATCH`'s passes nothing. */
  readonly tests: readonly CodePointTest[];
}

/** `program` as sets of bits, or `undefined` where it is too large to match that way. */
function bitsOf(program: NfaProgram): Bits | undefined {
  const { op, consume } = program;
  const n = op.length;
  // Each closure is a walk of up to the whole program, so a long program of few stopping
  // instructions would make building cost their product.
  if (n > MAX_PROGRAM) return undefined;
  const bit = new Int32Array(n);
  let m = 0;
  for (let pc = 0; pc < n; pc++) {
    if (op[pc] === CONSUME || op[pc] === MATCH) {
      if (m === MAX_WORDS * WORD) return undefined;
      bit[pc] = m++;
    }
  }
  const words = Math.ceil(m / WORD);
  const follow = new Int32Array(m * words);
  const tests = new Array<CodePointTest>(m).fill(NEVER);
  const work = new Int32Array(4 * n);
  let gen = 1;
  for (let pc = 0; pc < n; pc++) {
    const test = consume[pc];
    if (test !== undefined) {
      const b = bit[pc] ?? 0;
      tests[b] = test;
      closure(program, pc + 1, bit, work, gen++, follow, b * words);
    }
  }
  const start = new Int32Array(words);
  closure(program, 0, bit, work, gen, start, 0);
  return { words, start, accept: bit[n - 1] ?? 0, follow, tests };
}

/** Sets in `into`, from `at`, the bits of the stopping instructions the closure of `pc` reaches. */
function closure(
  program: NfaProgram,
  pc: number,
  bit: Int32Array,
  work: Int32Array,
  gen: number,
  into: Int32Array,
  at: number,
): void {
  const list = program.op.length;
  const size = addThreads(program, work, list, 0, pc, gen);
  for (let k = 0; k < size; k++) {
    const b = bit[work[list + k] ?? 0] ?? 0;
    const word = at + Math.floor(b / WORD);
    into[word] = (into[word] ?? 0) | (1 << (b % WORD));
  }
}

function matchOneWord(bits: Bits, input: string): boolean {
  const { follow, tests } = bits;
  const accept = 1 << bits.accept;
  let current = bits.start[0] ?? 0;
  for (let i = 0; i < input.length;) {
    const ch = scalarAt(input, i);
    if (ch < 0) return false;
    i += ch > 0xffff ? 2 : 1;
    if (current === 0) return false;
    let next = 0;
    for (let live = current & ~accept; live !== 0; live &= live - 1) {
      // The lowest bit set, which `live & -live` isolates.
      const b = 31 - Math.clz32(live & -live);
      if (tests[b]?.(ch) === true) {
        next |= follow[b] ?? 0;
      }
    }
    current = next;
  }
  return (current & accept) !== 0;
}

function matchWords(bits: Bits, input: string): boolean {
  const { words, follow, tests, accept } = bits;
  const sets = new Int32Array(2 * words);
  sets.set(bits.start);
  let current = 0;
  let next = words;
  for (let i = 0; i < input.length;) {
    const ch = scalarAt(input, i);
    if (ch < 0) return false;
    i += ch > 0xffff ? 2 : 1;
    let live = false;
    for (let w = 0; w < words; w++) {
      live ||= sets[current + w] !== 0;
      sets[next + w] = 0;
    }
    if (!live) return false;
    for (let w = 0; w < words; w++) {
      for (let rest = sets[current + w] ?? 0; rest !== 0; rest &= rest - 1) {
        const b = w * WORD + 31 - Math.clz32(rest & -rest);
        if (b !== accept && tests[b]?.(ch) === true) {
          const from = b * words;
          for (let v = 0; v < words; v++) {
            sets[next + v] = (sets[next + v] ?? 0) | (follow[from + v] ?? 0);
          }
        }
      }
    }
    const swap = current;
    current = next;
    next = swap;
  }
  return ((sets[current + Math.floor(accept / WORD)] ?? 0) & (1 << (accept % WORD))) !== 0;
}
