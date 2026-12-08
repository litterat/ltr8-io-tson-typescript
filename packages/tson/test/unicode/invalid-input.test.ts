import { describe, expect, it } from 'vitest';
import { isFormatControl, isLetter } from '../../src/unicode/general-category.js';
import {
  identifierEnd,
  identifierProfile,
  identifierViolation,
  profileAdds,
  profileAdmits,
  profileContinue,
  profileMedial,
  profileStart,
} from '../../src/unicode/identifier-profile.js';
import { joinerPermitted, joiningType } from '../../src/unicode/joining-controls.js';
import { isVirama } from '../../src/unicode/joining-tables.js';
import { toNfc } from '../../src/unicode/nfc.js';
import {
  applyNormalization,
  holdsNormalization,
  nfkc,
  nfkcCasefold,
  type Normalization,
} from '../../src/unicode/normalization.js';
import {
  isDefaultIgnorable,
  isPatternWhitespace,
  isWhitespace,
} from '../../src/unicode/properties.js';
import { RESTRICTION_LEVELS } from '../../src/unicode/restriction-level.js';
import {
  UNICODE_VERSIONS,
  unicodeLatest,
  unicodeOf,
  unicodeVersionOf,
} from '../../src/unicode/version.js';
import { isIdContinue, isIdStart, isXidContinue, isXidStart } from '../../src/unicode/xid.js';

// The one rule for input that is not what a function is for: input that is data never throws,
// and where a rule cannot hold the answer is the refusing one; a caller's error throws at once.

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

const UNICODE = unicodeOf('16.0');
const PROFILE = identifierProfile();

/** One profile on each base, so that every branch of membership meets a number that is no code point. */
const PROFILES = [
  PROFILE,
  identifierProfile({ start: 'ID', continue: 'ID', exclude: '_' }),
  identifierProfile({ start: 'ASCII', continue: 'ASCII', medial: '-' }),
  identifierProfile({
    start: 'NONE',
    continue: 'NONE',
    startAdd: '$',
    continueAdd: '$0',
    medial: '.',
  }),
];

const NO_CODE_POINTS = [
  Number.MIN_SAFE_INTEGER,
  -1,
  0x110000,
  Number.MAX_SAFE_INTEGER,
  0.5,
  // Between two code points that have every property asked here.
  0x41 + 0.5,
  0x09 + 0.5,
  0x628 + 0.5,
  // A letter, less two to the thirty-second.
  0x41 - 2 ** 32,
  NaN,
  Infinity,
];

const FORMS: readonly Normalization[] = [
  'NONE',
  'NFC',
  'NFD',
  'NFKC',
  'NFKD',
  'NFKC_CASEFOLD',
  'ASCII_CASEFOLD',
];

/** `ketab-ha`, Persian for "books": ZWNJ at index 4 breaks the cursive connection, as UTS #39 permits. */
const PERSIAN = cp(0x6a9, 0x62a, 0x627, 0x628, 0x200c, 0x647, 0x627);

describe('a number that is no code point', () => {
  it('has no property', () => {
    for (const codePoint of NO_CODE_POINTS) {
      const what = String(codePoint);
      expect(isXidStart(codePoint), what).toBe(false);
      expect(isXidContinue(codePoint), what).toBe(false);
      expect(isIdStart(codePoint), what).toBe(false);
      expect(isIdContinue(codePoint), what).toBe(false);
      expect(isDefaultIgnorable(codePoint), what).toBe(false);
      expect(isWhitespace(codePoint), what).toBe(false);
      expect(isPatternWhitespace(codePoint), what).toBe(false);
      expect(isVirama(codePoint), what).toBe(false);
      expect(isLetter(codePoint), what).toBe(false);
      expect(isFormatControl(codePoint), what).toBe(false);
      expect(joiningType(codePoint), what).toBe('NON_JOINING');
      for (const version of UNICODE_VERSIONS) {
        expect(unicodeOf(version).isIdentifierAllowed(codePoint), what).toBe(false);
        expect(unicodeOf(version).scriptExtensions(codePoint), what).toEqual([]);
      }
      for (const profile of PROFILES) {
        expect(profileAdmits(profile, codePoint), what).toBe(false);
        expect(profileStart(profile, codePoint), what).toBe(false);
        expect(profileContinue(profile, codePoint), what).toBe(false);
        expect(profileMedial(profile, codePoint), what).toBe(false);
        expect(profileAdds(profile, codePoint), what).toBe(false);
      }
    }
  });
});

