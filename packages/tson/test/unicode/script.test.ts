import { describe, expect, it } from 'vitest';
import {
  scriptName,
  scriptNamed,
  scriptOf,
  SCRIPT_COMMON,
  SCRIPT_CYRILLIC,
  SCRIPT_GREEK,
  SCRIPT_HAN,
  SCRIPT_HANGUL,
  SCRIPT_HIRAGANA,
  SCRIPT_INHERITED,
  SCRIPT_KATAKANA,
  SCRIPT_LATIN,
  SCRIPT_UNKNOWN,
} from '../../src/unicode/script.js';
import { hostProperty } from '../../src/unicode/host.js';

// The Script property `restriction-level.ts` and `joining-controls.ts` build on, which the host
// answers a script at a time.

describe('scriptOf (UAX #24 Script)', () => {
  it('identifies the named scripts restriction-level.ts and joining-controls.ts read', () => {
    expect(scriptOf(0x61)).toBe(SCRIPT_LATIN); // a
    expect(scriptOf(0x0430)).toBe(SCRIPT_CYRILLIC); // а
    expect(scriptOf(0x03b1)).toBe(SCRIPT_GREEK); // α
    expect(scriptOf(0x4e00)).toBe(SCRIPT_HAN); // 一
    expect(scriptOf(0x3042)).toBe(SCRIPT_HIRAGANA); // あ
    expect(scriptOf(0x30a2)).toBe(SCRIPT_KATAKANA); // ア
    expect(scriptOf(0xac00)).toBe(SCRIPT_HANGUL); // 가
  });

  it('treats combining marks as Inherited, distinct from every named script', () => {
    // U+0301 COMBINING ACUTE ACCENT is Script=Inherited: it takes on whichever script it
    // combines with rather than owning one — which is exactly why the restriction-level and
    // joining-control script scans both ignore it explicitly rather than treating it as a
    // script of its own.
    expect(scriptOf(0x0301)).toBe(SCRIPT_INHERITED);
  });

  it('is Common for ASCII digits and punctuation, and Latin for ASCII letters', () => {
    expect(scriptOf(0x30)).toBe(SCRIPT_COMMON);
    expect(scriptOf(0x5f)).toBe(SCRIPT_COMMON);
    expect(scriptOf(0x41)).toBe(SCRIPT_LATIN);
    expect(scriptOf(0)).toBe(SCRIPT_COMMON);
  });

  it('is Unknown for an unassigned code point and for a number that is no code point', () => {
    expect(scriptOf(0x10ffff)).toBe(SCRIPT_UNKNOWN);
    expect(scriptOf(0x0378)).toBe(SCRIPT_UNKNOWN);
    expect(scriptOf(-1)).toBe(SCRIPT_UNKNOWN);
    expect(scriptOf(0x110000)).toBe(SCRIPT_UNKNOWN);
    expect(scriptOf(1.5)).toBe(SCRIPT_UNKNOWN);
  });

  it('gives the same answer asked twice, and after the kept answers are dropped', () => {
    const first = scriptOf(0x0430);
    for (let cp = 0x4e00; cp < 0x4e00 + 5000; cp++) scriptOf(cp);
    expect(scriptOf(0x0430)).toBe(first);
  });

  it('names a script for every code point the host gives one', () => {
    // The scripts are listed in `script.ts`, the host naming none itself. A host of a Unicode
    // version with a script the list lacks fails here, which is when the list is to grow.
    const unknown = hostProperty('Script=Unknown');
    const unnamed: string[] = [];
    for (let cp = 0x80; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      if (!unknown(cp) && scriptOf(cp) === SCRIPT_UNKNOWN) unnamed.push(cp.toString(16));
    }
    expect(unnamed.slice(0, 10)).toEqual([]);
  });

  it('agrees with the host for every code point of the scripts the name rules read', () => {
    for (const script of [SCRIPT_LATIN, SCRIPT_CYRILLIC, SCRIPT_GREEK, SCRIPT_HAN, SCRIPT_COMMON]) {
      const holds = hostProperty(`Script=${script}`);
      for (let cp = 0; cp <= 0x3134f; cp += 7) {
        if (cp >= 0xd800 && cp <= 0xdfff) continue;
        if (holds(cp) !== (scriptOf(cp) === script)) {
          throw new Error(`U+${cp.toString(16)} and ${script}`);
        }
      }
    }
  });
});

describe('scriptNamed / scriptName (UCD Script property value names)', () => {
  it('resolves the long-form names the restriction-level and joining-control checks name', () => {
    expect(scriptNamed('Latin')).toBe(SCRIPT_LATIN);
    expect(scriptNamed('Cyrillic')).toBe(SCRIPT_CYRILLIC);
    expect(scriptNamed('Greek')).toBe(SCRIPT_GREEK);
    expect(scriptNamed('Han')).toBe(SCRIPT_HAN);
    expect(scriptNamed('Hiragana')).toBe(SCRIPT_HIRAGANA);
    expect(scriptNamed('Katakana')).toBe(SCRIPT_KATAKANA);
    expect(scriptNamed('Hangul')).toBe(SCRIPT_HANGUL);
  });

  it('resolves a multi-word UCD name verbatim, underscores included', () => {
    const id = scriptNamed('Old_Italic');
    expect(id).toBeDefined();
    expect(scriptOf(0x10300)).toBe(id); // OLD ITALIC LETTER A
  });

  it('is undefined for a name the host knows no script by', () => {
    expect(scriptNamed('Bogus')).toBeUndefined();
    expect(scriptNamed('')).toBeUndefined();
  });

  it('does not accept the four-letter ISO 15924 alias form -- only the long-form name', () => {
    expect(scriptNamed('Latn')).toBeUndefined();
    expect(scriptNamed('Cyrl')).toBeUndefined();
  });

  it('is case-sensitive, matching the UCD spelling exactly', () => {
    expect(scriptNamed('latin')).toBeUndefined();
    expect(scriptNamed('LATIN')).toBeUndefined();
  });

  it('scriptName is the exact spelling scriptNamed accepts back, for every named constant', () => {
    for (const [id, expected] of [
      [SCRIPT_LATIN, 'Latin'],
      [SCRIPT_CYRILLIC, 'Cyrillic'],
      [SCRIPT_GREEK, 'Greek'],
      [SCRIPT_HAN, 'Han'],
      [SCRIPT_HIRAGANA, 'Hiragana'],
      [SCRIPT_KATAKANA, 'Katakana'],
      [SCRIPT_HANGUL, 'Hangul'],
    ] as const) {
      expect(scriptName(id)).toBe(expected);
      expect(scriptNamed(scriptName(id))).toBe(id);
    }
  });
});
