import { describe, expect, it } from 'vitest';
import {
  identifierEnd,
  identifierProfile,
  identifierProfileOf,
  identifierViolation,
  profileAdds,
  profileAdmits,
  profileContinue,
  profileIncoherence,
  profileMedial,
  profileStart,
  type IdentifierBase,
  type IdentifierProfile,
  type IdentifierProfileDeclaration,
  type Violation,
} from '../../src/unicode/identifier-profile.js';
import type { Normalization } from '../../src/unicode/normalization.js';
import { isIdContinue, isIdStart, isXidContinue, isXidStart } from '../../src/unicode/xid.js';

// An identifier profile's parameters: UAX #31's R1 shape, `Start Continue* (Medial Continue+)*`,
// with each set a base adjusted by additions and exclusions, and a required normalization form.
//
// No invisible or compatibility character is typed in this file; each is built from its code
// point.

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

const ZWNJ = 0x200c;

/** `XID_Start`, `XID_Continue` and `-`, NFC: a dash that continues, rather than joins. */
const DASH_CONTINUES = identifierProfile({ continueAdd: '-' });

function declaration(
  start: IdentifierBase,
  cont: IdentifierBase,
  startAdd: string,
  continueAdd: string,
  medial: string,
  exclude: string,
  normalization: Normalization,
): IdentifierProfileDeclaration {
  return { start, continue: cont, startAdd, continueAdd, medial, exclude, normalization };
}

function profile(...args: Parameters<typeof declaration>): IdentifierProfile {
  return identifierProfile(declaration(...args));
}

/** What is wrong with a declared profile, which is built whether or not it is coherent. */
function incoherence(...args: Parameters<typeof declaration>): Violation[] {
  return profileIncoherence(identifierProfileOf(declaration(...args)));
}

function admits(of: IdentifierProfile, ...texts: string[]): void {
  for (const text of texts) {
    expect(identifierViolation(of, text), `should admit ${text}`).toBeUndefined();
  }
}

function refusal(of: IdentifierProfile, text: string): Violation {
  const violation = identifierViolation(of, text);
  if (violation === undefined) throw new Error(`should refuse: ${text}`);
  return violation;
}

function refuses(of: IdentifierProfile, text: string): string {
  return refusal(of, text).message;
}

/** What a caller routes on: the rule, the string index and the code point. */
function where(violation: Violation): unknown[] {
  return [violation.rule, violation.index, violation.codePoint];
}

function messages(violations: readonly Violation[]): string[] {
  return violations.map((each) => each.message);
}

