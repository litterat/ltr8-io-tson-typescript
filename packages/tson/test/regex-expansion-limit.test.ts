import { describe, expect, it } from 'vitest';
import { parseRegex } from '../src/regex/index.js';
import { MAX_INSTRUCTIONS, sizeOf } from '../src/regex/nfa.js';
import { parseIRegex } from '../src/regex/parse.js';
import { type Random, random, refusal } from './regex-helpers.js';

const TOO_LARGE = 'pattern expands to too many states to compile';

/** The instructions `pattern` compiles to, the final accepting one included, capped one past the limit's successor. */
function sized(pattern: string): number {
  return sizeOf(parseIRegex(pattern)) + 1;
}

function randomPattern(rnd: Random, depth: number): string {
  let out = '';
  const branches = 1 + rnd.nextInt(3);
  for (let b = 0; b < branches; b++) {
    if (b > 0) out += '|';
    const pieces = rnd.nextInt(4);
    for (let p = 0; p < pieces; p++) {
      if (depth > 0 && rnd.nextInt(3) === 0) {
        out += `(${randomPattern(rnd, depth - 1)})`;
      } else {
        out += ['a', '.', '[a-c]', '\\p{L}'][rnd.nextInt(4)] ?? '';
      }
      switch (rnd.nextInt(7)) {
        case 0:
          break;
        case 1:
          out += '*';
          break;
        case 2:
          out += '+';
          break;
        case 3:
          out += '?';
          break;
        case 4:
          out += `{${String(rnd.nextInt(120))}}`;
          break;
        case 5:
          out += `{${String(rnd.nextInt(60))},}`;
          break;
        default: {
          const min = rnd.nextInt(60);
          out += `{${String(min)},${String(min + rnd.nextInt(60))}}`;
        }
      }
    }
  }
  return out;
}

/**
 * The expansion limit is judged where a pattern is parsed, agrees exactly with the automaton the
 * pattern compiles to, and is refused at the construct that crosses it; `matches` never meets it.
 */
describe('the I-Regexp expansion limit', () => {
  /** Each exactly at the limit of 200,000 instructions, the final accepting one included. */
  it.each([
    'a{199999}', // 199,999 copies
    'a{1,100000}', // 1 + 99,999 optional copies of two instructions each
    '(a{199997})*', // a star is its atom and two
    '(a{1000}){199}a{999}',
    'a{199996}|b', // an alternation adds a choice and a jump per branch but the last
    '[a-z]{199999}',
  ])('accepts a pattern at the limit: %s', (pattern) => {
    const regex = parseRegex(pattern);
    expect(sized(pattern)).toBe(MAX_INSTRUCTIONS);
    expect(regex.matches('bbb')).toBe(false);
  });

  it.each([
    ['a{200000}', 1],
    ['a{2,100001}', 1],
    ['(a{199998})*', 11],
    ['(a{1000}){199}a{1000}', 15],
    ['a{199997}|b', 10], // the last branch's own instruction crosses
    ['a{199999}b', 9], // a character, not a repetition, crosses
    ['a{199999}.', 9],
    ['a{199999}\\p{L}', 9],
    ['a{199999}[bc]', 9],
    ['[a-z]{200000}', 5],
  ] as const)(
    'refuses one past the limit at the construct that crosses: %s',
    (pattern, position) => {
      expect(sized(pattern)).toBe(MAX_INSTRUCTIONS + 1);
      const e = refusal(pattern);
      expect(e.description).toBe(TOO_LARGE);
      expect(e.position).toBe(position);
    },
  );

  it.each([
    ['(a{1000}){1000}', 9], // the inner repeat fits; the outer's copies cross
    ['(a{300000}){2}', 2], // the inner repeat crosses on its own
    ['a{0,1000000}', 1],
    ['x((ab){1000}){1000}', 13],
    ['a{199998}|b', 9], // the first branch's jump crosses, which is its '|'
    ['(a{199998}|b)', 10],
    ['a{199997}|b|c', 11], // the second branch's choice crosses, which is its '|'
    ['a{199999}(b)?', 12], // an optional atom's choice is its quantifier's
    ['a{199998}(bc)?', 10], // the first copy of an optional atom is the atom's own
    // Capped while sized, so three levels of the largest quantity cannot overflow.
    ['((a{2147483647}){2147483647}){2147483647}', 3],
  ] as const)('refuses at the construct that crosses: %s', (pattern, position) => {
    const e = refusal(pattern);
    expect(e.description).toBe(TOO_LARGE);
    expect(e.position).toBe(position);
  });

  it('compiles a repeat of zero to nothing however large its atom', () => {
    const regex = parseRegex('x(a{1000000}){0}((a{1000}){1000}){0}');
    expect(regex.matches('x')).toBe(true);
    expect(regex.matches('xa')).toBe(false);
  });

  /**
   * An atom that compiles to nothing is repeated at no cost however large its quantity, and an
   * atom holding many that compile to nothing costs its instructions per copy, not its length.
   * Neither pattern finishes where the builder walks the atom once per copy.
   */
  it.each([
    '(){2147483647}',
    '((){2147483647}){2147483647}',
    'x(a{0}){2147483647}',
    '(()|){99999}',
  ])(
    'repeats an atom that compiles to nothing at no cost: %s',
    (pattern) => {
      const regex = parseRegex(pattern);
      expect(regex.matches(pattern.startsWith('x') ? 'x' : '')).toBe(true);
      expect(regex.matches('a')).toBe(false);
    },
    10_000,
  );

  it('charges a copy the instructions it adds, not the length of its atom', () => {
    const regex = parseRegex(`(${'()'.repeat(100_000)}a){199998}`);
    expect(regex.matches('a'.repeat(199_998))).toBe(true);
    expect(regex.matches('a'.repeat(199_997))).toBe(false);
  }, 10_000);

  it('matches a pattern at the limit without throwing', () => {
    const regex = parseRegex('a{1,100000}');
    expect(regex.matches('a')).toBe(true);
    expect(regex.matches('a'.repeat(100_000))).toBe(true);
    expect(regex.matches('a'.repeat(100_001))).toBe(false);
    expect(regex.matches('')).toBe(false);
  });

  /**
   * Random patterns of nested groups, alternations and quantifiers, sized about the limit. The
   * compiler throws a plain `Error` where the size judged and its builder disagree, so a pattern
   * accepted here compiled to exactly the size judged, and one refused was judged past the limit.
   */
  it('builds the size it judged', () => {
    const rnd = random(9485);
    let accepted = 0;
    let refused = 0;
    for (let i = 0; i < 2000; i++) {
      const pattern = randomPattern(rnd, 3);
      if (sized(pattern) <= MAX_INSTRUCTIONS) {
        parseRegex(pattern).matches('ab');
        accepted++;
      } else {
        expect(refusal(pattern).description, pattern).toBe(TOO_LARGE);
        refused++;
      }
    }
    expect(accepted, `accepted ${String(accepted)}, refused ${String(refused)}`).toBeGreaterThan(
      200,
    );
    expect(refused, `accepted ${String(accepted)}, refused ${String(refused)}`).toBeGreaterThan(
      200,
    );
  }, 60_000);
});
