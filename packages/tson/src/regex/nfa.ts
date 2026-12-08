import { type CodePointTest, codePointSetOf } from './codePointSet.js';
import { TsonRegexSyntaxError } from './errors.js';
import type { RegexNode, Repeat } from './parse.js';
import type { GeneralCategorySource } from './regexCategory.js';

/**
 * A {@link RegexNode} AST compiled to a Thompson NFA as a flat program — `pike.ts` simulates it as
 * a set of active threads advanced in lockstep over the input, so matching is O(input × program)
 * with no backtracking and hence no catastrophic-backtracking (ReDoS) blow-up. This is the payoff
 * of I-Regexp being a true regular language (no back-references or lookaround): a pattern like
 * `(a+)+b` that hangs a backtracking engine runs in linear time here.
 *
 * A bounded quantifier is compiled by copying its atom, so a program's size is judged from the
 * tree before it is built ({@link sizeOf}), and a pattern over {@link MAX_INSTRUCTIONS} is refused
 * as a syntax error at the construct that crosses the limit. The size judged and the builder must
 * count alike, which {@link compileNfa} checks.
 *
 * Nothing here recurses over the pattern: sizing, finding the crossing and building each walk the
 * tree on a stack of their own, so compiling takes the same call stack however the pattern nests.
 *
 * Distinct from `disjoint.ts`'s symbolic construction: same Thompson construction, different
 * transition labels (an opaque test here, an interval set there), chosen for a different
 * downstream operation.
 */
export interface NfaProgram {
  /** One opcode an instruction: {@link CONSUME}, {@link SPLIT}, {@link JUMP} or {@link MATCH}. */
  readonly op: Uint8Array;
  /** The test of a {@link CONSUME}; `undefined` at every other instruction. */
  readonly consume: readonly (CodePointTest | undefined)[];
  /** The target of a {@link JUMP}, the first of a {@link SPLIT}; -1 elsewhere. */
  readonly x: Int32Array;
  /** The second target of a {@link SPLIT}; -1 elsewhere. */
  readonly y: Int32Array;
}

/** Advances one input code point if its test holds, to the next instruction. */
export const CONSUME = 0;
/** An epsilon transition to either of two instructions. */
export const SPLIT = 1;
/** An unconditional epsilon transition. */
export const JUMP = 2;
/** Accepts; the last instruction of every program, and the only one of its kind. */
export const MATCH = 3;

/** Counts every instruction, the final {@link MATCH} included. */
export const MAX_INSTRUCTIONS = 200_000;

const ANY_CHAR: CodePointTest = (codePoint) => codePoint !== 0x0a && codePoint !== 0x0d;

/**
 * Compiles `tree` (parsed from `pattern`, kept only for the error this throws) to a program
 * ending in a {@link MATCH}, its `\p{..}` judged by `generalCategory`.
 *
 * @throws TsonRegexSyntaxError if the program would exceed {@link MAX_INSTRUCTIONS}, at the
 *   position of the construct that crosses the limit.
 */
export function compileNfa(
  tree: RegexNode,
  pattern: string,
  generalCategory: GeneralCategorySource,
): NfaProgram {
  const size = sizeOf(tree) + 1;
  if (size > MAX_INSTRUCTIONS) {
    throw new TsonRegexSyntaxError(
      'pattern expands to too many states to compile',
      pattern,
      crossing(tree, MAX_INSTRUCTIONS - 1),
    );
  }
  const builder = createBuilder(size, generalCategory);
  builder.build(tree);
  builder.emit(MATCH, undefined);
  if (builder.length() !== size) {
    throw new Error(
      `built ${String(builder.length())} instructions, sized ${String(size)}: the size judged and the builder disagree`,
    );
  }
  return builder.program;
}

// ── Size, judged before construction ──────────────────────────────────────

/**
 * The instructions the builder emits for `node`, capped at {@link MAX_INSTRUCTIONS} `+ 1` so that
 * nested repeats cannot overflow, summed on a stack of its own.
 *
 * Only a refused pattern needs the size of any node but the root, for {@link crossing}, so only
 * then are sizes remembered: `known`, keyed by the node itself.
 */
export function sizeOf(root: RegexNode, known?: Map<RegexNode, number>): number {
  const rootSize = remembered(root, known);
  if (rootSize !== undefined) return rootSize;

  const sums: Sum[] = [{ node: root, children: childrenOf(root), next: 0, total: 0 }];
  for (;;) {
    const sum = sums[sums.length - 1];
    if (sum === undefined) {
      throw new Error('a tree was sized past its root');
    }
    const child = sum.children[sum.next];
    if (child !== undefined) {
      sum.next++;
      const childSize = remembered(child, known);
      if (childSize !== undefined) {
        sum.total += childSize;
      } else {
        sums.push({ node: child, children: childrenOf(child), next: 0, total: 0 });
      }
      continue;
    }
    sums.pop();
    const total = Math.min(sizeFrom(sum.node, sum.total), MAX_INSTRUCTIONS + 1);
    known?.set(sum.node, total);
    const parent = sums[sums.length - 1];
    if (parent === undefined) return total;
    parent.total += total;
  }
}

