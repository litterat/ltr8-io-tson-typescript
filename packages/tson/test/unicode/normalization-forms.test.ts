import { describe, expect, it } from 'vitest';
import { isNfc, nfc } from '../../src/unicode/nfc.js';
import {
  normalize,
  isNormalized,
  nfd,
  nfkc,
  nfkcCasefold,
  nfkd,
  type Normalization,
} from '../../src/unicode/normalization.js';
import { isDefaultIgnorable } from '../../src/unicode/properties.js';

// The seven forms: what each does to text, and what each answers for text already in it.
// Characters beyond ASCII are built from their code points.

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

const FORMS: readonly Normalization[] = [
  'NONE',
  'NFC',
  'NFD',
  'NFKC',
  'NFKD',
  'NFKC_CASEFOLD',
  'ASCII_CASEFOLD',
];

const E_ACUTE = cp(0xe9);
const ACUTE = cp(0x301);
const FI = cp(0xfb01);

describe('ASCII case folding', () => {
  it('lowercases the ASCII letters', () => {
    expect(normalize('ASCII_CASEFOLD', 'Content-Type')).toBe('content-type');
    expect(normalize('ASCII_CASEFOLD', `CAF${cp(0xc9)}`)).toBe(`caf${cp(0xc9)}`);
  });

  it('tells folded text from text that is not', () => {
    expect(isNormalized('ASCII_CASEFOLD', 'idempotency-key')).toBe(true);
    expect(isNormalized('ASCII_CASEFOLD', 'Idempotency-Key')).toBe(false);
  });

  it('leaves compatibility characters alone', () => {
    const fullWidthC = `${cp(0xff23)}ontent`;
    expect(normalize('ASCII_CASEFOLD', fullWidthC)).toBe(fullWidthC);
    const kelvin = `${cp(0x212a)}eep`;
    expect(normalize('ASCII_CASEFOLD', kelvin)).toBe(kelvin);
    const longS = `pre${cp(0x17f)}ent`;
    expect(normalize('ASCII_CASEFOLD', longS)).toBe(longS);
    expect(normalize('ASCII_CASEFOLD', `AB${cp(0xad)}C`)).toBe(`ab${cp(0xad)}c`);
  });

  it('does not normalize', () => {
    expect(normalize('ASCII_CASEFOLD', `E${ACUTE}`)).toBe(`e${ACUTE}`);
  });
});

describe('the decomposed forms', () => {
  it('split what the composed forms join', () => {
    const composed = `caf${E_ACUTE}`;
    const decomposed = `cafe${ACUTE}`;
    expect(normalize('NFD', composed)).toBe(decomposed);
    expect(normalize('NFKD', composed)).toBe(decomposed);
    expect(normalize('NFC', decomposed)).toBe(composed);
    expect(normalize('NFD', FI)).toBe(FI);
    expect(normalize('NFKD', FI)).toBe('fi');
    expect(normalize('NFKD', `${cp(0xff45)}${ACUTE}`)).toBe(`e${ACUTE}`);
    expect(isNormalized('NFD', decomposed)).toBe(true);
    expect(isNormalized('NFD', composed)).toBe(false);
    expect(isNormalized('NFKD', decomposed)).toBe(true);
    expect(isNormalized('NFKD', FI)).toBe(false);
    expect(isNormalized('NFD', FI)).toBe(true);
  });

  it('are the functions of the same name', () => {
    expect(nfd(`caf${E_ACUTE}`)).toBe(`cafe${ACUTE}`);
    expect(nfkd(FI)).toBe('fi');
    expect(nfd('plain')).toBe('plain');
    expect(nfkd('plain')).toBe('plain');
  });
});

describe('every form', () => {
  it('leaves text already in it as it is', () => {
    for (const form of FORMS) {
      const text = normalize(form, `Caf${E_ACUTE} ${FI}le`);
      expect(isNormalized(form, text), form).toBe(true);
      expect(normalize(form, text), form).toBe(text);
    }
  });

  it('is a function over text', () => {
    const fold = (text: string): string => normalize('NFKC_CASEFOLD', text);
    expect([`Stra${cp(0xdf)}e`, `${FI}le`].map(fold)).toEqual(['strasse', 'file']);
  });
});