describe('an identifier profile', () => {
  it('is its sets however they are spelled', () => {
    expect(profile('XID', 'XID', '', '--', '', '', 'NFC')).toEqual(DASH_CONTINUES);
    expect(profile('XID', 'XID', '', '', '-', '', 'NFC')).not.toEqual(DASH_CONTINUES);
  });

  it('is the default identifier in NFC where nothing is declared', () => {
    expect(identifierProfile()).toEqual(profile('XID', 'XID', '', '', '', '', 'NFC'));
    expect(identifierProfile({ start: 'ASCII', continue: 'ASCII' })).toEqual(
      profile('ASCII', 'ASCII', '', '', '', '', 'NFC'),
    );
  });

  it('holds each set sorted and distinct', () => {
    const built = identifierProfile({
      start: 'ID',
      continue: 'ASCII',
      startAdd: '_$_',
      continueAdd: `${cp(0xb7)}-`,
      medial: '.',
      exclude: 'q',
      normalization: 'NFKC',
    });
    expect(built).toEqual({
      start: 'ID',
      continueBase: 'ASCII',
      startAdd: [0x24, 0x5f],
      continueAdd: [0x2d, 0xb7],
      medial: [0x2e],
      exclude: [0x71],
      normalization: 'NFKC',
    });
  });

  it('is not built when it is incoherent, and says what is wrong without throwing', () => {
    const snake = declaration('ASCII', 'ASCII', '', '', '_', '', 'NFC');
    expect(messages(profileIncoherence(identifierProfileOf(snake)))).toEqual([
      'U+005F is medial and also Start or Continue',
    ]);
    expect(() => identifierProfile(snake)).toThrow(RangeError);
    expect(() => identifierProfile(snake)).toThrow(
      'an incoherent identifier profile: U+005F is medial and also Start or Continue',
    );

    const both = (): IdentifierProfile => profile('NONE', 'XID', '', cp(0xad), '', '', 'NFC');
    expect(both).toThrow('the Start set is empty');
    expect(both).toThrow('U+00AD is Default_Ignorable_Code_Point');

    const fixed = identifierProfile({ ...snake, exclude: '_' });
    admits(fixed, 'a_b');
    expect(refuses(fixed, 'a__b')).toContain('follows another medial');
  });

  it('answers its character classes, a medial character being neither Start nor Continue', () => {
    const kebab = profile('ASCII', 'ASCII', '$', '+', '-', 'q', 'NFC');
    const classes = (character: string): boolean[] => {
      const codePoint = character.codePointAt(0) ?? 0;
      return [
        profileStart(kebab, codePoint),
        profileContinue(kebab, codePoint),
        profileMedial(kebab, codePoint),
      ];
    };
    expect(classes('a')).toEqual([true, true, false]);
    expect(classes('7')).toEqual([false, true, false]);
    expect(classes('$')).toEqual([true, false, false]);
    expect(classes('+')).toEqual([false, true, false]);
    expect(classes('-')).toEqual([false, false, true]);
    expect(classes('q')).toEqual([false, false, false]);
    expect(classes(cp(0xe9))).toEqual([false, false, false]);
    expect(profileAdmits(kebab, 0x2d)).toBe(true);
    expect(profileAdmits(kebab, 0x71)).toBe(false);
  });

  it('admits a character anywhere it may stand, an exclusion removing it', () => {
    const dot = 0x2e;
    expect(profileAdmits(profile('XID', 'XID', '.', '', '', '', 'NFC'), dot)).toBe(true);
    expect(profileAdmits(profile('XID', 'XID', '', '.', '', '', 'NFC'), dot)).toBe(true);
    expect(profileAdmits(profile('XID', 'XID', '', '', '.', '', 'NFC'), dot)).toBe(true);
    expect(profileAdmits(profile('XID', 'XID', '', '.-', '', '.', 'NFC'), dot)).toBe(false);
    expect(profileAdmits(DASH_CONTINUES, dot)).toBe(false);
    expect(profileAdmits(DASH_CONTINUES, 0x2d)).toBe(true);
  });

  it('adds what its additions list, and not its base or its exclusions', () => {
    const added = profile('XID', 'XID', '$', '-', '.', 'q', 'NFC');
    expect(profileAdds(added, 0x24)).toBe(true);
    expect(profileAdds(added, 0x2d)).toBe(true);
    expect(profileAdds(added, 0x2e)).toBe(true);
    expect(profileAdds(added, 0x61)).toBe(false);
    expect(profileAdds(added, 0x71)).toBe(false);
    expect(profileAdds(DASH_CONTINUES, 0x5f)).toBe(false);
  });
});