describe('empty text', () => {
  it('has an answer', () => {
    expect(toNfc('')).toBe('');
    expect(nfkc('')).toBe('');
    expect(nfkcCasefold('')).toBe('');
    expect(UNICODE.skeleton('')).toBe('');
    expect(identifierEnd(PROFILE, '', 0)).toBe(0);
    expect(UNICODE.restrictedCharacter('', PROFILE)).toBeUndefined();
    expect(UNICODE.firstCollision([])).toBeUndefined();
    expect(UNICODE.firstCollision([''])).toBeUndefined();
    expect(UNICODE.firstCollision(['', ''])).toBeUndefined();
    const scope = UNICODE.confusableScope();
    expect(scope.lookAlike('')).toBeUndefined();
    expect(scope.add('')).toBeUndefined();
    expect(scope.add('')).toBeUndefined();
    expect(scope.size()).toBe(1);
    expect(identifierProfile({ startAdd: '', continueAdd: '', medial: '', exclude: '' })).toEqual(
      PROFILE,
    );
    for (const form of FORMS) {
      expect(applyNormalization(form, ''), form).toBe('');
      expect(holdsNormalization(form, ''), form).toBe(true);
    }
    for (const level of RESTRICTION_LEVELS) {
      expect(UNICODE.admits(level, ''), level).toBe(true);
      expect(UNICODE.admits(level, '', []), level).toBe(true);
      expect(UNICODE.admits(level, '', PROFILE), level).toBe(true);
    }
    expect(UNICODE.restrictionLevel('')).toBe('ASCII_ONLY');
    expect(UNICODE.restrictionLevel('', PROFILE)).toBe('ASCII_ONLY');
    expect(UNICODE.confusable('', '')).toBe(false);
    expect(UNICODE.scripts('')).toEqual([]);
  });

  it('is refused as an identifier, with no place', () => {
    const violation = identifierViolation(PROFILE, '');
    expect(violation?.rule).toBe('EMPTY');
    expect(violation?.index).toBeUndefined();
    expect(violation?.codePoint).toBeUndefined();
  });
});

describe('an index that is not within the text', () => {
  const text = `a${cp(0x200c)}b`;

  it('is a RangeError from the joiner rule', () => {
    for (const index of [-1, text.length, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0.5]) {
      expect(() => joinerPermitted(text, index), String(index)).toThrow(RangeError);
    }
    expect(() => joinerPermitted('', 0)).toThrow(RangeError);
  });

  it('is a RangeError from the end of an identifier', () => {
    for (const from of [-1, text.length + 1, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]) {
      expect(() => identifierEnd(PROFILE, text, from), String(from)).toThrow(RangeError);
    }
  });
});

describe('the joiner rule', () => {
  it('answers false off a joiner', () => {
    expect(joinerPermitted(PERSIAN, 4)).toBe(true);
    for (let i = 0; i < PERSIAN.length; i++) {
      if (i !== 4) expect(joinerPermitted(PERSIAN, i), `index ${String(i)}`).toBe(false);
    }
    expect(joinerPermitted('abc', 1)).toBe(false);
    // Index 2 is the low surrogate of U+1F600.
    expect(joinerPermitted(`a${cp(0x1f600)}`, 1)).toBe(false);
    expect(joinerPermitted(`a${cp(0x1f600)}`, 2)).toBe(false);
  });

  it('is permitted where a joiner shapes text', () => {
    // ZWNJ between two dual-joining Arabic letters breaks their cursive connection, and between
    // two Latin letters it renders as nothing.
    expect(joinerPermitted(cp(0x628, 0x200c, 0x628), 1)).toBe(true);
    expect(joinerPermitted(`ad${cp(0x200c)}min`, 2)).toBe(false);
  });

  it('gives text not in NFC an answer and no exception', () => {
    // A decomposed letter, marks out of canonical order, conjoining jamo, a lone surrogate, each
    // with a joiner or a contextual code point in it. The answer is unspecified.
    const texts = [
      cp(0x65, 0x301, 0x200c, 0x78),
      cp(0x61, 0x301, 0x316, 0x200d),
      cp(0x1100, 0x1161, 0x200c, 0x1100, 0x1161),
      cp(0x915, 0x94d, 0x200c, 0x937, 0x301, 0x316),
      cp(0x6c, 0x301, 0xb7, 0x6c),
      cp(0x375, 0x3b1, 0x301),
      `${String.fromCharCode(0xdc00)}${cp(0x200c)}${String.fromCharCode(0xd800)}`,
      cp(0x30fb, 0x301, 0x30a2),
      cp(0x660, 0x6f0, 0x301),
      cp(0x200c),
      cp(0x200d, 0x301),
    ];
    for (const each of texts) {
      for (let i = 0; i < each.length; i++) {
        expect(() => joinerPermitted(each, i)).not.toThrow();
      }
    }
  });

  it('reads a joining type', () => {
    expect(joiningType(0x628)).toBe('DUAL_JOINING'); // ARABIC LETTER BEH
    expect(joiningType(0x627)).toBe('RIGHT_JOINING'); // ARABIC LETTER ALEF
    expect(joiningType(0xa872)).toBe('LEFT_JOINING'); // PHAGS-PA SUPERFIXED LETTER RA
    expect(joiningType(0x640)).toBe('JOIN_CAUSING'); // ARABIC TATWEEL
    expect(joiningType(0x200d)).toBe('JOIN_CAUSING'); // ZERO WIDTH JOINER
    expect(joiningType(0x64b)).toBe('TRANSPARENT'); // ARABIC FATHATAN, a nonspacing mark
    expect(joiningType(0x200c)).toBe('NON_JOINING'); // ZERO WIDTH NON-JOINER
    expect(joiningType(0x61)).toBe('NON_JOINING');
  });
});

