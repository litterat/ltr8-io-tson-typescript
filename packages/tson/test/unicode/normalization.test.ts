import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hostProperty } from '../../src/unicode/host.js';
import {
  applyNormalization,
  asciiLowercase,
  describeToken,
  holdsNormalization,
  nfkcCasefold,
  nfkcCasefoldOf,
} from '../../src/unicode/normalization.js';

// [TSON-SCHEMA] §5.5: a text value is its token's text put into the type's `normalization` form.
// Built from code points where a literal would be unreviewable.

const KELVIN = 'K';
const FULL_WIDTH_C = 'Ｃ';
const SOFT_HYPHEN = '­';

describe('applyNormalization -- the five forms (§5.5)', () => {
  it('NONE keeps the text as written', () => {
    expect(applyNormalization('NONE', 'Café')).toBe('Café');
  });

  it('NFC puts the text into Normalization Form C', () => {
    expect(applyNormalization('NFC', 'café')).toBe('café');
  });

  it('NFKC folds compatibility variants to their ordinary forms, then composes', () => {
    expect(applyNormalization('NFKC', 'ﬁ')).toBe('fi');
    expect(applyNormalization('NFKC', FULL_WIDTH_C)).toBe('C');
    // A decomposed compatibility character is composed in the same step.
    expect(applyNormalization('NFKC', 'é①')).toBe('é1');
  });

  it('NFKC_CASEFOLD is NFKC, a full case fold, and the default ignorables removed', () => {
    expect(applyNormalization('NFKC_CASEFOLD', 'Content-Type')).toBe('content-type');
    expect(applyNormalization('NFKC_CASEFOLD', `${FULL_WIDTH_C}ontent-Type`)).toBe('content-type');
    expect(applyNormalization('NFKC_CASEFOLD', `${KELVIN}eep-Alive`)).toBe('keep-alive');
    expect(applyNormalization('NFKC_CASEFOLD', 'Straße')).toBe('strasse');
    expect(applyNormalization('NFKC_CASEFOLD', `a${SOFT_HYPHEN}b`)).toBe('ab');
    // U+0130 folds to `i` plus a combining dot, which NFC leaves decomposed.
    expect(applyNormalization('NFKC_CASEFOLD', 'İ')).toBe('i̇');
  });

  it('ASCII_CASEFOLD maps A-Z and nothing else (§5.5)', () => {
    expect(applyNormalization('ASCII_CASEFOLD', 'Content-Type')).toBe('content-type');
    // No Unicode normalization runs: a full-width or Kelvin-sign spelling stays distinct.
    expect(applyNormalization('ASCII_CASEFOLD', `${FULL_WIDTH_C}ontent-Type`)).toBe(
      `${FULL_WIDTH_C}ontent-type`,
    );
    expect(applyNormalization('ASCII_CASEFOLD', `${KELVIN}eep-Alive`)).toBe(`${KELVIN}eep-alive`);
    expect(asciiLowercase('ÀB')).toBe('Àb');
  });

  it('returns the same string when it already is in the form', () => {
    for (const form of ['NONE', 'NFC', 'NFKC', 'NFKC_CASEFOLD', 'ASCII_CASEFOLD'] as const) {
      expect(holdsNormalization(form, 'abc-123')).toBe(true);
    }
    expect(holdsNormalization('NFKC_CASEFOLD', 'Abc')).toBe(false);
    expect(holdsNormalization('ASCII_CASEFOLD', 'abc')).toBe(true);
  });

  it('judges a supplementary character as one code point, not two UTF-16 units', () => {
    // U+1D400 MATHEMATICAL BOLD CAPITAL A -> `a`
    expect(nfkcCasefold('\u{1d400}b')).toBe('ab');
  });
});

describe('describeToken -- how a refusal names a token (§5.5)', () => {
  it('names the written spelling alone when the form did not change it', () => {
    expect(describeToken('put', 'put', 'NFKC_CASEFOLD')).toBe("'put'");
  });

  it('names the written spelling and then the value it was read as when the form changed it', () => {
    expect(describeToken('PUT', 'put', 'NFKC_CASEFOLD')).toBe(
      "'PUT' (read as 'put' under NFKC_CASEFOLD)",
    );
  });
});

describe("NFKC_Casefold, derived from the host's normalization and case mappings", () => {
  it('names the Kelvin sign and a soft hyphen', () => {
    expect(nfkcCasefoldOf(0x212a)).toBe('k');
    expect(nfkcCasefoldOf(0xad)).toBe('');
    expect(nfkcCasefoldOf(0x61)).toBeUndefined();
    expect(nfkcCasefoldOf(0xfb01)).toBe('fi');
  });

  it('folds where uppercasing and then lowercasing would not', () => {
    expect(nfkcCasefoldOf(0x1e9e)).toBe('ss'); // capital sharp s, which takes a second pass
    expect(nfkcCasefoldOf(0xdf)).toBe('ss');
    expect(nfkcCasefoldOf(0x3c2)).toBe('\u03c3'); // final sigma
    expect(nfkcCasefoldOf(0x131)).toBeUndefined(); // dotless i folds to itself
    expect(nfkcCasefoldOf(0x13a0)).toBeUndefined(); // a Cherokee capital is its own fold
    expect(nfkcCasefoldOf(0xab70)).toBe('\u13a0'); // and its small letter folds to it
    expect(nfkcCasefoldOf(0x13f8)).toBe('\u13f0');
  });

  // `DerivedNormalizationProps.txt` states the property for the newest Unicode version carried.
  // A character's value never changes once it is assigned, so the host is held to the file for
  // every code point the host assigns. The file is the reference library's, so this skips
  // without it.
  const file = fileURLToPath(
    new URL(
      '../../../../.references/ltr8-unicode-identifier-java/src/tables/resources/io/ltr8/unicode/identifier/ucd/18.0.0/DerivedNormalizationProps.txt',
      import.meta.url,
    ),
  );
  it.skipIf(!existsSync(file))(
    "is the Unicode data file's NFKC_CF for every code point the host assigns",
    () => {
      const stated = new Map<number, string>();
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        const [range, property, value] = line
          .replace(/#.*/, '')
          .split(';')
          .map((field) => field.trim());
        if (property !== 'NFKC_CF' || range === undefined) continue;
        const [low, high] = range.split('..').map((hex) => parseInt(hex, 16));
        const mapped = (value ?? '')
          .split(/\s+/)
          .filter((hex) => hex !== '')
          .map((hex) => String.fromCodePoint(parseInt(hex, 16)))
          .join('');
        for (let cp = low ?? 0; cp <= (high ?? low ?? 0); cp++) stated.set(cp, mapped);
      }
      expect(stated.size).toBeGreaterThan(10000);

      const unassigned = hostProperty('Cn');
      const disagreements: string[] = [];
      for (let cp = 0; cp <= 0x10ffff; cp++) {
        if ((cp >= 0xd800 && cp <= 0xdfff) || unassigned(cp)) continue;
        if (nfkcCasefoldOf(cp) !== stated.get(cp)) disagreements.push(cp.toString(16));
      }
      expect(disagreements.slice(0, 10)).toEqual([]);
    },
  );
});
