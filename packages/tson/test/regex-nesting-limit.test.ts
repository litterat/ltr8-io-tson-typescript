import { describe, expect, it } from 'vitest';
import { parseRegex } from '../src/regex/index.js';
import { MAX_NESTING } from '../src/regex/parse.js';
import { onASmallStack, refusal } from './regex-helpers.js';

const d = MAX_NESTING;
const n = 100_000;

/**
 * Groups nest at most `MAX_NESTING` deep, refused past that where the pattern is parsed, and
 * neither a pattern nested to the limit nor a long run of any other construct takes more stack
 * than a small one has: no `RangeError` for the call stack escapes `parseRegex` or `matches`.
 */
describe('the I-Regexp nesting limit', () => {
  /** Nested to the limit, with a quantifier, a branch or a sequence on every level. */
  const nestedToTheLimit: readonly (readonly [name: string, pattern: string, input: string])[] = [
    ['a star on every level', `${'('.repeat(d)}a${')*'.repeat(d)}`, 'aa'],
    ['an option on every level', `${'('.repeat(d)}a${')?'.repeat(d)}`, 'a'],
    ['an exact count on every level', `${'('.repeat(d)}a${'){1}'.repeat(d)}`, 'a'],
    ['a range on every level', `${'('.repeat(d)}a${'){0,1}'.repeat(d)}`, ''],
    ['a branch on every level', `${'(b'.repeat(d)}a${'|c)*'.repeat(d)}`, 'bbc'],
    ['a sequence on every level', `${'('.repeat(d)}a${'b)*'.repeat(d)}`, 'bb'],
    ['groups alone', `${'('.repeat(d)}a${')'.repeat(d)}`, 'a'],
  ];

  it.each(nestedToTheLimit)(
    'a pattern nested to the limit parses and matches on a small stack: %s',
    (_name, pattern, input) => {
      onASmallStack(() => {
        const regex = parseRegex(pattern);
        expect(regex.matches(input)).toBe(true);
        expect(regex.matches('x')).toBe(false);
      });
    },
  );

  it.each(['', 'a', 'x|', '[a](b)'])(
    'one level past the limit is refused at the group that crosses, after %j',
    (prefix) => {
      const depth = MAX_NESTING + 1;
      const e = refusal(`${prefix}${'('.repeat(depth)}a${')'.repeat(depth)}`);
      expect(e.description).toBe('groups are nested too deeply');
      expect(e.position).toBe(prefix.length + MAX_NESTING);
    },
  );

  it.each([1, 2, 3])('the limit counts open groups, not groups: %i side by side', (siblings) => {
    const nested = `${'('.repeat(d)}a${')'.repeat(d)}`;
    expect(parseRegex(nested.repeat(siblings)).matches('a'.repeat(siblings))).toBe(true);
  });

  it.each([MAX_NESTING + 1, 100_000])('a nest of %i is refused on a small stack', (depth) => {
    onASmallStack(() => {
      expect(refusal(`${'('.repeat(depth)}a${')'.repeat(depth)}`).position).toBe(MAX_NESTING);
    });
  });

  /** 100,000 of one construct side by side, each pattern within the expansion limit, and an input it matches. */
  const longRuns: readonly (readonly [name: string, pattern: string, input: string])[] = [
    ['branches', '|'.repeat(n - 1), ''],
    ['pieces of a sequence', 'a'.repeat(n), 'a'.repeat(n)],
    ['groups', '(a)'.repeat(n), 'a'.repeat(n)],
    ['groups compiling to nothing', '()'.repeat(n), ''],
    ['quantified pieces', 'a?'.repeat(n - 1), 'a'],
    ['escapes', '\\.'.repeat(n), '.'.repeat(n)],
    ['category escapes', '\\p{L}'.repeat(n), 'a'.repeat(n)],
    ['class members, categories', `[${'\\p{Nd}'.repeat(n)}a]`, 'a'],
    ['class members, ranges', `[${'b-c'.repeat(n)}a]`, 'a'],
  ];

  it.each(longRuns)(
    'no other construct takes stack per element: %s',
    (_name, pattern, input) => {
      onASmallStack(() => {
        expect(parseRegex(pattern).matches(input)).toBe(true);
      });
    },
    20_000,
  );
});
