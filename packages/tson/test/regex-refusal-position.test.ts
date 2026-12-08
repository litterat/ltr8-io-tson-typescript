import { describe, expect, it } from 'vitest';
import { refusal } from './regex-helpers.js';

/**
 * Every refusal the parser makes, each reported at the code-point index of the first code point
 * of the construct refused, a construct cut short by the end of the pattern included.
 */
describe('where an I-Regexp pattern is refused', () => {
  const refusals: readonly (readonly [pattern: string, description: string, position: number])[] = [
    ['a)', "unexpected ')'", 1],
    ['*abc', "unexpected '*' where an atom was expected", 0],
    ['a**', "unexpected '*' where an atom was expected", 2],
    ['a\\', "trailing '\\' escape", 1],
    ['\\d', "'\\d' is not a valid I-Regexp escape", 0],
    ['ab\\d', "'\\d' is not a valid I-Regexp escape", 2],
    ['[\\d]', "'\\d' is not a valid I-Regexp escape", 1],
    ['\\&', "'\\&' is not a valid I-Regexp escape", 0], // below the lowest metacharacter
    ['[\\~]', "'\\~' is not a valid I-Regexp escape", 1], // above the highest
    ['\\pL', "expected '{'", 0],
    ['\\p{L', "expected '}'", 0],
    ['\\p{', "expected '}'", 0],
    ['\\P{L', "expected '}'", 0],
    ['[\\p{L]', "expected '}'", 1],
    ['\\p{IsGreek}', "'\\p{IsGreek}' is not a valid I-Regexp Unicode category", 0],
    ['[a\\p{Foo}]', "'\\p{Foo}' is not a valid I-Regexp Unicode category", 2],
    ['\\P{Foo}', "'\\P{Foo}' is not a valid I-Regexp Unicode category", 0],
    ['[a\\P{Foo}]', "'\\P{Foo}' is not a valid I-Regexp Unicode category", 2],
    ['[a', 'unterminated character class', 0],
    ['[', 'unterminated character class', 0],
    ['x[a-', 'unterminated character class', 1],
    ['[--', 'unterminated character class', 0],
    ['[^-', 'unterminated character class', 0],
    ['[a-b-', 'unterminated character class', 0],
    ['[\\p{L}-', 'unterminated character class', 0],
    ['[a-\\', "trailing '\\' in character class", 3],
    ['[\\p', "expected '{'", 1],
    ['[\\p{', "expected '}'", 1],
    // Refused whatever follows: no range ends at a bare '-'.
    ['[a--]', "'-' is not valid inside a character class", 3],
    ['[]', 'empty character class', 0],
    ['[^]', 'empty character class', 0],
    ['x[z-a]', "character range 'z-a' is out of order", 2],
    ['[\\--!]', "character range '--!' is out of order", 1],
    ['[\\', "trailing '\\' in character class", 1],
    ['[a[]', "'[' is not valid inside a character class", 2],
    ['a{2,1}', 'quantifier {2,1} is out of order', 1],
    ['a{', 'expected a decimal quantity', 1],
    ['a{,3}', 'expected a decimal quantity', 1],
    ['a{2,x}', 'expected a decimal quantity', 1],
    ['a{2,', 'expected a decimal quantity', 1],
    ['a{2147483648}', 'quantifier is too large', 1],
    ['a{2', "expected '}'", 1],
    ['a{2,3', "expected '}'", 1],
    ['(a', "expected ')'", 0],
    ['a(b(c)', "expected ')'", 1],
    ['((a)', "expected ')'", 0],
    // Counted in code points, so a supplementary character is one.
    ['\u{1F600}\\d', "'\\d' is not a valid I-Regexp escape", 1],
    ['a{200000}', 'pattern expands to too many states to compile', 1],
  ];

  it.each(refusals)(
    'refuses %j at the first code point of the construct',
    (pattern, description, position) => {
      const e = refusal(pattern);
      expect(e.description).toBe(description);
      expect(e.position).toBe(position);
      expect(e.pattern).toBe(pattern);
      expect(e.message).toBe(`${description} (at position ${String(position)} in "${pattern}")`);
    },
  );
});
