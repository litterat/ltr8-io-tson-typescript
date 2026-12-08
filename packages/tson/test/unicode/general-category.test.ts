import { describe, expect, it } from 'vitest';
import {
  GENERAL_CATEGORY_UNICODE_VERSION,
  generalCategory,
} from '../../src/unicode/general-category.js';
import { UNICODE_VERSION } from '../../src/unicode/xid.js';

const hostUnicodeVersion: string | undefined = (
  globalThis as { process?: { versions?: { unicode?: string } } }
).process?.versions?.unicode;

const describeIfHostMatches =
  hostUnicodeVersion === GENERAL_CATEGORY_UNICODE_VERSION ? describe : describe.skip;

const MAX_CODE_POINT = 0x10ffff;

function isSurrogate(codePoint: number): boolean {
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

/** The 29 values of General_Category a scalar value can have. */
const CATEGORIES: readonly string[] = [
  ...['Lu', 'Ll', 'Lt', 'Lm', 'Lo'],
  ...['Mn', 'Mc', 'Me'],
  ...['Nd', 'Nl', 'No'],
  ...['Pc', 'Pd', 'Ps', 'Pe', 'Pi', 'Pf', 'Po'],
  ...['Zs', 'Zl', 'Zp'],
  ...['Sm', 'Sc', 'Sk', 'So'],
  ...['Cc', 'Cf', 'Cn', 'Co'],
];

describe('the General_Category tables', () => {
  it('record the Unicode version the identifier tables do', () => {
    expect(GENERAL_CATEGORY_UNICODE_VERSION).toBe(UNICODE_VERSION);
  });

  it('place representative code points in the right category', () => {
    expect(generalCategory(0x41)).toBe('Lu'); // A
    expect(generalCategory(0x61)).toBe('Ll'); // a
    expect(generalCategory(0x01c5)).toBe('Lt'); // DŽ titlecase
    expect(generalCategory(0x30)).toBe('Nd'); // 0
    expect(generalCategory(0x2160)).toBe('Nl'); // Roman numeral one
    expect(generalCategory(0x20)).toBe('Zs'); // space
    expect(generalCategory(0x09)).toBe('Cc'); // tab
    expect(generalCategory(0x24)).toBe('Sc'); // dollar sign
    expect(generalCategory(0x2d)).toBe('Pd'); // hyphen-minus
    expect(generalCategory(0x0301)).toBe('Mn'); // combining acute
  });

  it('answer Cn for an unassigned code point', () => {
    // U+0378 is unassigned in every Unicode version this port has seen. A table of assigned
    // characters alone would leave the whole unassigned space without an answer.
    expect(generalCategory(0x0378)).toBe('Cn');
    expect(generalCategory(0xffff)).toBe('Cn'); // a noncharacter, and so for ever
  });

  it('answer code points beyond the first plane, and the ends of the code space', () => {
    expect(generalCategory(0x10400)).toBe('Lu');
    expect(generalCategory(0x1f600)).toBe('So'); // an emoji
    expect(generalCategory(0xf0000)).toBe('Co');
    expect(generalCategory(0)).toBe('Cc');
    expect(generalCategory(MAX_CODE_POINT)).toBe('Cn');
  });

  it('answer Cs for a surrogate and for a number that is no code point', () => {
    for (const value of [0xd800, 0xdbff, 0xdc00, 0xdfff, -1, MAX_CODE_POINT + 1]) {
      expect(generalCategory(value), String(value)).toBe('Cs');
    }
  });

  it('answer every scalar value with one of the 29 categories, and use every one', () => {
    // Every scalar value has exactly one general category, and none has the surrogates'.
    const known = new Set(CATEGORIES);
    const used = new Set<string>();
    const wrong: string[] = [];
    for (let cp = 0; cp <= MAX_CODE_POINT && wrong.length < 8; cp++) {
      if (isSurrogate(cp)) continue;
      const category = generalCategory(cp);
      used.add(category);
      if (!known.has(category)) wrong.push(`U+${cp.toString(16)} answered ${category}`);
    }
    expect(wrong).toEqual([]);
    expect([...used].sort()).toEqual([...CATEGORIES].sort());
  });
});

describeIfHostMatches(
  `the General_Category tables against host Unicode ${GENERAL_CATEGORY_UNICODE_VERSION}`,
  () => {
    // Runs only when the host's Unicode version matches the tables'. A mismatch is a real
    // condition, not a failure — Node builds of the same age ship different versions.

    it('match the host at every scalar value', () => {
      // The table's answer being one category, and the host agreeing that the code point is in
      // it, is the host's whole answer too: a code point has one.
      const tests = new Map(
        CATEGORIES.map((name) => [name, new RegExp(`^\\p{General_Category=${name}}$`, 'u')]),
      );
      const mismatches: string[] = [];
      for (let cp = 0; cp <= MAX_CODE_POINT && mismatches.length < 8; cp++) {
        if (isSurrogate(cp)) continue;
        const category = generalCategory(cp);
        if (tests.get(category)?.test(String.fromCodePoint(cp)) !== true) {
          mismatches.push(`U+${cp.toString(16)} answered ${category}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  },
);
