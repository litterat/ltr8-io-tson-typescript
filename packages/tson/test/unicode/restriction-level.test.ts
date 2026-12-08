import { describe, expect, it } from 'vitest';
import { identifierProfile } from '../../src/unicode/identifier-profile.js';
import {
  RESTRICTION_LEVELS,
  recommendedScripts,
  restrictsCharacters,
  restrictsScripts,
  type RestrictionLevel,
  type ScriptCombination,
} from '../../src/unicode/restriction-level.js';
import {
  UNICODE_VERSIONS,
  unicodeOf,
  unicodeRuntime,
  type Unicode,
} from '../../src/unicode/version.js';

// UTS #39 §5.1's resolved script set and §5.2's levels over it, each version by its own rules.
// A character's Script_Extensions is the host's, and the characters here have had theirs since
// before the oldest version carried.

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

/** Latin with U+064B ARABIC FATHATAN, whose Script is Inherited and whose extensions are not. */
const LATIN_FATHATAN = `a${cp(0x64b)}`;
/** U+0780 THAANA LETTER HAA with U+0660 ARABIC-INDIC DIGIT ZERO, which Thaana also uses. */
const THAANA_DIGIT = cp(0x780, 0x660);
/** Han, hiragana and katakana: §5.1 resolves them to Jpan. */
const JAPANESE = cp(0x6f22, 0x3072, 0x3089, 0x30ab, 0x30ca);
/** Latin with U+4E2D, a Han character: Hntl from Unicode 18.0. */
const LATIN_HAN = `a${cp(0x4e2d)}`;
/** Latin with U+3105 BOPOMOFO LETTER B, which §5.1 augments with Hanb. */
const LATIN_BOPOMOFO = `ab${cp(0x3105)}`;
/** Latin with Cyrillic U+0430, the homograph of `admin`. */
const LATIN_CYRILLIC = `${cp(0x430)}dmin`;

const HAN = cp(0x6f22);
const HIRAGANA = cp(0x3072);
const KATAKANA = cp(0x30ab);
const BOPOMOFO = cp(0x3105);
const HANGUL = cp(0xd55c);
const DEVANAGARI = cp(0x915);
const THAI = cp(0xe01);
const GREEK = cp(0x3b1);
const MONGOLIAN = cp(0x1820);
/** U+0378 and U+0379, which no version assigns. */
const UNASSIGNED = cp(0x378);
const UNASSIGNED_TOO = cp(0x379);

const SIXTEEN = unicodeOf('16.0');

const EVERY: readonly Unicode[] = UNICODE_VERSIONS.map(unicodeOf);

function atLeast(found: RestrictionLevel, level: RestrictionLevel): boolean {
  return RESTRICTION_LEVELS.indexOf(found) <= RESTRICTION_LEVELS.indexOf(level);
}

/** Text beside every pair of adjacent levels, and the cases below. */
const CORPUS: readonly string[] = [
  '',
  'admin_1',
  ' ',
  `caf${cp(0xe9)}`,
  `${cp(0x438, 0x43c, 0x44f)}_1`,
  LATIN_FATHATAN,
  cp(0x628, 0x64b),
  THAANA_DIGIT,
  JAPANESE,
  cp(0x306d, 0x30ac),
  LATIN_HAN,
  LATIN_BOPOMOFO,
  LATIN_CYRILLIC,
  `ab${HAN}${HIRAGANA}${KATAKANA}`,
  `ab${HAN}${BOPOMOFO}`,
  `ab${HAN}${HANGUL}`,
  `ab${HANGUL}`,
  `ab${HIRAGANA}`,
  `ab${HIRAGANA}${HANGUL}`,
  `ab${BOPOMOFO}${HIRAGANA}`,
  `ab${HANGUL}${BOPOMOFO}`,
  `ab${DEVANAGARI}`,
  `ab${DEVANAGARI}${cp(0x93e)}`,
  `ab${THAI}`,
  `ab${GREEK}`,
  `ab${DEVANAGARI}${THAI}`,
  `ab${MONGOLIAN}`,
  `${DEVANAGARI}${THAI}`,
  `ab${DEVANAGARI}${THAI}${GREEK}`,
  `a${UNASSIGNED}`,
  `${UNASSIGNED}${UNASSIGNED_TOO}`,
  cp(0x10380, 0xce6),
  cp(0x640),
  `a${cp(0x640)}`,
  cp(0x1c0),
  `1${cp(0x660)}`,
  `${cp(0x1f600)}a`,
  '\ud800',
  'a\udc00',
  `${cp(0x5d0, 0x5d1)}c`,
  `${cp(0x4e2d, 0x6587)}ABC`,
  cp(0x410, 0x412, 0x421),
];

