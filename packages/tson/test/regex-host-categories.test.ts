import { describe, expect, it } from 'vitest';
import { hostGeneralCategory } from '../src/regex/hostCategories.js';
import { parseRegex } from '../src/regex/index.js';
import { REGEX_CATEGORIES } from '../src/regex/regexCategory.js';

const LEAVES = REGEX_CATEGORIES.filter((name) => name.length === 2);

function hostHas(category: string, codePoint: number): boolean {
  return new RegExp(`^\\p{gc=${category}}$`, 'u').test(String.fromCodePoint(codePoint));
}

/**
 * The source of general categories a pattern is judged by when its caller passes none: the host's
 * own Unicode data, answered in the two-letter aliases a source speaks.
 */
describe("the host's general categories", () => {
  it('answers a code point of every two-letter category with that category', () => {
    // Each of these has had its category since before Unicode 15.0.
    const samples: Readonly<Record<string, number>> = {
      ...{ Lu: 0x0041, Ll: 0x0061, Lt: 0x01c5, Lm: 0x02b0, Lo: 0x05d0 },
      ...{ Mn: 0x0300, Mc: 0x0903, Me: 0x20dd },
      ...{ Nd: 0x0030, Nl: 0x2160, No: 0x00b2 },
      ...{ Pc: 0x005f, Pd: 0x002d, Ps: 0x0028, Pe: 0x0029, Pi: 0x00ab, Pf: 0x00bb, Po: 0x0021 },
      ...{ Zs: 0x0020, Zl: 0x2028, Zp: 0x2029 },
      ...{ Sm: 0x002b, Sc: 0x0024, Sk: 0x005e, So: 0x00a9 },
      ...{ Cc: 0x0007, Cf: 0x00ad, Cn: 0xffff, Co: 0xe000 },
    };
    expect(Object.keys(samples).sort()).toEqual([...LEAVES].sort());
    for (const [category, codePoint] of Object.entries(samples)) {
      expect(hostGeneralCategory(codePoint), category).toBe(category);
      expect(hostGeneralCategory(codePoint), `${category}, asked again`).toBe(category);
    }
  });

  it('answers the first and the last code point, and code points beyond the first plane', () => {
    expect(hostGeneralCategory(0)).toBe('Cc');
    expect(hostGeneralCategory(0x10ffff)).toBe('Cn');
    expect(hostGeneralCategory(0x1f600)).toBe('So');
    expect(hostGeneralCategory(0x10400)).toBe('Lu');
    expect(hostGeneralCategory(0xf0000)).toBe('Co');
  });

  it('answers Cs for a surrogate and for a number that is no code point', () => {
    for (const value of [0xd800, 0xdbff, 0xdc00, 0xdfff, -1, 0x110000, 0.5, Number.NaN]) {
      expect(hostGeneralCategory(value), String(value)).toBe('Cs');
    }
  });

  it("answers as the host's own category escapes do, over every scalar value", () => {
    // One expression a category, run over the whole code space, rather than one a code point.
    const tests = LEAVES.map((name) => [name, new RegExp(`^\\p{gc=${name}}$`, 'u')] as const);
    const byName = new Map<string, RegExp>(tests);
    const wrong: string[] = [];
    for (let cp = 0; cp <= 0x10ffff && wrong.length < 8; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const answer = hostGeneralCategory(cp);
      if (byName.get(answer)?.test(String.fromCodePoint(cp)) !== true) {
        wrong.push(`U+${cp.toString(16)} answered ${answer}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('is what a pattern is judged by when its caller passes no source', () => {
    for (const codePoint of [0x41, 0x61, 0x30, 0x5d0, 0x2160, 0x20, 0x1f600, 0xe000, 0x378]) {
      const input = String.fromCodePoint(codePoint);
      for (const category of ['Lu', 'L', 'Nd', 'N', 'So', 'Co', 'Cn', 'C']) {
        const expected =
          category.length === 2
            ? hostHas(category, codePoint)
            : LEAVES.some((leaf) => leaf.startsWith(category) && hostHas(leaf, codePoint));
        expect(parseRegex(`\\p{${category}}`).matches(input), `${category} ${input}`).toBe(
          expected,
        );
        expect(parseRegex(`[\\P{${category}}]`).matches(input), `not ${category} ${input}`).toBe(
          !expected,
        );
      }
    }
  });
});
