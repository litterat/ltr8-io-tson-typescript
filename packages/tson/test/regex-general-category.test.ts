import { describe, expect, it } from 'vitest';
import { parseRegex } from '../src/regex/index.js';
import { REGEX_CATEGORIES } from '../src/regex/regexCategory.js';

/**
 * Every category RFC 9485's `IsCategory` admits, judged by the host against one code point of
 * each two-letter category. Each code point's category is the same in every Unicode version from
 * 15.0 on, so the expectations hold whichever version the host carries.
 */
describe('the I-Regexp general categories', () => {
  const samples: Readonly<Record<string, number>> = {
    ...{ Lu: 0x0041, Ll: 0x0061, Lt: 0x01c5, Lm: 0x02b0, Lo: 0x05d0 },
    ...{ Mn: 0x0300, Mc: 0x0903, Me: 0x20dd },
    ...{ Nd: 0x0030, Nl: 0x2160, No: 0x00b2 },
    ...{ Pc: 0x005f, Pd: 0x002d, Ps: 0x0028, Pe: 0x0029, Pi: 0x00ab, Pf: 0x00bb, Po: 0x0021 },
    ...{ Zs: 0x0020, Zl: 0x2028, Zp: 0x2029 },
    ...{ Sm: 0x002b, Sc: 0x0024, Sk: 0x005e, So: 0x00a9 },
    ...{ Cc: 0x0007, Cf: 0x00ad, Cn: 0xffff, Co: 0xe000 },
  };

  it('each match exactly their own code points', () => {
    expect(REGEX_CATEGORIES).toHaveLength(Object.keys(samples).length + 7);
    for (const category of REGEX_CATEGORIES) {
      const within = parseRegex(`\\p{${category}}`);
      const outside = parseRegex(`\\P{${category}}`);
      for (const [name, codePoint] of Object.entries(samples)) {
        const member = name.startsWith(category);
        const input = String.fromCodePoint(codePoint);
        expect(within.matches(input), `${category} against ${name}`).toBe(member);
        expect(outside.matches(input), `${category} against ${name}`).toBe(!member);
      }
    }
  });
});
