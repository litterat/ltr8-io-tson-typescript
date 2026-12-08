import { describe, expect, it } from 'vitest';
import { identifierProfile, identifierViolation } from '../../src/unicode/identifier-profile.js';
import type { ConfusableCollision } from '../../src/unicode/skeleton.js';
import { UNICODE_VERSIONS, unicodeOf } from '../../src/unicode/version.js';

// Skeleton distinctness over one scope, and the skeleton's removal of what renders as nothing.
// Confusable characters are built from their code points, never typed: two spellings that look
// alike cannot be reviewed as literals.

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

const UNICODE = unicodeOf('16.0');

/** Latin `pass`'s all-Cyrillic look-alike. */
const CYRILLIC_PASS = cp(0x440, 0x430, 0x455, 0x455);

/** U+0CE6 KANNADA DIGIT ZERO, which maps to `o` in 16.0 and to `O` in 17.0. */
const KANNADA_ZERO = cp(0xce6);

/** `names` after enough distinct filler to make a scope of some size. */
function large(...names: string[]): string[] {
  const padded: string[] = [];
  for (let i = 0; i < 20; i++) padded.push(`filler${String.fromCharCode(0x61 + i)}`);
  return [...padded, ...names];
}

function small(...names: string[]): ConfusableCollision | undefined {
  return UNICODE.firstCollision(names);
}

describe('a scope of names', () => {
  it('is asked what add would report, and is left as it was', () => {
    const scope = UNICODE.confusableScope();
    expect(scope.size()).toBe(0);
    expect(scope.lookAlike('pass')).toBeUndefined();
    expect(scope.size()).toBe(0);
    expect(scope.add('pass')).toBeUndefined();
    expect(scope.lookAlike(CYRILLIC_PASS)).toBe('pass');
    expect(scope.lookAlike('pass')).toBeUndefined();
    expect(scope.lookAlike('word')).toBeUndefined();
    expect(scope.size()).toBe(1);
    // A name reported is not held.
    expect(scope.add(CYRILLIC_PASS)).toEqual({ first: 'pass', second: CYRILLIC_PASS });
    expect(scope.add('pass')).toBeUndefined();
    expect(scope.size()).toBe(1);
    expect(scope.add('word')).toBeUndefined();
    expect(scope.size()).toBe(2);
    expect(scope.lookAlike(CYRILLIC_PASS)).toBe('pass');
  });

  it('reports a pair earlier name first, at either size', () => {
    const expected = { first: 'pass', second: CYRILLIC_PASS };
    expect(small('id', 'pass', 'note', CYRILLIC_PASS)).toEqual(expected);
    expect(UNICODE.firstCollision(large('pass', CYRILLIC_PASS))).toEqual(expected);
  });

  it('finds a pair of ASCII alone: m reads as rn', () => {
    const expected = { first: 'payment', second: 'payrnent' };
    expect(small('payment', 'payrnent')).toEqual(expected);
    expect(UNICODE.firstCollision(large('payment', 'payrnent'))).toEqual(expected);
  });

  it('takes a repeat for a duplicate, which collides with nothing', () => {
    expect(small('pass', 'pass')).toBeUndefined();
    expect(UNICODE.firstCollision(large('pass', 'pass'))).toBeUndefined();
    expect(small('pass', 'pass', CYRILLIC_PASS)).toEqual({ first: 'pass', second: CYRILLIC_PASS });
  });

  it('answers at the second name of a pair', () => {
    const scope = UNICODE.confusableScope();
    expect(scope.add('pass')).toBeUndefined();
    expect(scope.add('note')).toBeUndefined();
    expect(scope.add(CYRILLIC_PASS)).toEqual({ first: 'pass', second: CYRILLIC_PASS });
    expect(scope.add('pass')).toBeUndefined();
  });

  it("judges by its own version's skeletons", () => {
    const names = ['o', KANNADA_ZERO];
    expect(unicodeOf('16.0').firstCollision(names)).toEqual({ first: 'o', second: KANNADA_ZERO });
    expect(unicodeOf('17.0').firstCollision(names)).toBeUndefined();
    const scope = unicodeOf('17.0').confusableScope();
    expect(scope.add('o')).toBeUndefined();
    expect(scope.add(KANNADA_ZERO)).toBeUndefined();
  });

  it('passes distinguishable names, and a scope of none or one', () => {
    expect(small('id', 'customer', 'placed', 'lines', 'note')).toBeUndefined();
    expect(UNICODE.firstCollision(large('id', 'customer'))).toBeUndefined();
    expect(small()).toBeUndefined();
    expect(small('pass')).toBeUndefined();
  });

  it('takes any iterable of names', () => {
    expect(UNICODE.firstCollision(new Set(['pass', CYRILLIC_PASS]))).toEqual({
      first: 'pass',
      second: CYRILLIC_PASS,
    });
  });
});

