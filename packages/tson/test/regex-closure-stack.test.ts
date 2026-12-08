import { describe, expect, it } from 'vitest';
import { hostGeneralCategory } from '../src/regex/hostCategories.js';
import { parseRegex } from '../src/regex/index.js';
import { MAX_INSTRUCTIONS, compileNfa, sizeOf } from '../src/regex/nfa.js';
import { type RegexNode, parseIRegex } from '../src/regex/parse.js';
import { matchThreads } from '../src/regex/pike.js';
import { type Random, random } from './regex-helpers.js';

function randomPattern(rnd: Random, depth: number): string {
  let out = '';
  const branches = 1 + rnd.nextInt(3);
  for (let b = 0; b < branches; b++) {
    if (b > 0) out += '|';
    const pieces = rnd.nextInt(4);
    for (let p = 0; p < pieces; p++) {
      const atom = rnd.nextInt(depth > 0 ? 4 : 3);
      out +=
        atom === 0
          ? 'a'
          : atom === 1
            ? 'b'
            : atom === 2
              ? '()'
              : `(${randomPattern(rnd, depth - 1)})`;
      out += ['', '', '?', '*', '+', '{2}', '{0,2}', '{1,}'][rnd.nextInt(8)] ?? '';
    }
  }
  return out;
}

/** The positions of `input` at which a match of `node` begun at one of `starts` can end. */
function ends(node: RegexNode, input: string, starts: ReadonlySet<number>): Set<number> {
  switch (node.kind) {
    case 'literal': {
      const out = new Set<number>();
      for (const s of starts) {
        if (input.codePointAt(s) === node.codePoint) out.add(s + 1);
      }
      return out;
    }
    case 'group':
      return ends(node.body, input, starts);
    case 'sequence': {
      let reached = new Set(starts);
      for (const piece of node.pieces) reached = ends(piece, input, reached);
      return reached;
    }
    case 'alternation': {
      const out = new Set<number>();
      for (const branch of node.alternatives) {
        for (const end of ends(branch, input, starts)) out.add(end);
      }
      return out;
    }
    case 'repeat': {
      let reached = new Set(starts);
      for (let i = 0; i < node.min; i++) reached = ends(node.atom, input, reached);
      const out = new Set(reached);
      const optional = node.max === undefined ? input.length + 1 : node.max - node.min;
      for (let i = 0; i < optional; i++) {
        reached = ends(node.atom, input, reached);
        for (const end of reached) out.add(end);
      }
      return out;
    }
    default:
      throw new Error(`not generated: ${node.kind}`);
  }
}

/**
 * The thread lists and closure stack of a match are as large as its program and do not grow, so a
 * pattern whose epsilon closure is as deep as the program matches without overflowing them.
 */
describe('the closures of an I-Regexp program', () => {
  /**
   * `(()?){k}` compiles to `k` choices whose two arms both lead to the next, then the accepting
   * instruction: each choice expanded leaves the closure stack one deeper, so it reaches the
   * program's size.
   */
  it.each([1, 2, 1000, MAX_INSTRUCTIONS - 1])(
    'a closure as deep as a program of %i choices matches',
    (choices) => {
      const pattern = `(()?){${String(choices)}}`;
      expect(sizeOf(parseIRegex(pattern)) + 1).toBe(choices + 1);
      const regex = parseRegex(pattern);
      expect(regex.matches('')).toBe(true);
      expect(regex.matches('a')).toBe(false);
    },
  );

  /**
   * Random patterns over `a` and `b` rich in empty groups, empty branches and nested quantifiers,
   * the shapes that make deep closures, each matched against every input of up to four characters
   * and compared with the set of positions the pattern's tree reaches. Each is matched alone and
   * as a branch beside a run of `c`s long enough to carry the program onto each way of matching,
   * and by thread lists whatever its size.
   */
  it.each(['', '|c{32}', '|c{64}', '|c{256}'])(
    'random patterns match the language of their tree, beside %j',
    (beside) => {
      const inputs = [''];
      for (let length = 1; length <= 4; length++) {
        for (let bits = 0; bits < 1 << length; bits++) {
          let input = '';
          for (let i = 0; i < length; i++) input += ((bits >> i) & 1) === 0 ? 'a' : 'b';
          inputs.push(input);
        }
      }
      const rnd = random(9485);
      let matched = 0;
      for (let p = 0; p < 1000; p++) {
        const pattern =
          beside === '' ? randomPattern(rnd, 3) : `(${randomPattern(rnd, 3)})${beside}`;
        const tree = parseIRegex(pattern);
        const regex = parseRegex(pattern);
        const program = compileNfa(tree, pattern, hostGeneralCategory);
        for (const input of inputs) {
          const expected = ends(tree, input, new Set([0])).has(input.length);
          expect(regex.matches(input), `"${pattern}" on "${input}"`).toBe(expected);
          expect(matchThreads(program, input), `"${pattern}" on "${input}" by thread lists`).toBe(
            expected,
          );
          matched += expected ? 1 : 0;
        }
      }
      expect(matched).toBeGreaterThan(1000);
      expect(matched).toBeLessThan((1000 * inputs.length) / 2);
    },
    60_000,
  );
});