describe('NFC', () => {
  it('is told of text above the combining marks', () => {
    expect(isNfc(cp(0x3b1, 0x3b2, 0x3b3))).toBe(true);
    expect(isNfc(`cafe${ACUTE}`)).toBe(false);
    expect(isNfc('')).toBe(true);
    expect(isNormalized('NFC', `cafe${ACUTE}`)).toBe(false);
  });

  it('composes a decomposed name, and leaves a composed one', () => {
    expect(nfc(`cafe${ACUTE}`)).toBe(`caf${E_ACUTE}`);
    expect(nfc(`caf${E_ACUTE}_total`)).toBe(`caf${E_ACUTE}_total`);
    expect(nfc(cp(0x3b1, 0x3b2, 0x3b3))).toBe(cp(0x3b1, 0x3b2, 0x3b3));
  });

  it('holds of every character and pair below the combining marks', () => {
    // What the fast path stands on: below U+0300 no reordering and no composition can involve a
    // string made only of such characters.
    for (let first = 0; first < 0x300; first++) {
      for (let second = 0; second < 0x300; second++) {
        const pair = String.fromCharCode(first, second);
        if (pair.normalize('NFC') !== pair) {
          throw new Error(`U+${first.toString(16)} U+${second.toString(16)} is not NFC`);
        }
      }
    }
  });
});

describe('NFKC', () => {
  it('folds the fi ligature and a full-width letter', () => {
    expect(nfkc(`${FI}le`)).toBe('file');
    expect(nfkc(`${cp(0xff23)}afe${ACUTE}`)).toBe(`Caf${E_ACUTE}`);
    expect(nfkc(`Caf${E_ACUTE}`)).toBe(`Caf${E_ACUTE}`);
  });
});

describe('toNFKC_Casefold', () => {
  it('lowercases ASCII, and leaves folded text as it is', () => {
    expect(nfkcCasefold('Content-Type')).toBe('content-type');
    expect(nfkcCasefold('idempotency-key')).toBe('idempotency-key');
    const folded = `caf${E_ACUTE}_${cp(0x3b1, 0x3b2)}`;
    expect(nfkcCasefold(folded)).toBe(folded);
    expect(normalize('NFKC_CASEFOLD', folded)).toBe(folded);
  });

  it('folds compatibility characters to their ASCII forms', () => {
    expect(nfkcCasefold(cp(0xff23, 0xff4f, 0xff4e, 0xff54, 0xff45, 0xff4e, 0xff54))).toBe(
      'content',
    );
    expect(nfkcCasefold(`${FI}le`)).toBe('file');
    expect(nfkcCasefold(cp(0x212a))).toBe('k');
  });

  it('folds sharp s to two letters, the capital needing a second pass', () => {
    expect(nfkcCasefold(`stra${cp(0xdf)}e`)).toBe('strasse');
    expect(nfkcCasefold(cp(0x1e9e))).toBe('ss');
  });

  it('folds dotless i to itself', () => {
    expect(nfkcCasefold(cp(0x131))).toBe(cp(0x131));
    expect(nfkcCasefold(cp(0x130))).toBe(`i${cp(0x307)}`);
  });

  it('folds Cherokee to uppercase', () => {
    expect(nfkcCasefold(cp(0xab70))).toBe(cp(0x13a0));
    expect(nfkcCasefold(cp(0x13f8))).toBe(cp(0x13f0));
    expect(nfkcCasefold(cp(0x13a0))).toBe(cp(0x13a0));
  });

  it('folds final sigma and micro to their ordinary forms', () => {
    expect(nfkcCasefold(cp(0x3c2))).toBe(cp(0x3c3));
    expect(nfkcCasefold(cp(0xb5))).toBe(cp(0x3bc));
  });

  it('removes the default ignorables', () => {
    expect(nfkcCasefold(`a${cp(0x200d)}b`)).toBe('ab');
    expect(nfkcCasefold(`a${cp(0xad)}b`)).toBe('ab');
    expect(isDefaultIgnorable(0xe0001)).toBe(true);
    expect(isDefaultIgnorable(0x61)).toBe(false);
  });

  it('answers in NFC', () => {
    expect(nfkcCasefold(`CAFE${ACUTE}`)).toBe(`caf${E_ACUTE}`);
  });

  it('tells folded text from text that is not', () => {
    expect(isNormalized('NFKC_CASEFOLD', 'strasse')).toBe(true);
    expect(isNormalized('NFKC_CASEFOLD', `Stra${cp(0xdf)}e`)).toBe(false);
  });
});
