import { describe, expect, it } from 'vitest';
import {
  isEnclosingMark,
  isFormatControl,
  isLetter,
  isNonSpacingMark,
} from '../../src/unicode/general-category.js';
import {
  JOINING_TABLES_UNICODE_VERSION,
  isExplicitlyNotTransparent,
  isExplicitlyTransparent,
  isLeftJoining,
  isNonzeroCombiningClass,
  isRightJoining,
  isVirama,
  isVowelDependent,
} from '../../src/unicode/joining-tables.js';
import { UNICODE_VERSIONS } from '../../src/unicode/version.js';

// The properties of UTS #39 §3.1.1.1's contexts for the joining controls: three no host answers,
// carried at the newest Unicode version, and General_Category, which the host answers.

describe('the joining tables', () => {
  it('are of the newest Unicode version carried', () => {
    expect(JOINING_TABLES_UNICODE_VERSION).toBe(UNICODE_VERSIONS[UNICODE_VERSIONS.length - 1]);
  });

  it('give Joining_Type for Arabic letters', () => {
    expect(isLeftJoining(0x0628)).toBe(true); // BEH, dual joining
    expect(isRightJoining(0x0628)).toBe(true);
    expect(isLeftJoining(0x0627)).toBe(false); // ALEF, right joining
    expect(isRightJoining(0x0627)).toBe(true);
    expect(isLeftJoining(0x61)).toBe(false);
    expect(isRightJoining(0x61)).toBe(false);
  });

  it('carry Transparent as the exceptions to the General_Category default', () => {
    // U+180E MONGOLIAN VOWEL SEPARATOR is Cf and not Transparent.
    expect(isFormatControl(0x180e)).toBe(true);
    expect(isExplicitlyNotTransparent(0x180e)).toBe(true);
    // U+0301 is Mn, Transparent by the default, and needs no entry.
    expect(isNonSpacingMark(0x0301)).toBe(true);
    expect(isExplicitlyTransparent(0x0301)).toBe(false);
    expect(isExplicitlyNotTransparent(0x0301)).toBe(false);
  });

  it('give the combining classes and the dependent vowels of the conjunct contexts', () => {
    expect(isVirama(0x094d)).toBe(true); // DEVANAGARI SIGN VIRAMA
    expect(isVirama(0x0301)).toBe(false);
    expect(isNonzeroCombiningClass(0x094d)).toBe(true);
    expect(isNonzeroCombiningClass(0x0301)).toBe(true);
    expect(isNonzeroCombiningClass(0x61)).toBe(false);
    expect(isVowelDependent(0x093e)).toBe(true); // DEVANAGARI VOWEL SIGN AA
    expect(isVowelDependent(0x0915)).toBe(false); // DEVANAGARI LETTER KA
  });

  it('hold nothing outside the code points', () => {
    for (const holds of [isLeftJoining, isRightJoining, isVirama, isVowelDependent]) {
      expect(holds(-1)).toBe(false);
      expect(holds(0x110000)).toBe(false);
    }
  });
});

describe("General_Category, over the host's character data", () => {
  it('tells a letter, a mark and a format control', () => {
    expect(isLetter(0x61)).toBe(true);
    expect(isLetter(0x0915)).toBe(true);
    expect(isLetter(0x30)).toBe(false);
    expect(isNonSpacingMark(0x0301)).toBe(true);
    expect(isNonSpacingMark(0x61)).toBe(false);
    expect(isEnclosingMark(0x20dd)).toBe(true);
    expect(isFormatControl(0x200d)).toBe(true);
    expect(isFormatControl(0x61)).toBe(false);
  });

  it('holds nothing for a number that is no code point', () => {
    for (const holds of [isLetter, isNonSpacingMark, isEnclosingMark, isFormatControl]) {
      expect(holds(-1)).toBe(false);
      expect(holds(0x110000)).toBe(false);
      expect(holds(0.5)).toBe(false);
    }
  });
});
