import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  decodePunycode,
  encodePunycode,
  IDNA_UNICODE_VERSION,
  idnaBidiViolation,
  idnaCharacterViolation,
  idnaHasRightToLeft,
  idnaPermitted,
  idnaProperty,
  parsePunycode,
  punycodeRefusal,
  PunycodeSyntaxError,
  type IdnaProperty,
  type IdnaRule,
  type PunycodeSyntaxReason,
} from '../../src/internet/index.js';
import { isLabelNfc, judgesAt } from '../../src/internet/idna.js';

/** Arabic for "example". */
const ARABIC = 'مثال';
/** Hebrew, shin lamed vav mem. */
const HEBREW = 'שלום';

const ZWNJ = '\u200C';
const ZWJ = '\u200D';
/** Devanagari ka and virama, and ssa. */
const KA_VIRAMA = 'क्';
const SSA = 'ष';
/** Arabic beh, which joins on both sides. */
const BEH = 'ب';

describe('Punycode (RFC 3492)', () => {
  const samples: readonly (readonly [string, string, string])[] = [
    ['Arabic (Egyptian), section 7.1 (A)', 'ليهمابتكلموشعربي؟', 'egbpdaj6bu4bxfgehfvwxn'],
    ['Chinese (simplified), section 7.1 (B)', '他们为什么不说中文', 'ihqwcrb4cv8a8dqg056pqjye'],
    ['basic and non-basic mixed, section 7.1 (L)', '3年B組金八先生', '3B-ww4c5e180e575a65lsy2b'],
    ['Japanese, section 7.1 (R)', 'そのスピードで', 'd9juau41awczczp'],
    ['all basic with a delimiter, section 7.1 (S)', '-> $1.00 <-', '-> $1.00 <--'],
    ['the common case', 'bücher', 'bcher-kva'],
    ['one character', 'ü', 'tda'],
    ['ASCII text, which encodes to itself and the delimiter', 'abc', 'abc-'],
    ['the empty string', '', ''],
  ];

  it.each(samples)('encodes and decodes %s', (_name, text, encoded) => {
    expect(encodePunycode(text)).toBe(encoded);
    expect(decodePunycode(encoded)).toBe(text);
  });

  it('round-trips code points beyond the Basic Multilingual Plane', () => {
    const text = 'a\u{1F600}b';
    expect(decodePunycode(encodePunycode(text) ?? '')).toBe(text);
  });

  it('reads the ACE prefix as text like any other', () => {
    expect(decodePunycode('xn--bcher-kva')).toBe('xn--bÊcher');
    expect(encodePunycode('xn--bücher')).toBe('xn--bcher-u9a');
  });

  it('decodes to undefined where the input is not Punycode (section 6.4)', () => {
    expect(decodePunycode('bcher-kv!')).toBeUndefined();
    expect(decodePunycode('bücher-kva')).toBeUndefined();
    expect(decodePunycode('99999999999')).toBeUndefined();
    expect(decodePunycode('é-a')).toBeUndefined();
    expect(decodePunycode('a!')).toBeUndefined();
    expect(decodePunycode('bcher-kv')).toBeUndefined();
  });

  it('refuses a text with the reason and the place, as data and as an error made from it', () => {
    const cases: readonly (readonly [string, PunycodeSyntaxReason, number])[] = [
      ['bücher-kva', 'NOT_BASIC', 1],
      ['bcher-kv!', 'DIGIT', 8],
      ['-', 'DIGIT', 0],
      ['bcher-kv', 'TRUNCATED', 8],
      ['99999999999999', 'OVERFLOW', 0],
      ['a-qo7g', 'CODE_POINT', 2],
    ];
    for (const [text, reason, index] of cases) {
      const refusal = punycodeRefusal(text);
      expect(refusal).toEqual({ reason, index });
      expect(Object.isFrozen(refusal)).toBe(true);
      expect(decodePunycode(text)).toBeUndefined();
      let thrown: unknown;
      try {
        parsePunycode(text);
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(PunycodeSyntaxError);
      expect(thrown).toMatchObject({ reason, index });
    }
    expect(punycodeRefusal('bcher-kva')).toBeUndefined();
    expect(parsePunycode('bcher-kva')).toBe('bücher');
  });

  it('refuses what is not a string', () => {
    expect(() => encodePunycode(undefined as unknown as string)).toThrow(TypeError);
    expect(() => decodePunycode(null as unknown as string)).toThrow(TypeError);
    expect(() => parsePunycode(1 as unknown as string)).toThrow(TypeError);
    expect(() => punycodeRefusal(1 as unknown as string)).toThrow(TypeError);
  });
});

describe('the IDNA2008 derived property (RFC 5892 section 3)', () => {
  const expected: readonly (readonly [string, number, IdnaProperty])[] = [
    ['a', 0x61, 'PVALID'],
    ['7', 0x37, 'PVALID'],
    ['hyphen', 0x2d, 'PVALID'],
    ['A (ASCII is LDH alone)', 0x41, 'DISALLOWED'],
    ['underscore', 0x5f, 'DISALLOWED'],
    ['full stop', 0x2e, 'DISALLOWED'],
    ['u with diaeresis', 0xfc, 'PVALID'],
    ['U with diaeresis (uppercase is unstable under the fold)', 0xdc, 'DISALLOWED'],
    ['fullwidth e (unstable under NFKC)', 0xff45, 'DISALLOWED'],
    ['sharp s (section 2.6 exception)', 0xdf, 'PVALID'],
    ['final sigma (section 2.6 exception)', 0x3c2, 'PVALID'],
    ['ideographic number zero (section 2.6 exception)', 0x3007, 'PVALID'],
    ['tatweel (section 2.6 exception)', 0x640, 'DISALLOWED'],
    ['middle dot (section 2.6 exception)', 0xb7, 'CONTEXTO'],
    ['Arabic-Indic digit zero (section 2.6 exception)', 0x660, 'CONTEXTO'],
    ['katakana middle dot (section 2.6 exception)', 0x30fb, 'CONTEXTO'],
    ['ZWNJ', 0x200c, 'CONTEXTJ'],
    ['ZWJ', 0x200d, 'CONTEXTJ'],
    ['unassigned U+0378', 0x378, 'UNASSIGNED'],
    ['Roman numeral one (unstable)', 0x2160, 'DISALLOWED'],
    ['soft hyphen (default ignorable)', 0xad, 'DISALLOWED'],
    ['no-break space (white space)', 0xa0, 'DISALLOWED'],
    ['Hangul choseong kiyeok (old jamo)', 0x1100, 'DISALLOWED'],
    ['combining enclosing keycap (ignorable block)', 0x20e3, 'DISALLOWED'],
    ['noncharacter U+FFFF', 0xffff, 'DISALLOWED'],
    ['private use U+E000', 0xe000, 'DISALLOWED'],
    ['Toto letter, assigned in Unicode 14 and a letter', 0x1e290, 'PVALID'],
    [
      'Cyrillic modifier letter with a compatibility decomposition, Unicode 15',
      0x1e030,
      'DISALLOWED',
    ],
  ];

  it.each(expected)('%s is as derived', (_name, codePoint, property) => {
    expect(idnaProperty(codePoint)).toBe(property);
  });

  it('records the Unicode version the table was derived from', () => {
    expect(IDNA_UNICODE_VERSION).toBe('16.0');
  });

  it('answers DISALLOWED for a number that is no code point', () => {
    for (const no of [-2147483648, -1, 0x110000, 2147483647, 1.5, Number.NaN]) {
      expect(idnaProperty(no)).toBe('DISALLOWED');
    }
  });

  it('refuses what is not a number', () => {
    expect(() => idnaProperty('a' as unknown as number)).toThrow(TypeError);
  });

  // Unicode 12.0 is the last version IANA published the derived values for. The property is built
  // never to move for an assigned code point, so every code point 12.0 assigns derives to 12.0's
  // value here. The table is a fixture of the reference checkout, so this skips without it.
  const csv = fileURLToPath(
    new URL(
      '../../../../.references/ltr8-io-tson-java/ltr8-unicode/src/test/resources/io/ltr8/unicode/idna-tables-12.0.0-properties.csv',
      import.meta.url,
    ),
  );
  it.skipIf(!existsSync(csv))(
    "derives every code point Unicode 12.0 assigns to IANA's published value",
    () => {
      const differences: string[] = [];
      let compared = 0;
      for (const line of readFileSync(csv, 'utf8').split('\n').slice(1)) {
        if (line.trim() === '') continue;
        const [codes, name] = line.trim().split(',');
        if (name === undefined || name === 'UNASSIGNED' || codes === undefined) continue;
        const [from, to] = codes.split('-').map((hex) => Number.parseInt(hex, 16));
        for (let cp = from ?? 0; cp <= (to ?? from ?? 0); cp++) {
          if (cp >= 0xd800 && cp <= 0xdfff) continue;
          compared++;
          if (idnaProperty(cp) !== name && differences.length < 20) {
            differences.push(
              `U+${cp.toString(16)}: 12.0 says ${name}, derived ${idnaProperty(cp)}`,
            );
          }
        }
      }
      expect(differences).toEqual([]);
      expect(compared).toBeGreaterThan(270_000);
    },
  );
});

describe('a code point where it stands (RFC 5892 Appendix A)', () => {
  it('A.1: ZWNJ needs a virama before it, or a joining context across it', () => {
    expect(idnaPermitted(`${KA_VIRAMA}${ZWNJ}${SSA}`, 2)).toBe(true);
    expect(idnaPermitted(`${BEH}${ZWNJ}${BEH}`, 1)).toBe(true);
    expect(idnaPermitted(`ab${ZWNJ}c`, 2)).toBe(false);
    expect(idnaPermitted(`${ZWNJ}ab`, 0)).toBe(false);
  });

  it('A.2: ZWJ needs a virama before it', () => {
    expect(idnaPermitted(`${KA_VIRAMA}${ZWJ}`, 2)).toBe(true);
    expect(idnaPermitted(`${BEH}${ZWJ}${BEH}`, 1)).toBe(false);
  });

  it('A.3: MIDDLE DOT between two l', () => {
    expect(idnaPermitted('l·l', 1)).toBe(true);
    expect(idnaPermitted('a·l', 1)).toBe(false);
    expect(idnaPermitted('l·', 1)).toBe(false);
  });

  it('A.4: GREEK LOWER NUMERAL SIGN before a Greek letter', () => {
    expect(idnaPermitted('͵α', 0)).toBe(true);
    expect(idnaPermitted('͵a', 0)).toBe(false);
    expect(idnaPermitted('͵', 0)).toBe(false);
  });

  it('A.5, A.6: Hebrew geresh and gershayim after a Hebrew letter', () => {
    expect(idnaPermitted('א׳', 1)).toBe(true);
    expect(idnaPermitted('א״', 1)).toBe(true);
    expect(idnaPermitted('a׳', 1)).toBe(false);
    expect(idnaPermitted('׳', 0)).toBe(false);
  });

  it('A.7: KATAKANA MIDDLE DOT in a label with Hiragana, Katakana or Han', () => {
    expect(idnaPermitted('ア・イ', 1)).toBe(true);
    expect(idnaPermitted('a・b', 1)).toBe(false);
  });

  it('A.8, A.9: Arabic-Indic and Extended Arabic-Indic digits are not mixed', () => {
    expect(idnaPermitted(`${BEH}١`, 1)).toBe(true);
    expect(idnaPermitted('١۱', 0)).toBe(false);
    expect(idnaPermitted('۱١', 0)).toBe(false);
  });

  it('permits a code point by its property or its rule', () => {
    expect(idnaPermitted('abc', 0)).toBe(true);
    expect(idnaPermitted('bücher', 1)).toBe(true);
    expect(idnaPermitted('B', 0)).toBe(false);
    expect(idnaPermitted('a͸', 1)).toBe(false);
    const label = `${KA_VIRAMA}${ZWNJ}${SSA}l·l${BEH}${ZWNJ}${BEH}xY`;
    for (let i = 0; i < label.length; i++) {
      const property = idnaProperty(label.codePointAt(i) ?? 0);
      expect(idnaPermitted(label, i), `index ${String(i)}`).toBe(
        property === 'PVALID' || property === 'CONTEXTJ' || property === 'CONTEXTO',
      );
    }
  });

  it('answers false for an index inside a surrogate pair', () => {
    expect(idnaPermitted('a😀', 0)).toBe(true);
    expect(idnaPermitted('a😀', 2)).toBe(false);
    expect(idnaPermitted('é𐎀', 2)).toBe(false);
  });

  it('refuses an index that is not one of the label', () => {
    const text = `a${ZWNJ}b`;
    for (const index of [-1, text.length, -2147483648, 2147483647, 0.5, Number.NaN]) {
      expect(() => idnaPermitted(text, index)).toThrow(RangeError);
    }
    expect(() => idnaPermitted('', 0)).toThrow(RangeError);
    expect(() => idnaPermitted(undefined as unknown as string, 0)).toThrow(TypeError);
  });
});

describe('the first code point of a label that is not permitted', () => {
  it('is none for a label of permitted code points', () => {
    expect(idnaCharacterViolation('bücher')).toBeUndefined();
    expect(idnaCharacterViolation(`${KA_VIRAMA}${ZWNJ}${SSA}`)).toBeUndefined();
    expect(idnaCharacterViolation('l·l')).toBeUndefined();
    // The empty label, the hyphens and a leading mark are the protocol's to judge.
    expect(idnaCharacterViolation('')).toBeUndefined();
    expect(idnaCharacterViolation('-ab-')).toBeUndefined();
    expect(idnaCharacterViolation('́a')).toBeUndefined();
  });

  const violations: readonly (readonly [string, IdnaRule, number, number])[] = [
    ['abc-Bx·', 'DISALLOWED_CHARACTER', 4, 0x42],
    ['bÜcher', 'DISALLOWED_CHARACTER', 1, 0xdc],
    ['a͸b', 'UNASSIGNED_CHARACTER', 1, 0x378],
    ['a·l', 'CHARACTER_OUT_OF_CONTEXT', 1, 0xb7],
    [`ab${ZWNJ}c`, 'CHARACTER_OUT_OF_CONTEXT', 2, 0x200c],
    ['a😀', 'DISALLOWED_CHARACTER', 1, 0x1f600],
  ];

  it.each(violations)('in %j is %s at %i', (label, rule, index, codePoint) => {
    const violation = idnaCharacterViolation(label);
    expect(violation).toMatchObject({ rule, index, codePoint });
    expect(violation?.message).toContain(
      `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`,
    );
  });

  it('refuses what is not a string', () => {
    expect(() => idnaCharacterViolation(null as unknown as string)).toThrow(TypeError);
  });
});

describe("RFC 5893's Bidi rule", () => {
  function where(
    label: string,
  ): readonly [IdnaRule | undefined, number | undefined, number | undefined] {
    const violation = idnaBidiViolation(label);
    return [violation?.rule, violation?.index, violation?.codePoint];
  }

  it('right-to-left text makes a bidi name (section 1.4)', () => {
    expect(idnaHasRightToLeft(ARABIC)).toBe(true);
    expect(idnaHasRightToLeft('a١')).toBe(true);
    expect(idnaHasRightToLeft('example')).toBe(false);
    expect(idnaHasRightToLeft('')).toBe(false);
  });

  it('passes well-formed labels', () => {
    expect(idnaBidiViolation(ARABIC)).toBeUndefined();
    expect(idnaBidiViolation(`${HEBREW}1`)).toBeUndefined();
    expect(idnaBidiViolation('example')).toBeUndefined();
    expect(idnaBidiViolation('abc1')).toBeUndefined();
  });

  it('rule 1: a label begins in one direction', () => {
    expect(idnaBidiViolation('1abc')?.message).toContain('rule 1');
    expect(where('1abc')).toEqual(['BIDI_RULE_1', 0, 0x31]);
  });

  it('rule 1: an empty label breaks it with no place', () => {
    expect(where('')).toEqual(['BIDI_RULE_1', undefined, undefined]);
    expect(Object.keys(idnaBidiViolation('') ?? {}).sort()).toEqual(['message', 'rule']);
    expect(idnaBidiViolation('')?.message).toContain('RFC 5893 §2 rule 1');
  });

  it('rule 2: a right-to-left label holds no left-to-right character', () => {
    expect(idnaBidiViolation(`${HEBREW}a`)?.message).toContain('rule 2');
    expect(where(`${HEBREW}a`)).toEqual(['BIDI_RULE_2', 4, 0x61]);
  });

  it('rule 3: a right-to-left label ends right-to-left or in a digit', () => {
    expect(idnaBidiViolation(`${HEBREW}-`)?.message).toContain('rule 3');
    expect(where(`${HEBREW}-`)).toEqual(['BIDI_RULE_3', 4, 0x2d]);
  });

  it('rule 4: a right-to-left label mixes no digit systems', () => {
    expect(idnaBidiViolation(`${ARABIC}1١`)?.message).toContain('rule 4');
    expect(where(`${ARABIC}1١`)).toEqual(['BIDI_RULE_4', undefined, undefined]);
  });

  it('rule 5: a left-to-right label holds no right-to-left character', () => {
    expect(idnaBidiViolation(`a${HEBREW}`)?.message).toContain('rule 5');
    expect(where(`a${HEBREW}`)).toEqual(['BIDI_RULE_5', 1, 0x5e9]);
  });

  it('rule 6: a left-to-right label ends left-to-right or in a digit', () => {
    expect(idnaBidiViolation('abc-')?.message).toContain('rule 6');
    expect(where('abc-')).toEqual(['BIDI_RULE_6', 3, 0x2d]);
  });

  it('an ending rule names the last character that is no mark', () => {
    expect(where('abc-́́')).toEqual(['BIDI_RULE_6', 3, 0x2d]);
    expect(where(`${HEBREW}-́`)).toEqual(['BIDI_RULE_3', 4, 0x2d]);
    expect(idnaBidiViolation(`${HEBREW}ְ`)).toBeUndefined();
  });

  it('refuses what is not a string', () => {
    expect(() => idnaHasRightToLeft(null as unknown as string)).toThrow(TypeError);
    expect(() => idnaBidiViolation(undefined as unknown as string)).toThrow(TypeError);
  });
});

describe('text that is not in Normalization Form C', () => {
  it('gets an answer and no error', () => {
    const texts = [
      `é${ZWNJ}x`,
      `á̖${ZWJ}`,
      `가${ZWNJ}가`,
      `${KA_VIRAMA}${ZWNJ}${SSA}̖́`,
      'ĺ·l',
      '͵ά',
      `\uDC00${ZWNJ}\uD800`,
      '・́ア',
      '٠۰́',
      ZWNJ,
      `${ZWJ}́`,
    ];
    for (const text of texts) {
      for (let i = 0; i < text.length; i++) {
        expect(typeof idnaPermitted(text, i)).toBe('boolean');
      }
      expect(() => idnaCharacterViolation(text)).not.toThrow();
      expect(() => idnaBidiViolation(text)).not.toThrow();
    }
  });
});

describe('the one Unicode version a host name is judged by', () => {
  it("judges on a host of the tables' version or later, and on no older one", () => {
    expect(judgesAt({ version: IDNA_UNICODE_VERSION, carried: true })).toBe(true);
    expect(judgesAt({ version: '18.0', carried: true })).toBe(true);
    expect(judgesAt({ version: IDNA_UNICODE_VERSION, carried: false })).toBe(false);
    expect(judgesAt({ version: '15.1', carried: true })).toBe(false);
  });

  it('finds a label in Normalization Form C run by run, between the code points it does not assign', () => {
    expect(isLabelNfc('b\u00FCcher')).toBe(true);
    expect(isLabelNfc('e\u0301')).toBe(false);
    expect(isLabelNfc('\u{105D2}\u0307')).toBe(false);
    expect(isLabelNfc('\u0378')).toBe(true);
    expect(isLabelNfc('\u{2FFFD}e\u0301\u0378a')).toBe(false);
    expect(isLabelNfc('a\u0378e\u0301')).toBe(false);
    expect(isLabelNfc('e\u{2FFFD}\u0301')).toBe(true);
    expect(isLabelNfc('')).toBe(true);
  });
});