describe('what a profile admits', () => {
  it('extends its base by its additions', () => {
    const js = profile('ID', 'ID', '$_', '$', '', '', 'NFC');
    admits(js, '$scope', '_private', 'a$b', 'camelCase');
    expect(refuses(js, '2d')).toContain('cannot start');
    expect(refuses(js, 'a-b')).toContain('cannot appear');
  });

  it('explains a refused first character in its own terms', () => {
    expect(refuses(DASH_CONTINUES, '2d')).toContain('never begins with a digit or a sign');
    const js = refuses(profile('ID', 'ID', '$_', '$', '', '', 'NFC'), '2d');
    expect(js).toMatch(
      /cannot start an identifier -- its Start characters are ID_Start and '\$_'$/,
    );
    const abc = refuses(profile('NONE', 'NONE', 'abc', '', '', '', 'NFC'), '1x');
    expect(abc).toMatch(/its Start characters are 'abc'$/);
    expect(abc).not.toContain('digit or a sign');
    const excluded = refuses(profile('XID', 'XID', '', '', '', 'q', 'NFC'), 'qa');
    expect(excluded).toMatch(/this profile excludes it$/);
  });

  it("takes the ASCII base as XID's ASCII members", () => {
    const header = profile('ASCII', 'ASCII', '', '', '-', '', 'NFC');
    admits(header, 'Content-Type', 'x-request-id', 'a_b', 'h2');
    expect(refuses(header, `caf${cp(0xe9)}`)).toContain('cannot appear');
    expect(refuses(header, cp(0xe9, 0x74, 0xe9))).toMatch(
      /its Start characters are the ASCII letters$/,
    );
    refuses(header, '_a');
    refuses(header, '2a');
  });

  it('admits only its additions where it has no base', () => {
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const ascii = profile('NONE', 'NONE', lower, `${lower}0123456789_`, '', '', 'NONE');
    admits(ascii, 'order_id', 'v2');
    refuses(ascii, 'Order');
    refuses(ascii, `caf${cp(0xe9)}`);
  });

  it('removes its exclusions from both sets', () => {
    const noUnderscore = profile('XID', 'XID', '', '', '', '_', 'NFC');
    admits(noUnderscore, 'orderId');
    expect(refuses(noUnderscore, 'order_id')).toContain('U+005F');
  });

  it('lets a medial character stand only between two others', () => {
    const kebab = profile('XID', 'XID', '', '', '-', '', 'NFC');
    admits(kebab, 'a', 'a-b', 'content-type', 'x-request-id');
    expect(refuses(kebab, 'a-')).toContain('cannot end');
    expect(refuses(kebab, 'a--b')).toContain('follows another medial');
    expect(refuses(kebab, '-a')).toContain('cannot start');
  });

  it('lets a dash that continues trail and double', () => {
    admits(DASH_CONTINUES, 'a-', 'a--b');
  });

  it('requires its normalization form and does not apply it', () => {
    const decomposed = `cafe${cp(0x301)}`;
    const fullWidthA = `${cp(0xff41)}bc`;
    expect(refuses(DASH_CONTINUES, decomposed)).toContain('NFC');
    admits(profile('XID', 'XID', '', '', '', '', 'NONE'), decomposed);
    expect(refuses(profile('ID', 'ID', '', '', '', '', 'NFKC'), fullWidthA)).toContain('NFKC');
    admits(profile('ID', 'ID', '', '', '', '', 'NFC'), fullWidthA);
  });

  it('holds the joiner rule under every profile', () => {
    const zwnj = `ab${cp(ZWNJ)}c`;
    expect(refuses(profile('ID', 'ID', '', '', '', '', 'NONE'), zwnj)).toContain('§3.1.1.1');
  });

  it('admits U+2E2F under no base: it is Pattern_Syntax and in no identifier property', () => {
    expect(isIdStart(0x2e2f)).toBe(false);
    expect(isIdContinue(0x2e2f)).toBe(false);
    expect(isXidStart(0x2e2f)).toBe(false);
    expect(isXidContinue(0x2e2f)).toBe(false);
    const id = profile('ID', 'ID', '', '', '', '', 'NFC');
    expect(refusal(id, cp(0x2e2f)).rule).toBe('NOT_START_CHARACTER');
    expect(refusal(id, `a${cp(0x2e2f)}`).rule).toBe('NOT_IDENTIFIER_CHARACTER');
  });

  it('has ID hold XID, the two differing by a few compatibility characters', () => {
    let startOnly = 0;
    let continueOnly = 0;
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint++) {
      if (isXidStart(codePoint)) {
        if (!isIdStart(codePoint))
          throw new Error(`XID_Start outside ID_Start: ${String(codePoint)}`);
      } else if (isIdStart(codePoint)) {
        startOnly++;
      }
      if (isXidContinue(codePoint)) {
        if (!isIdContinue(codePoint)) {
          throw new Error(`XID_Continue outside ID_Continue: ${String(codePoint)}`);
        }
      } else if (isIdContinue(codePoint)) {
        continueOnly++;
      }
    }
    // The characters whose NFKC form is not an identifier, as many at Unicode 16.0 as at 18.0.
    expect(startOnly).toBe(23);
    expect(continueOnly).toBe(19);
  });
});

