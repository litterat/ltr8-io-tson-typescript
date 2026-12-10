import { numberGrammar, type NumberGrammar } from '../../src/number/index.js';

/** The grammar with every switch on, which the library does not name: the tests' oracle reads it. */
export const ALL_ON: NumberGrammar = numberGrammar({
  allowPlusSign: true,
  allowLeadingPoint: true,
  allowSeparators: true,
  allowRadixPrefixes: true,
  allowSpecialValues: true,
});

/** The five switches, in the order of the bits of {@link grammarOf}'s mask. */
export const SWITCHES = [
  'allowPlusSign',
  'allowLeadingPoint',
  'allowSeparators',
  'allowRadixPrefixes',
  'allowSpecialValues',
] as const;

export type Switch = (typeof SWITCHES)[number];

/** The grammar whose switch `b` is on where bit `b` of `mask` is set: 32 grammars, 0 to 31. */
export function grammarOf(mask: number): NumberGrammar {
  return numberGrammar({
    allowPlusSign: (mask & 1) !== 0,
    allowLeadingPoint: (mask & 2) !== 0,
    allowSeparators: (mask & 4) !== 0,
    allowRadixPrefixes: (mask & 8) !== 0,
    allowSpecialValues: (mask & 16) !== 0,
  });
}

/** The four entry points, each as "the form, or `undefined`", so that one loop compares them all. */
export const ENTRY_POINTS = {
  PARSE: (grammar: NumberGrammar, text: string): unknown => grammar.tryParse(text),
  HEX_FLOAT: (grammar: NumberGrammar, text: string): unknown => grammar.tryParseHexFloat(text),
  RATIONAL: (grammar: NumberGrammar, text: string): unknown => grammar.tryParseRational(text),
  COMPLEX: (grammar: NumberGrammar, text: string): unknown => grammar.tryParseComplex(text),
} as const;

export type EntryPoint = keyof typeof ENTRY_POINTS;

/**
 * A value as text that is the same for the same data whatever the order its fields were set
 * in, and that tells an absent field from every present one.
 */
export function show(value: unknown): string {
  if (value === undefined) {
    return 'undefined';
  }
  if (typeof value !== 'object' || value === null) {
    return JSON.stringify(value);
  }
  const fields = Object.entries(value)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, field]) => `${name}:${show(field)}`);
  return `{${fields.join(',')}}`;
}

/** A generator of the same numbers on every run and host, from 0 up to but not 1 (mulberry32). */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The pieces numbers are made of, so that a random text is near a number far more often than a
 * random string of characters is. The last is a digit of another script.
 */
export const FRAGMENTS = [
  '-',
  '+',
  '0',
  '1',
  '9',
  '00',
  '12',
  '.',
  '.5',
  'e',
  'E',
  'e+',
  'e-',
  '_',
  'x',
  '0x',
  '1F',
  'o',
  'b',
  'p',
  '.nan',
  '.inf',
  '.infinity',
  'nan',
  'Infinity',
  'i',
  'j',
  '/',
  ' ',
  '\u0660',
] as const;

/** One to six fragments, joined. */
export function fuzz(random: () => number): string {
  const count = 1 + Math.floor(random() * 6);
  let text = '';
  for (let i = 0; i < count; i++) {
    text += FRAGMENTS[Math.floor(random() * FRAGMENTS.length)] ?? '';
  }
  return text;
}

/** Every string over `alphabet` of length 0 to `longest`. */
export function everyString(alphabet: readonly string[], longest: number): string[] {
  const all = [''];
  let previous = [''];
  for (let length = 1; length <= longest; length++) {
    const next: string[] = [];
    for (const prefix of previous) {
      for (const character of alphabet) {
        next.push(prefix + character);
      }
    }
    all.push(...next);
    previous = next;
  }
  return all;
}