describe('the resolved script set (UTS #39 §5.1)', () => {
  it.each(EVERY)(
    'gives an Inherited mark its extensions and not every script, $version',
    (unicode) => {
      expect(unicode.admits('SINGLE_SCRIPT', LATIN_FATHATAN)).toBe(false);
      // Arabic with its own mark.
      expect(unicode.admits('SINGLE_SCRIPT', cp(0x628, 0x64b))).toBe(true);
    },
  );

  it.each(EVERY)('joins a character shared by scripts to each of them, $version', (unicode) => {
    expect(unicode.admits('SINGLE_SCRIPT', THAANA_DIGIT)).toBe(true);
  });

  it.each(EVERY)('makes Han with kana one script, $version', (unicode) => {
    expect(unicode.admits('SINGLE_SCRIPT', JAPANESE)).toBe(true);
    // Hiragana with katakana.
    expect(unicode.admits('SINGLE_SCRIPT', cp(0x306d, 0x30ac))).toBe(true);
  });

  it('makes Latin with Han one script from Unicode 18.0', () => {
    // UTS #39 Revision 34, for 18.0, augments Latin and Han with Hntl; the revision for 17.0
    // does not.
    expect(unicodeOf('17.0').admits('SINGLE_SCRIPT', LATIN_HAN)).toBe(false);
    expect(unicodeOf('18.0').admits('SINGLE_SCRIPT', LATIN_HAN)).toBe(true);
    expect(unicodeOf('17.0').admits('HIGHLY_RESTRICTIVE', LATIN_HAN)).toBe(true);
  });

  it("judges Latin with Han at the host's version by that version", () => {
    const runtime = unicodeRuntime();
    expect(runtime.admits('SINGLE_SCRIPT', LATIN_HAN)).toBe(runtime.version === '18.0');
  });

  it('puts an unassigned code point in the script Unknown', () => {
    // §5.1 treats Zzzz as a script value like any other, and only Zyyy and Zinh as every script.
    expect(SIXTEEN.admits('SINGLE_SCRIPT', `a${UNASSIGNED}`)).toBe(false);
    expect(SIXTEEN.admits('SINGLE_SCRIPT', `${UNASSIGNED}${UNASSIGNED_TOO}`)).toBe(true);
  });
});

describe('the Recommended scripts (UAX #31 Table 5)', () => {
  it.each(UNICODE_VERSIONS)('are the table of %s', (version) => {
    const recommended = recommendedScripts(version);
    expect(recommended).toHaveLength(version === '16.0' ? 31 : 30);
    expect(new Set(recommended).size).toBe(recommended.length);
    for (const script of ['Common', 'Inherited', 'Latin', 'Han', 'Tibetan']) {
      expect(recommended).toContain(script);
    }
  });

  it('hold Bopomofo to 16.0, and Latin with it is Highly Restrictive in every version', () => {
    // Bopomofo is Limited Use from 17.0 (UAX #31 Revision 43), and Latin with it is admitted at
    // both: §5.1 augments Bopomofo with Hanb, so Latin with Hanb covers it already.
    expect(recommendedScripts('16.0')).toContain('Bopomofo');
    expect(recommendedScripts('17.0')).not.toContain('Bopomofo');
    for (const unicode of [unicodeOf('16.0'), unicodeOf('17.0'), unicodeRuntime()]) {
      expect(unicode.admits('SINGLE_SCRIPT', LATIN_BOPOMOFO)).toBe(false);
      expect(unicode.admits('HIGHLY_RESTRICTIVE', LATIN_BOPOMOFO)).toBe(true);
      expect(unicode.admits('MODERATELY_RESTRICTIVE', LATIN_BOPOMOFO)).toBe(true);
    }
  });
});

