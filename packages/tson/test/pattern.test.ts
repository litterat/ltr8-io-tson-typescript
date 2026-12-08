import { describe, expect, it } from 'vitest';
import {
  TsonRegexSyntaxError,
  UNICODE_VERSION,
  generalCategory,
  parseRegex,
} from '../src/pattern/index.js';
import { parseRegex as parseWithHost } from '../src/regex/index.js';
import { UNICODE_VERSION as IDENTIFIER_UNICODE_VERSION } from '../src/unicode/xid.js';

/**
 * `pattern/`: the I-Regexp engine as TSON reads a pattern with it, its `\p{..}` judged by the
 * checked-in General_Category tables rather than by the host the engine asks by default.
 */
describe("TSON's reading of an I-Regexp pattern", () => {
  it('judges a category by the checked-in tables, whatever the host says', () => {
    // Code points Unicode assigned after 16.0, and some it may yet assign. Where the host's
    // Unicode is newer than the tables', the two disagree about them, and the tables decide.
    const later = [0x20c1, 0x088f, 0x10940, 0x1e6c0, 0x16ea0, 0x2b73a, 0x0378, 0x1fb00];
    for (const codePoint of later) {
      const input = String.fromCodePoint(codePoint);
      const category = generalCategory(codePoint);
      const at = `U+${codePoint.toString(16)}`;
      expect(parseRegex('\\p{Cn}').matches(input), at).toBe(category === 'Cn');
      expect(parseRegex(`\\p{${category}}`).matches(input), at).toBe(true);
      expect(parseRegex(`[\\P{${category}}]`).matches(input), at).toBe(false);
      expect(parseRegex('\\p{L}|\\p{S}').matches(input), at).toBe(
        category.startsWith('L') || category.startsWith('S'),
      );
    }
  });

  it('judges by the same Unicode version as the identifier tables', () => {
    expect(UNICODE_VERSION).toBe(IDENTIFIER_UNICODE_VERSION);
  });

  it("judges by a caller's source where one is passed", () => {
    const regex = parseRegex('\\p{Nd}+', (cp) => (cp === 0x61 ? 'Nd' : generalCategory(cp)));
    expect(regex.matches('a1a')).toBe(true);
    expect(parseRegex('\\p{Nd}+').matches('a1a')).toBe(false);
  });

  it("refuses what the engine refuses, with the engine's own error", () => {
    expect(() => parseRegex('\\d')).toThrow(TsonRegexSyntaxError);
    expect(() => parseRegex('a{200000}')).toThrow(TsonRegexSyntaxError);
    let caught: unknown;
    try {
      parseWithHost('(');
    } catch (error) {
      caught = error;
    }
    // One class, whichever door the pattern came through.
    expect(caught).toBeInstanceOf(TsonRegexSyntaxError);
  });

  it('matches as the engine does where no category is named', () => {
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
