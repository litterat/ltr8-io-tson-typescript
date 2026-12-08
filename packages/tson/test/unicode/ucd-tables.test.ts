import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hostProperty } from '../../src/unicode/host.js';
import { joiningType, type JoiningType } from '../../src/unicode/joining-controls.js';
import {
  isNonzeroCombiningClass,
  isVirama,
  isVowelDependent,
} from '../../src/unicode/joining-tables.js';
import { isPatternWhitespace, isWhitespace } from '../../src/unicode/properties.js';
import { UNICODE_VERSIONS, unicodeOf, type UnicodeVersion } from '../../src/unicode/version.js';

// Every carried table against the Unicode data file it is generated from, over every code
// point but the surrogates. The files are the reference library's, so each case skips without
// them.

const UCD = fileURLToPath(
  new URL(
    '../../../../.references/ltr8-unicode-identifier-java/src/tables/resources/io/ltr8/unicode/identifier/ucd/',
    import.meta.url,
  ),
);

const NEWEST = UNICODE_VERSIONS[UNICODE_VERSIONS.length - 1] ?? '18.0';

function path(version: UnicodeVersion, name: string): string {
  return `${UCD}${version}.0/${name}`;
}

/** Each data line of a file as its fields, comments and blank lines left out. */
function fields(version: UnicodeVersion, name: string): string[][] {
  const rows: string[][] = [];
  for (const line of readFileSync(path(version, name), 'utf8').split('\n')) {
    const data = line.replace(/^\u{feff}/u, '').replace(/#.*/, '');
    if (data.trim() === '') continue;
    rows.push(data.split(';').map((field) => field.trim()));
  }
  return rows;
}

function rangeOf(field: string | undefined): [number, number] {
  const [low, high] = (field ?? '').split('..').map((hex) => parseInt(hex, 16));
  return [low ?? 0, high ?? low ?? 0];
}

/** The code points of the rows `keep` takes. */
function codePointsWhere(rows: string[][], keep: (row: string[]) => boolean): Set<number> {
  const set = new Set<number>();
  for (const row of rows) {
    if (!keep(row)) continue;
    const [low, high] = rangeOf(row[0]);
    for (let codePoint = low; codePoint <= high; codePoint++) set.add(codePoint);
  }
  return set;
}

function isSurrogate(codePoint: number): boolean {
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

/** The first few code points, in hexadecimal, on which `carried` and `expected` differ. */
function differences(
  expected: ReadonlySet<number>,
  carried: (codePoint: number) => boolean,
  over: (codePoint: number) => boolean = () => true,
): string[] {
  const found: string[] = [];
  for (let codePoint = 0; codePoint <= 0x10ffff && found.length < 10; codePoint++) {
    if (isSurrogate(codePoint) || !over(codePoint)) continue;
    if (carried(codePoint) !== expected.has(codePoint)) found.push(codePoint.toString(16));
  }
  return found;
}

const present = existsSync(path(NEWEST, 'IdentifierStatus.txt'));
const hostAssigns = (
  (unassigned) => (codePoint: number) =>
    !unassigned(codePoint)
)(hostProperty('Cn'));
const isDefaultIgnorable = hostProperty('Default_Ignorable_Code_Point');

describe.skipIf(!present)('the tables of each version', () => {
  it.each(UNICODE_VERSIONS)("Identifier_Status=Allowed is %s's file", (version) => {
    const allowed = codePointsWhere(
      fields(version, 'IdentifierStatus.txt'),
      (row) => row[1] === 'Allowed',
    );
    // Unicode 17.0 restricts most of the CJK ideographs 16.0 allows.
    expect(allowed.size).toBeGreaterThan(30000);
    expect(differences(allowed, unicodeOf(version).isIdentifierAllowed)).toEqual([]);
  });

  it.each(UNICODE_VERSIONS)("the skeleton of each code point is %s's file", (version) => {
    // UTS #39 §4's skeleton, computed from the file's mapping, of each code point alone: the
    // default ignorable code points removed before the mapping, and NFD on either side of it.
    const mapping = new Map<number, string>();
    for (const row of fields(version, 'confusables.txt')) {
      const target = (row[1] ?? '')
        .split(/\s+/)
        .map((hex) => String.fromCodePoint(parseInt(hex, 16)))
        .join('');
      mapping.set(parseInt(row[0] ?? '', 16), target);
    }
    expect(mapping.size).toBeGreaterThan(6000);

    const { skeleton } = unicodeOf(version);
    const wrong: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff && wrong.length < 10; codePoint++) {
      // A character the host leaves unassigned has no decomposition there for NFD to apply.
      if (isSurrogate(codePoint) || !hostAssigns(codePoint)) continue;
      let expected = '';
      for (const character of String.fromCodePoint(codePoint).normalize('NFD')) {
        const each = character.codePointAt(0) ?? 0;
        if (isDefaultIgnorable(each)) continue;
        expected += mapping.get(each) ?? character;
      }
      if (skeleton(String.fromCodePoint(codePoint)) !== expected.normalize('NFD')) {
        wrong.push(codePoint.toString(16));
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe.skipIf(!present)('the joining tables', () => {
  it("give Joining_Type as the newest version's file states it", () => {
    // A code point the file does not list is Transparent or Non_Joining by its general
    // category, which is the host's: held for every code point the host assigns.
    const named: Record<string, JoiningType> = {
      C: 'JOIN_CAUSING',
      D: 'DUAL_JOINING',
      L: 'LEFT_JOINING',
      R: 'RIGHT_JOINING',
      T: 'TRANSPARENT',
      U: 'NON_JOINING',
    };
    const stated = new Map<number, JoiningType>();
    for (const row of fields(NEWEST, 'ArabicShaping.txt')) {
      const type = named[row[2] ?? ''];
      if (type === undefined) throw new Error(`an unknown Joining_Type: ${row[2] ?? ''}`);
      stated.set(parseInt(row[0] ?? '', 16), type);
    }
    expect(stated.size).toBeGreaterThan(800);

    const isTransparentByDefault = (
      (mn, me, cf) => (codePoint: number) =>
        mn(codePoint) || me(codePoint) || cf(codePoint)
    )(hostProperty('Mn'), hostProperty('Me'), hostProperty('Cf'));
    const wrong: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff && wrong.length < 10; codePoint++) {
      if (isSurrogate(codePoint) || !hostAssigns(codePoint)) continue;
      const expected =
        stated.get(codePoint) ??
        (isTransparentByDefault(codePoint) ? 'TRANSPARENT' : 'NON_JOINING');
      if (joiningType(codePoint) !== expected) wrong.push(codePoint.toString(16));
    }
    expect(wrong).toEqual([]);
  });

  it("give the conjunct properties as the newest version's files state them", () => {
    const combining = fields(NEWEST, 'DerivedCombiningClass.txt');
    expect(
      differences(
        codePointsWhere(combining, (row) => row[1] === '9'),
        isVirama,
      ),
    ).toEqual([]);
    expect(
      differences(
        codePointsWhere(combining, (row) => row[1] !== '0'),
        isNonzeroCombiningClass,
      ),
    ).toEqual([]);
    expect(
      differences(
        codePointsWhere(
          fields(NEWEST, 'IndicSyllabicCategory.txt'),
          (row) => row[1] === 'Vowel_Dependent',
        ),
        isVowelDependent,
      ),
    ).toEqual([]);
  });
});

describe.skipIf(!present)('the space properties', () => {
  const propList = present ? fields(NEWEST, 'PropList.txt') : [];

  it('White_Space is the file', () => {
    const whiteSpace = codePointsWhere(propList, (row) => row[1] === 'White_Space');
    expect(whiteSpace.size).toBe(25);
    expect(differences(whiteSpace, isWhitespace)).toEqual([]);
  });

  it('Pattern_White_Space is the file', () => {
    const pattern = codePointsWhere(propList, (row) => row[1] === 'Pattern_White_Space');
    expect(pattern.size).toBe(11);
    expect(differences(pattern, isPatternWhitespace)).toEqual([]);
  });
});