/** A compound node being sized: the children summed so far. */
interface Sum {
  readonly node: RegexNode;
  readonly children: readonly RegexNode[];
  next: number;
  total: number;
}

/** A leaf's size, or a compound node's when remembered; otherwise `undefined`. */
function remembered(
  node: RegexNode,
  known: Map<RegexNode, number> | undefined,
): number | undefined {
  switch (node.kind) {
    case 'literal':
    case 'any-char':
    case 'category-escape':
    case 'char-class':
      return 1;
    default:
      return known?.get(node);
  }
}

function childrenOf(node: RegexNode): readonly RegexNode[] {
  switch (node.kind) {
    case 'group':
      return [node.body];
    case 'sequence':
      return node.pieces;
    case 'alternation':
      return node.alternatives;
    case 'repeat':
      return [node.atom];
    default:
      return [];
  }
}

/** A compound node's size from the sum of its children's, uncapped. */
function sizeFrom(node: RegexNode, total: number): number {
  switch (node.kind) {
    case 'alternation':
      return total + 2 * (node.alternatives.length - 1);
    case 'repeat':
      return (
        node.min * total +
        (node.max === undefined ? total + 2 : (node.max - node.min) * (total + 1))
      );
    default:
      return total;
  }
}

/**
 * The position of the construct during whose emission the program passes `budget` instructions,
 * walking in the builder's order: the quantifier when the excess comes from a copy of its atom
 * after the first or from its own `SPLIT`s and `JUMP`s, the `|` after a branch for that branch's
 * `SPLIT` and `JUMP`, and otherwise the atom or class itself. Requires `sizeOf(root) > budget`,
 * and so descends into one child at most at each node.
 */
function crossing(root: RegexNode, budget: number): number {
  const known = new Map<RegexNode, number>();
  let node = root;
  for (;;) {
    let into: RegexNode | undefined;
    switch (node.kind) {
      case 'literal':
      case 'any-char':
      case 'category-escape':
      case 'char-class':
        return node.position;
      case 'group':
        into = node.body;
        break;
      case 'sequence':
        for (const piece of node.pieces) {
          const size = sizeOf(piece, known);
          if (size > budget) {
            into = piece;
            break;
          }
          budget -= size;
        }
        break;
      case 'alternation': {
        const branches = node.alternatives;
        for (let i = 0; i < branches.length && into === undefined; i++) {
          const branch = branches[i];
          if (branch === undefined) break;
          const last = i === branches.length - 1;
          if (!last && budget-- === 0) {
            return node.bars[i] ?? 0;
          }
          const size = sizeOf(branch, known);
          if (size > budget) {
            into = branch;
          } else {
            budget -= size;
            if (!last && budget-- === 0) {
              return node.bars[i] ?? 0;
            }
          }
        }
        break;
      }
      case 'repeat': {
        // The first copy is the atom's own: a crossing inside it is the atom's. Every later copy,
        // and every SPLIT and JUMP, is the quantifier's.
        const first = node.min > 0 ? budget : budget - 1;
        if (first < 0 || sizeOf(node.atom, known) <= first) {
          return node.position;
        }
        into = node.atom;
        budget = first;
        break;
      }
    }
    if (into === undefined) {
      throw new Error(`no construct crosses ${String(budget)}`);
    }
    node = into;
  }
}

// ── Thompson construction ─────────────────────────────────────────────────

/** A node being emitted, and how far: its phase, and the positions its later instructions patch. */
interface Step {
  readonly node: RegexNode;
  phase: number;
  /** An alternation's or a star's pending SPLIT, or the first SPLIT of a bounded repeat's optional copies. */
  mark: number;
  /** A repeat's first copy of its atom, `[start, end)`. */
  start: number;
  end: number;
  /** An alternation's JUMPs to its shared end, one a branch but the last. */
  jumps: number[];
}

const BEGIN = 0;
const MIN_WALKED = 1;
const TAIL = 2;
const STAR_WALKED = 3;
const STAR_END = 4;
const OPTIONAL_WALKED = 5;
const OPTIONAL_REST = 6;

interface Builder {
  readonly program: NfaProgram;
  length(): number;
  emit(opcode: number, test: CodePointTest | undefined): number;
  build(root: RegexNode): void;
}

/**
 * Emits into arrays of the size judged, walking the tree on a stack of its own. Each node is
 * walked once: the first copy of a repeated atom is emitted by walking it and every later one is
 * the first's instructions moved, which shares the first's tests and makes the work of a copy that
 * of the instructions it adds.
 */