describe('a Unicode version', () => {
  it('is read as it is written', () => {
    for (const version of UNICODE_VERSIONS) expect(unicodeVersionOf(version)).toBe(version);
  });

  it('is refused, with the carried ones, where the text names none', () => {
    for (const text of ['16', '16.0.0', '14.0', '19.0', 'V16_0', '']) {
      expect(() => unicodeVersionOf(text)).toThrow(RangeError);
      expect(() => unicodeVersionOf(text)).toThrow(`'${text}'`);
      expect(() => unicodeVersionOf(text)).toThrow('[16.0, 17.0, 18.0]');
    }
  });

  it('has one object, and the newest carried is 18.0', () => {
    for (const version of UNICODE_VERSIONS) {
      expect(unicodeOf(version)).toBe(unicodeOf(version));
      expect(unicodeOf(version).version).toBe(version);
    }
    expect(unicodeLatest()).toBe(unicodeOf('18.0'));
  });
});

describe('the restricted-character rule', () => {
  it('finds a character its version restricts and the profile did not add', () => {
    // U+0114 is Allowed in 16.0 and Restricted in 17.0; `$` is Restricted in both.
    const dollar = identifierProfile({ startAdd: '$', continueAdd: '$' });
    const sixteen = unicodeOf('16.0');
    const seventeen = unicodeOf('17.0');
    const breve = `a${cp(0x114)}`;
    expect(sixteen.restrictedCharacter(breve, PROFILE)).toBeUndefined();
    const restricted = seventeen.restrictedCharacter(breve, PROFILE);
    expect(restricted?.message).toContain('U+0114');
    expect(restricted?.rule).toBe('RESTRICTED_CHARACTER');
    expect(restricted?.index).toBe(1);
    expect(restricted?.codePoint).toBe(0x114);
    expect(sixteen.restrictedCharacter('a$', PROFILE)?.message).toContain('U+0024');
    expect(sixteen.restrictedCharacter('a$', dollar)).toBeUndefined();
    // A joiner is the grammar's, and passed over.
    expect(sixteen.restrictedCharacter(`a${cp(0x200d)}b`, PROFILE)).toBeUndefined();
  });

  it('allows ordinary identifier characters, both ends of a range included', () => {
    for (const character of ['a', 'z', 'A', 'Z', '0', '9', '_', '-']) {
      expect(UNICODE.isIdentifierAllowed(character.codePointAt(0) ?? 0), character).toBe(true);
    }
    for (const codePoint of [0xe9, 0x430, 0x3b1, 0x4e00, 0xe01, 0x905]) {
      expect(UNICODE.isIdentifierAllowed(codePoint), codePoint.toString(16)).toBe(true);
    }
    // The code points beside a range are outside it.
    expect(UNICODE.isIdentifierAllowed(0x40)).toBe(false);
    expect(UNICODE.isIdentifierAllowed(0x5b)).toBe(false);
  });

  it('restricts the joiners, and obsolete and technical characters', () => {
    for (const codePoint of [0x200c, 0x200d, 0x7e8, 0xa610, 0x1b6b, 0x740, 0xad, 0xfeff, 0x202e]) {
      expect(UNICODE.isIdentifierAllowed(codePoint), codePoint.toString(16)).toBe(false);
    }
  });
});

describe('the script extensions of a code point', () => {
  it.each(UNICODE_VERSIONS)('are its script where it has no others, %s', (version) => {
    const unicode = unicodeOf(version);
    expect(unicode.scriptExtensions(0x61)).toEqual(['Latin']);
    expect(unicode.scriptExtensions(0x20)).toEqual(['Common']);
    expect(unicode.scriptExtensions(0x20d0)).toEqual(['Inherited']);
    expect(unicode.scriptExtensions(0x378)).toEqual(['Unknown']);
    expect(unicode.scriptExtensions(0x62)).toBe(unicode.scriptExtensions(0x61));
  });

  it('are the scripts that use it where it has several', () => {
    // U+0660 ARABIC-INDIC DIGIT ZERO, which Thaana also uses.
    expect(UNICODE.scriptExtensions(0x660)).toEqual(expect.arrayContaining(['Arabic', 'Thaana']));
    expect(UNICODE.scriptExtensions(0x660)).not.toContain('Common');
  });
});