describe('the restriction levels (UTS #39 §5.2)', () => {
  it.each(EVERY)(
    'Highly Restrictive admits Latin with each of its writing systems, $version',
    (unicode) => {
      for (const text of [
        `ab${HAN}${HIRAGANA}${KATAKANA}`,
        `ab${HAN}${BOPOMOFO}`,
        `ab${HAN}${HANGUL}`,
        `ab${HANGUL}`,
        `ab${HIRAGANA}`,
      ]) {
        expect(unicode.admits('SINGLE_SCRIPT', text), text).toBe(false);
        expect(unicode.admits('HIGHLY_RESTRICTIVE', text), text).toBe(true);
      }
      for (const text of [
        `ab${HIRAGANA}${HANGUL}`,
        `ab${BOPOMOFO}${HIRAGANA}`,
        `ab${HANGUL}${BOPOMOFO}`,
        LATIN_CYRILLIC,
        `ab${DEVANAGARI}`,
      ]) {
        expect(unicode.admits('HIGHLY_RESTRICTIVE', text), text).toBe(false);
      }
    },
  );

  it.each(EVERY)(
    'Moderately Restrictive admits Latin with one Recommended script but Cyrillic and Greek, $version',
    (unicode) => {
      const level = 'MODERATELY_RESTRICTIVE';
      expect(unicode.admits(level, `ab${DEVANAGARI}${cp(0x93e)}`)).toBe(true);
      expect(unicode.admits(level, `ab${THAI}`)).toBe(true);
      expect(unicode.admits(level, LATIN_CYRILLIC)).toBe(false);
      expect(unicode.admits(level, `ab${GREEK}`)).toBe(false);
      // Two others.
      expect(unicode.admits(level, `ab${DEVANAGARI}${THAI}`)).toBe(false);
      // Mongolian is not Recommended.
      expect(unicode.admits(level, `ab${MONGOLIAN}`)).toBe(false);
      // Two others and no Latin.
      expect(unicode.admits(level, `${DEVANAGARI}${THAI}`)).toBe(false);
    },
  );

  it.each(EVERY)('run from the least permissive to the most, $version', (unicode) => {
    expect(unicode.admits('ASCII_ONLY', 'admin_1')).toBe(true);
    expect(unicode.admits('ASCII_ONLY', `caf${cp(0xe9)}`)).toBe(false);
    expect(unicode.admits('SINGLE_SCRIPT', `caf${cp(0xe9)}`)).toBe(true);
    // Cyrillic with Common.
    expect(unicode.admits('SINGLE_SCRIPT', `${cp(0x438, 0x43c, 0x44f)}_1`)).toBe(true);
    expect(unicode.admits('SINGLE_SCRIPT', LATIN_CYRILLIC)).toBe(false);
    for (const level of ['MINIMALLY_RESTRICTIVE', 'UNRESTRICTED'] as const) {
      expect(unicode.admits(level, LATIN_CYRILLIC)).toBe(true);
      expect(unicode.admits(level, `ab${DEVANAGARI}${THAI}${GREEK}`)).toBe(true);
    }
  });

  it('restrict scripts below level 5, and characters below level 6', () => {
    expect(RESTRICTION_LEVELS.map(restrictsScripts)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(RESTRICTION_LEVELS.map(restrictsCharacters)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
  });
});

describe('combinations admitted beside a level', () => {
  const russian: readonly ScriptCombination[] = [['Latin', 'Cyrillic']];

  it('are judged by coverage', () => {
    expect(SIXTEEN.admits('HIGHLY_RESTRICTIVE', LATIN_CYRILLIC, russian)).toBe(true);
    expect(SIXTEEN.admits('SINGLE_SCRIPT', `${LATIN_CYRILLIC}_1`, russian)).toBe(true);
    expect(SIXTEEN.admits('HIGHLY_RESTRICTIVE', `${LATIN_CYRILLIC}${GREEK}`, russian)).toBe(false);
    expect(SIXTEEN.admits('SINGLE_SCRIPT', LATIN_FATHATAN, [['Greek'], ['Latin', 'Syriac']])).toBe(
      true,
    );
    expect(SIXTEEN.admits('SINGLE_SCRIPT', LATIN_FATHATAN, [['Latin']])).toBe(false);
    expect(SIXTEEN.admits('ASCII_ONLY', LATIN_CYRILLIC, russian)).toBe(false);
  });

  it('are nothing where none is given', () => {
    expect(SIXTEEN.admits('HIGHLY_RESTRICTIVE', LATIN_CYRILLIC, [])).toBe(false);
    expect(SIXTEEN.admits('HIGHLY_RESTRICTIVE', LATIN_CYRILLIC)).toBe(false);
  });

  it('do not cover a lone surrogate, which is of no script', () => {
    const latinWithHan: readonly ScriptCombination[] = [['Latin', 'Han']];
    for (const unicode of EVERY) {
      // U+20000 is a Han ideograph of two units: half of it is a lone surrogate.
      const half = `a${cp(0x20000).slice(0, 1)}`;
      expect(unicode.restrictionLevel(half)).toBe('MINIMALLY_RESTRICTIVE');
      expect(unicode.scripts(half)).toEqual(['Latin', 'Unknown']);
      expect(unicode.admits('HIGHLY_RESTRICTIVE', half)).toBe(false);
      expect(unicode.admits('SINGLE_SCRIPT', half, latinWithHan)).toBe(false);
      expect(unicode.admits('SINGLE_SCRIPT', `a${cp(0x20000)}`, latinWithHan)).toBe(true);
    }
  });
});

describe('the restriction level of a text', () => {
  it.each(EVERY)('is the tightest level that admits it, $version', (unicode) => {
    for (const text of CORPUS) {
      for (let from = 0; from <= text.length; from++) {
        const part = text.slice(from);
        const found = unicode.restrictionLevel(part);
        for (const level of RESTRICTION_LEVELS) {
          expect(unicode.admits(level, part), `${part} at ${level}`).toBe(atLeast(found, level));
        }
      }
    }
  });

  it.each(EVERY)('names each script level and never Unrestricted, $version', (unicode) => {
    expect(unicode.restrictionLevel('')).toBe('ASCII_ONLY');
    expect(unicode.restrictionLevel('admin_1')).toBe('ASCII_ONLY');
    expect(unicode.restrictionLevel(`caf${cp(0xe9)}`)).toBe('SINGLE_SCRIPT');
    expect(unicode.restrictionLevel(JAPANESE)).toBe('SINGLE_SCRIPT');
    expect(unicode.restrictionLevel(`ab${HAN}${HIRAGANA}${KATAKANA}`)).toBe('HIGHLY_RESTRICTIVE');
    expect(unicode.restrictionLevel(`ab${DEVANAGARI}${cp(0x93e)}`)).toBe('MODERATELY_RESTRICTIVE');
    expect(unicode.restrictionLevel(LATIN_CYRILLIC)).toBe('MINIMALLY_RESTRICTIVE');
    const name = `id_${LATIN_CYRILLIC}`;
    expect(unicode.restrictionLevel(name)).toBe('MINIMALLY_RESTRICTIVE');
    expect(unicode.restrictionLevel(name.slice(3, 4))).toBe('SINGLE_SCRIPT');
    expect(unicode.restrictionLevel(name.slice(4))).toBe('ASCII_ONLY');
    for (const text of CORPUS) {
      expect(unicode.restrictionLevel(text), text).not.toBe('UNRESTRICTED');
    }
  });

  it('is of its scripts alone, and every level but the last restricts characters', () => {
    // U+01C0 LATIN LETTER DENTAL CLICK is Latin and not Identifier_Status=Allowed.
    const click = `abc${cp(0x1c0)}`;
    expect(SIXTEEN.admits('SINGLE_SCRIPT', click)).toBe(true);
    expect(SIXTEEN.isIdentifierAllowed(0x1c0)).toBe(false);
    expect(SIXTEEN.restrictionLevel(click)).toBe('SINGLE_SCRIPT');
  });
});

describe('a level entire: its scripts and no restricted character', () => {
  const plain = identifierProfile();
  const adding = identifierProfile({ continueAdd: cp(0x1c0) });

  it.each(EVERY)(
    'is the level of the scripts unless a character is restricted, $version',
    (unicode) => {
      for (const profile of [plain, adding]) {
        for (const text of CORPUS) {
          const restricted = unicode.restrictedCharacter(text, profile) !== undefined;
          const found = unicode.restrictionLevel(text, profile);
          expect(found, text).toBe(restricted ? 'UNRESTRICTED' : unicode.restrictionLevel(text));
          for (const level of RESTRICTION_LEVELS) {
            const what = `${text} at ${level}`;
            expect(unicode.admits(level, text, profile), what).toBe(
              unicode.admits(level, text) && !(restricted && restrictsCharacters(level)),
            );
            expect(unicode.admits(level, text, profile), what).toBe(atLeast(found, level));
          }
        }
      }
    },
  );

  it('leaves a restricted character Unrestricted alone, unless the profile adds it', () => {
    const click = `abc${cp(0x1c0)}`;
    expect(SIXTEEN.admits('SINGLE_SCRIPT', click, plain)).toBe(false);
    expect(SIXTEEN.admits('MINIMALLY_RESTRICTIVE', click, plain)).toBe(false);
    expect(SIXTEEN.admits('UNRESTRICTED', click, plain)).toBe(true);
    expect(SIXTEEN.restrictionLevel(click, plain)).toBe('UNRESTRICTED');
    expect(SIXTEEN.admits('SINGLE_SCRIPT', click, adding)).toBe(true);
    expect(SIXTEEN.restrictionLevel(click, adding)).toBe('SINGLE_SCRIPT');
    expect(SIXTEEN.admits('ASCII_ONLY', 'a b', plain)).toBe(false);
    expect(SIXTEEN.restrictionLevel(LATIN_CYRILLIC, plain)).toBe('MINIMALLY_RESTRICTIVE');
  });
});

describe('the scripts of a text', () => {
  it('are the union of its extensions, a Common or Inherited character leaving none', () => {
    expect(new Set(SIXTEEN.scripts(LATIN_FATHATAN))).toEqual(
      new Set(SIXTEEN.scriptExtensions(0x64b)).add('Latin'),
    );
    expect(SIXTEEN.scriptExtensions(0x64b)).toEqual(expect.arrayContaining(['Arabic', 'Syriac']));
    expect(SIXTEEN.scripts(`${LATIN_CYRILLIC} 1`)).toEqual(['Cyrillic', 'Latin']);
    expect(SIXTEEN.scripts('1 _')).toEqual([]);
    expect(SIXTEEN.scripts(LATIN_CYRILLIC.slice(1))).toEqual(['Latin']);
  });
});
