import { describe, expect, it } from 'vitest';
import { hostGeneralCategory } from '../src/regex/hostCategories.js';
import { type Regex, parseRegex } from '../src/regex/index.js';

/** Every string over `alphabet` of at most `maxLength` characters. */
function inputs(alphabet: string, maxLength: number): string[] {
  const out = [''];
  let longest = [''];
  for (let length = 1; length <= maxLength; length++) {
    longest = longest.flatMap((prefix) => Array.from(alphabet, (c) => prefix + c));
    out.push(...longest);
  }
  return out;
}

/**
 * A category source runs inside `matches` and may itself match, on the same pattern or another:
 * the inner match and the outer one each answer as if alone, and an error from the source leaves
 * the next match answering correctly. The patterns run on both the small and the large path.
 */
describe('an I-Regexp match within a match', () => {
  const other = parseRegex('(\\p{L}|[0-9]){0,70}');

  it.each([
    '(\\p{Lu}|[a-z])+[0-9]?',
    '(\\p{L}\\p{N}?){1,3}',
    '\\p{Lu}[a-z]*|[a-z]\\p{Ll}{0,70}',
    '(\\p{Lu}|[a-z]){0,40}[0-9]?\\p{Ll}?',
    '(\\p{Lu}|[a-z]){0,300}[0-9]?\\p{Ll}?',
  ])('a source that matches within a match changes no answer: %s', (pattern) => {
    const plain = parseRegex(pattern);
    let depth = 0;
    const self: { regex?: Regex } = {};
    self.regex = parseRegex(pattern, (cp) => {
      if (depth < 2) {
        depth++;
        try {
          expect(self.regex?.matches('Ab1')).toBe(plain.matches('Ab1'));
          expect(other.matches('b1A')).toBe(true);
        } finally {
          depth--;
        }
      }
      return hostGeneralCategory(cp);
    });
    for (const input of inputs('Ab1', 4)) {
      expect(self.regex.matches(input), `"${pattern}" on "${input}"`).toBe(plain.matches(input));
    }
  });

  it.each(['(\\p{Lu}|[a-z])+[0-9]?', '\\p{Lu}[a-z]*|[a-z]\\p{Ll}{0,70}'])(
    'a match after the source throws answers correctly: %s',
    (pattern) => {
      const plain = parseRegex(pattern);
      const throwing = parseRegex(pattern, (cp) => {
        if (cp === 0x21 /* ! */) {
          throw new TypeError('no table');
        }
        return cp === 0x3f /* ? */ ? 'Cs' : hostGeneralCategory(cp);
      });
      for (const input of inputs('Ab1', 4)) {
        expect(() => throwing.matches(`a!${input}`)).toThrow(TypeError);
        expect(() => throwing.matches(`a?${input}`)).toThrow(RangeError);
        expect(throwing.matches(input), `"${pattern}" on "${input}"`).toBe(plain.matches(input));
      }
    },
  );
});