describe('a violation', () => {
  it('names its rule, index and code point, and neither where it has no place', () => {
    const kebab = profile('XID', 'XID', '', '', '-', '', 'NFC');
    const js = profile('ID', 'ID', '$_', '$', '', '', 'NFC');
    const dash = 0x2d;
    expect(where(refusal(DASH_CONTINUES, ''))).toEqual(['EMPTY', undefined, undefined]);
    expect(where(refusal(DASH_CONTINUES, `cafe${cp(0x301)}`))).toEqual([
      'NOT_NORMALIZED',
      undefined,
      undefined,
    ]);
    expect(where(refusal(DASH_CONTINUES, '2d'))).toEqual(['NOT_START_CHARACTER', 0, 0x32]);
    expect(where(refusal(DASH_CONTINUES, `ab${cp(ZWNJ)}c`))).toEqual([
      'JOINER_OUT_OF_CONTEXT',
      2,
      ZWNJ,
    ]);
    expect(where(refusal(kebab, 'a--b'))).toEqual(['MEDIAL_AFTER_MEDIAL', 2, dash]);
    expect(where(refusal(js, 'a-b'))).toEqual(['NOT_IDENTIFIER_CHARACTER', 1, dash]);
    expect(where(refusal(kebab, 'a-'))).toEqual(['MEDIAL_AT_END', 1, dash]);
    expect(refuses(DASH_CONTINUES, '2d')).toBe(
      "'2d': U+0032 at index 0 cannot start an identifier -- an identifier never begins with a " +
        'digit or a sign',
    );
  });

  it('has no index or code point member where it has no place', () => {
    expect(refusal(DASH_CONTINUES, '')).toEqual({
      rule: 'EMPTY',
      message: 'an identifier may not be empty',
    });
  });

  it('counts its index as a string index: a supplementary character before it counts two', () => {
    const after = refusal(DASH_CONTINUES, `a${cp(0x1d400)}!`);
    expect(where(after)).toEqual(['NOT_IDENTIFIER_CHARACTER', 3, 0x21]);
    expect(after.message).toContain('at index 3');
  });

  it('names the rule and code point of each incoherence', () => {
    expect(incoherence('NONE', 'XID', '', '', '', '', 'NFC').map(where)).toEqual([
      ['EMPTY_START_SET', undefined, undefined],
    ]);
    expect(incoherence('XID', 'XID', '', '-', '-', '', 'NFC').map(where)).toEqual([
      ['MEDIAL_ALSO_START_OR_CONTINUE', undefined, 0x2d],
    ]);
    const softHyphen = incoherence('XID', 'XID', '', cp(0xad), '', '', 'NFC');
    expect(softHyphen.map(where)).toEqual([['INVISIBLE_ADDITION', undefined, 0xad]]);
    expect(softHyphen[0]?.message).toMatch(/^U\+00AD is Default_Ignorable_Code_Point/);
  });
});

describe('an incoherent profile', () => {
  it('has an empty Start set', () => {
    expect(messages(incoherence('NONE', 'XID', '', '', '', '', 'NFC'))).toEqual([
      'the Start set is empty, so no text is an identifier',
    ]);
    expect(incoherence('NONE', 'XID', 'a', '', '', 'a', 'NFC')).toHaveLength(1);
    expect(incoherence('NONE', 'XID', 'a', '', '', '', 'NFC')).toEqual([]);
  });

  it('has an empty Start set where the exclusions take every member of the base', () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const empty = [['EMPTY_START_SET', undefined, undefined]];
    expect(incoherence('ASCII', 'ASCII', '', '', '', letters, 'NFC').map(where)).toEqual(empty);
    expect(incoherence('ASCII', 'XID', 'a', '', '', letters, 'NFC').map(where)).toEqual(empty);
    expect(() => profile('ASCII', 'ASCII', '', '', '', letters, 'NFC')).toThrow(RangeError);

    let everyStart = '';
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint++) {
      if (isIdStart(codePoint)) everyStart += cp(codePoint);
    }
    expect(incoherence('XID', 'XID', '', '', '', everyStart, 'NFC').map(where)).toEqual(empty);
    expect(incoherence('ID', 'XID', '', '', '', everyStart, 'NFC').map(where)).toEqual(empty);
  });

  it('is coherent with one member left, or one addition kept', () => {
    const allButZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy';
    const z = profile('ASCII', 'ASCII', '', '', '', allButZ, 'NFC');
    expect(identifierViolation(z, 'z')).toBeUndefined();
    expect(refusal(z, 'a').rule).toBe('NOT_START_CHARACTER');
    const underscore = profile('ASCII', 'ASCII', '_', '', '', `${allButZ}z`, 'NFC');
    expect(identifierViolation(underscore, '_1')).toBeUndefined();
  });

  it('has a medial character that is also Continue', () => {
    expect(messages(incoherence('XID', 'XID', '', '-', '-', '', 'NFC'))).toEqual([
      'U+002D is medial and also Start or Continue',
    ]);
    expect(messages(incoherence('XID', 'XID', '', '', '_', '', 'NFC'))).toEqual([
      'U+005F is medial and also Start or Continue',
    ]);
    expect(incoherence('XID', 'XID', '', '', '_', '_', 'NFC')).toEqual([]);
  });
});