describe('two strings', () => {
  it('are confusable when they differ and share a skeleton', () => {
    expect(UNICODE.confusable('pass', CYRILLIC_PASS)).toBe(true);
    expect(UNICODE.confusable('payrnent', 'payment')).toBe(true);
    expect(UNICODE.confusable('pass', 'pass')).toBe(false);
    expect(UNICODE.confusable('', '')).toBe(false);
    expect(UNICODE.confusable('pass', 'note')).toBe(false);
    // A skeleton keeps case.
    expect(UNICODE.confusable('PayPal', 'paypal')).toBe(false);
    expect(unicodeOf('16.0').confusable('o', KANNADA_ZERO)).toBe(true);
    expect(unicodeOf('17.0').confusable('o', KANNADA_ZERO)).toBe(false);
    for (const [first, second] of [
      ['pass', CYRILLIC_PASS],
      ['pass', 'pass'],
      ['id', 'note'],
    ] as const) {
      expect(UNICODE.confusable(first, second)).toBe(small(first, second) !== undefined);
    }
  });
});

describe('a skeleton and what renders as nothing', () => {
  it.each(UNICODE_VERSIONS)('leaves out a default ignorable character, %s', (version) => {
    // A soft hyphen, a combining grapheme joiner, a joiner and two variation selectors. UTS #39
    // removes the default ignorable code points from a skeleton from Unicode 15.1, so a name
    // holding one is confusable with the name without it.
    const unicode = unicodeOf(version);
    for (const ignorable of [0xad, 0x34f, 0x200c, 0xfe00, 0xe0100]) {
      const withIt = `pay${cp(ignorable)}pal`;
      expect(unicode.skeleton(withIt)).toBe(unicode.skeleton('paypal'));
      expect(unicode.confusable(withIt, 'paypal')).toBe(true);
      expect(unicode.confusable('paypal', withIt)).toBe(true);
      expect(unicode.skeleton(cp(ignorable))).toBe('');
    }
    expect(unicode.firstCollision(['abcd', `ab${cp(0xfe00)}cd`])).toBeDefined();
    expect(unicode.skeleton('')).toBe('');
  });

  it('makes a joiner a profile admits confusable with the name without it', () => {
    // A Persian word with the ZWNJ its spelling needs, and the same letters without it: one
    // name to a reader, and one skeleton.
    const withIt = cp(0x645, 0x6cc, 0x200c, 0x62e, 0x648, 0x627, 0x647, 0x645);
    const without = cp(0x645, 0x6cc, 0x62e, 0x648, 0x627, 0x647, 0x645);
    expect(identifierViolation(identifierProfile(), withIt)).toBeUndefined();
    expect(UNICODE.confusable(withIt, without)).toBe(true);
  });

  it.each(UNICODE_VERSIONS)('removes an ignorable character the table maps, %s', (version) => {
    // U+3164 HANGUL FILLER is default ignorable and confusables.txt maps it to U+1160: the
    // removal comes before the mapping, so it leaves nothing.
    expect(unicodeOf(version).skeleton(`a${cp(0x3164)}`)).toBe('a');
  });
});
