import { describe, expect, it } from 'vitest';
import { parseIRegex as parseWithHost } from '@ltr8/iregex';
import { IRegexLimitError, IRegexSyntaxError, parseRegex } from '../src/pattern/index.js';

/**
 * `pattern/`: `@ltr8/iregex` as TSON reads a pattern with it, its `\\p{..}` judged by the host's
 * General_Category as the library judges it by default.
 */
describe("TSON's reading of an I-Regexp pattern", () => {
  it("judges a category by the host's character data", () => {
    // Code points one Unicode version assigns and another does not. Whichever the host holds,
    // a pattern answers as the host does.
    const hostProperty = (property: string): ((codePoint: number) => boolean) => {
      const one = new RegExp(`^\\p{${property}}$`, 'u');
      return (codePoint) => one.test(String.fromCodePoint(codePoint));
    };
    const unassigned = hostProperty('Cn');
    const letter = hostProperty('L');
    for (const codePoint of [0x20c1, 0x088f, 0x10940, 0x1e6c0, 0x16ea0, 0x2b73a, 0x0378, 0x61]) {
      const input = String.fromCodePoint(codePoint);
      const at = `U+${codePoint.toString(16)}`;
      expect(parseRegex('\\p{Cn}').matches(input), at).toBe(unassigned(codePoint));
      expect(parseRegex('[\\P{Cn}]').matches(input), at).toBe(!unassigned(codePoint));
      expect(parseRegex('\\p{L}').matches(input), at).toBe(letter(codePoint));
    }
  });

  it("judges by a caller's source where one is passed", () => {
    const regex = parseRegex('\\p{Nd}+', (cp) => (cp === 0x61 || cp === 0x31 ? 'Nd' : 'Cn'));
    expect(regex.matches('a1a')).toBe(true);
    expect(parseRegex('\\p{Nd}+').matches('a1a')).toBe(false);
  });

  it("refuses what the library refuses, with the library's own error", () => {
    expect(() => parseRegex('\\d')).toThrow(IRegexSyntaxError);
    expect(() => parseRegex('a{200000}')).toThrow(IRegexLimitError);
    let caught: unknown;
    try {
      parseWithHost('(');
    } catch (error) {
      caught = error;
    }
    // One class, whichever door the pattern came through.
    expect(caught).toBeInstanceOf(IRegexSyntaxError);
  });

  it('matches as the library does where no category is named', () => {
    for (const [pattern, input] of [
      ['[A-Z]{3}-[0-9]{4}', 'ABC-1234'],
      ['[A-Z]{3}-[0-9]{4}', 'abc-1234'],
      ['(a|b)*c', 'abbac'],
      ['.', '\uD800'],
    ] as const) {
      expect(parseRegex(pattern).matches(input), pattern).toBe(
        parseWithHost(pattern).matches(input),
      );
    }
  });
});