describe('where an identifier ends', () => {
  const header = identifierProfile({ start: 'ASCII', continue: 'ASCII', medial: '-' });

  it('is where its shape does', () => {
    expect(identifierEnd(header, 'content-type: text', 0)).toBe(12);
    expect(identifierEnd(header, 'content-type', 0)).toBe(12);
    expect(identifierEnd(header, 'content-type', 8)).toBe(12);
    expect(identifierEnd(header, 'content--type', 0)).toBe(7);
    expect(identifierEnd(header, 'content-', 0)).toBe(7);
    expect(identifierEnd(header, 'content- type', 0)).toBe(7);
    expect(identifierEnd(header, 'x a_1,b', 2)).toBe(5);
  });

  it('is the start where no identifier starts', () => {
    expect(identifierEnd(header, '-type', 0)).toBe(0);
    expect(identifierEnd(header, '1abc', 0)).toBe(0);
    expect(identifierEnd(header, 'a b', 1)).toBe(1);
    expect(identifierEnd(header, 'abc', 3)).toBe(3);
    expect(identifierEnd(header, '', 0)).toBe(0);
  });

  it('counts string indices across a supplementary character', () => {
    // U+20000 is two units and XID_Start; a start inside the pair starts nothing.
    const plain = identifierProfile();
    const han = cp(0x20000);
    expect(identifierEnd(plain, `${han}x y`, 0)).toBe(3);
    expect(identifierEnd(plain, `${han}x y`, 1)).toBe(1);
    expect(identifierEnd(plain, `a${han}b`, 0)).toBe(4);
  });

  it('is the longest prefix the profile admits', () => {
    // Over every start of texts in the profile's form that hold no joiner, the two things the
    // shape does not judge.
    const profiles = [
      identifierProfile(),
      identifierProfile({ start: 'ASCII', continue: 'ASCII', medial: '-.' }),
      identifierProfile({
        start: 'NONE',
        continue: 'NONE',
        startAdd: '$',
        continueAdd: '$0',
        medial: '.',
      }),
      identifierProfile({ medial: ' ', exclude: '_' }),
    ];
    const texts = [
      'content-type: x',
      'a--b',
      'a-.b-',
      '$0.$.0',
      '$$..$',
      'a b  c_d',
      '_a.b',
      `${cp(0x20000)}-x.${cp(0xe9)} y`,
      '9a',
      '.a',
      'a.',
      '',
      '-',
      'ab',
    ];
    for (const each of profiles) {
      for (const text of texts) {
        for (let from = 0; from <= text.length; from++) {
          let longest = from;
          for (let end = from + 1; end <= text.length; end++) {
            if (identifierViolation(each, text.slice(from, end)) === undefined) longest = end;
          }
          expect(identifierEnd(each, text, from), `from ${String(from)} of '${text}'`).toBe(
            longest,
          );
        }
      }
    }
  });

  it('refuses a start that is not within the text', () => {
    for (const from of [-1, 4, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0.5, NaN]) {
      expect(() => identifierEnd(header, 'abc', from)).toThrow(RangeError);
    }
  });
});