function createBuilder(capacity: number, generalCategory: GeneralCategorySource): Builder {
  const op = new Uint8Array(capacity);
  const consume = new Array<CodePointTest | undefined>(capacity).fill(undefined);
  const x = new Int32Array(capacity);
  const y = new Int32Array(capacity);
  let length = 0;

  function emit(opcode: number, test: CodePointTest | undefined): number {
    if (length === capacity) {
      throw new Error('a program sized within the limit grew past it');
    }
    op[length] = opcode;
    consume[length] = test;
    x[length] = -1;
    y[length] = -1;
    return length++;
  }

  function build(root: RegexNode): void {
    const steps: Step[] = [stepInto(root)];
    for (;;) {
      const step = steps[steps.length - 1];
      if (step === undefined) return;
      const child = next(step);
      if (child === undefined) {
        steps.pop();
      } else {
        steps.push(stepInto(child));
      }
    }
  }

  function stepInto(node: RegexNode): Step {
    return { node, phase: 0, mark: -1, start: -1, end: -1, jumps: [] };
  }

  /** Emits what `step`'s node emits before its next child, and returns that child, or `undefined` when done. */
  function next(step: Step): RegexNode | undefined {
    const node = step.node;
    switch (node.kind) {
      case 'literal': {
        const codePoint = node.codePoint;
        emit(CONSUME, (cp) => cp === codePoint);
        return undefined;
      }
      case 'any-char':
        emit(CONSUME, ANY_CHAR);
        return undefined;
      case 'category-escape':
      case 'char-class':
        emit(CONSUME, codePointSetOf(node, generalCategory));
        return undefined;
      case 'group':
        return step.phase++ === 0 ? node.body : undefined;
      case 'sequence':
        return node.pieces[step.phase++];
      case 'alternation':
        return alternation(step, node.alternatives);
      case 'repeat':
        return repeat(step, node);
    }
  }

  /**
   * `a|b|c`: each non-final branch guarded by a SPLIT, each branch jumping to a shared end. The
   * phase is the number of branches begun.
   */
  function alternation(step: Step, branches: readonly RegexNode[]): RegexNode | undefined {
    const last = branches.length - 1;
    if (step.phase > 0 && step.phase <= last) {
      step.jumps.push(emit(JUMP, undefined));
      y[step.mark] = length; // the "try the next branch" path
    }
    if (step.phase <= last) {
      if (step.phase < last) {
        step.mark = emit(SPLIT, undefined);
        x[step.mark] = length; // branch body starts next
      }
      return branches[step.phase++];
    }
    for (const jump of step.jumps) {
      x[jump] = length;
    }
    return undefined;
  }

  /**
   * `min` copies of the atom, then for `atom*` `L: split BODY, END; BODY: <atom>; jmp L; END:` or
   * for `{n,m}` `m - n` optional copies, each behind a SPLIT skipping to a shared end. The atom is
   * walked for its first copy, wherever that falls, and every other copy is {@link copy}.
   */
  function repeat(step: Step, rep: Repeat): RegexNode | undefined {
    for (;;) {
      switch (step.phase) {
        case BEGIN:
          if (rep.min > 0) {
            step.start = length;
            step.phase = MIN_WALKED;
            return rep.atom;
          }
          step.phase = TAIL;
          break;
        case MIN_WALKED:
          step.end = length;
          // An atom that compiles to nothing has nothing to copy, however large the quantity.
          for (let i = 1; i < rep.min && step.end > step.start; i++) {
            copy(step);
          }
          step.phase = TAIL;
          break;
        case TAIL: {
          if (rep.max === rep.min) {
            return undefined;
          }
          step.mark = emit(SPLIT, undefined);
          x[step.mark] = length;
          const star = rep.max === undefined;
          if (step.start < 0) {
            step.start = length;
            step.phase = star ? STAR_WALKED : OPTIONAL_WALKED;
            return rep.atom;
          }
          copy(step);
          step.phase = star ? STAR_END : OPTIONAL_REST;
          break;
        }
        case STAR_WALKED:
          step.end = length;
          step.phase = STAR_END;
          break;
        case STAR_END: {
          const jump = emit(JUMP, undefined);
          x[jump] = step.mark;
          y[step.mark] = length;
          return undefined;
        }
        case OPTIONAL_WALKED:
          step.end = length;
          step.phase = OPTIONAL_REST;
          break;
        case OPTIONAL_REST: {
          const count = (rep.max ?? rep.min) - rep.min;
          for (let i = 1; i < count; i++) {
            const split = emit(SPLIT, undefined);
            x[split] = length;
            copy(step);
          }
          // Every copy is as long as the first, so the SPLITs stand at a fixed stride.
          const stride = step.end - step.start + 1;
          for (let split = step.mark; split < length; split += stride) {
            y[split] = length;
          }
          return undefined;
        }
        default:
          throw new Error(`no phase ${String(step.phase)}`);
      }
    }
  }

  /**
   * Emits the instructions of the first copy of `step`'s atom again. Its jumps all land within it
   * or just past its end, so moving one is adding the distance moved.
   */
  function copy(step: Step): void {
    const distance = length - step.start;
    for (let pc = step.start; pc < step.end; pc++) {
      const at = emit(op[pc] ?? MATCH, consume[pc]);
      const toX = x[pc] ?? -1;
      const toY = y[pc] ?? -1;
      x[at] = toX < 0 ? -1 : toX + distance;
      y[at] = toY < 0 ? -1 : toY + distance;
    }
  }

  return { program: { op, consume, x, y }, length: () => length, emit, build };
}
