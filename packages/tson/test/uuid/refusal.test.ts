import { describe, expect, it } from 'vitest';
import {
  isValidUuid,
  parseUuid,
  UuidConstraintError,
  uuidParser,
  uuidRefusal,
  UuidSyntaxError,
  type UuidParser,
  type UuidRefusal,
} from '../../src/uuid/index.js';

/**
 * A refusal answered as data is the refusal thrown: the same reason and index, or the same
 * constraint and UUID, of a string and of octets, and nothing of a text that is read.
 */

/** What a raising read threw, as the data a refusal function answers, or `undefined` if it read. */
function thrownBy(read: () => unknown): UuidRefusal | undefined {
  try {
    read();
  } catch (e) {
    if (e instanceof UuidSyntaxError) {
      return { reason: e.reason, index: e.index };
    }
    if (e instanceof UuidConstraintError) {
      return { constraint: e.constraint, uuid: e.uuid };
    }
    throw e;
  }
  return undefined;
}

/** A generator of 32-bit numbers from a fixed seed, so that a failure repeats. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return (mixed ^ (mixed >>> 14)) >>> 0;
  };
}

const DIGITS = Array.from('0123456789abcdefABCDEF');

/**
 * What is put where it does not belong: a hyphen, a letter past `f`, punctuation of the other
 * forms, a control, digits of other scripts, a character outside the Basic Multilingual Plane
 * and the halves of a pair alone.
 */
const STRAY: readonly string[] = [
  '-',
  'g',
  'G',
  ' ',
  '{',
  '}',
  ':',
  '\u0000',
  '\u007f',
  'é',
  '١',
  '１',
  '\u{1d7d8}',
  '\ud83d',
  '\ude00',
];

/** The digit that holds the variant, of each of the four variants. */
const VARIANT_DIGITS = Array.from('0789abcef');

/**
 * Texts near a UUID's: a UUID of any variant and version, and two in three of them with a
 * character replaced, put in or left out, or cut short, or with more after.
 */
function texts(seed: number, count: number): string[] {
  const next = seeded(seed);
  const below = (limit: number): number => next() % limit;
  const drawn = (pool: readonly string[]): string => pool[below(pool.length)] ?? '0';
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const units: string[] = [];
    for (let at = 0; at < 36; at++) {
      const separator = at === 8 || at === 13 || at === 18 || at === 23;
      units.push(separator ? '-' : at === 19 ? drawn(VARIANT_DIGITS) : drawn(DIGITS));
    }
    for (let change = below(3); change > 0; change--) {
      const at = below(units.length + 1);
      switch (below(6)) {
        case 0:
          units.splice(at, 1, drawn(STRAY));
          break;
        case 1:
          units.splice(at, 0, drawn(STRAY));
          break;
        case 2:
          units.splice(at, 0, drawn(DIGITS));
          break;
        case 3:
          units.splice(at, 1);
          break;
        case 4:
          units.length = at;
          break;
        default:
          units.push(drawn(DIGITS), drawn(STRAY));
      }
    }
    out.push(units.join(''));
  }
  return out;
}

/** The text with each unit outside printable ASCII as its number, for the name of a failure. */
function shown(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out +=
      unit >= 0x20 && unit <= 0x7e ? text.charAt(i) : `\\u${unit.toString(16).padStart(4, '0')}`;
  }
  return `"${out}"`;
}

/** The text as octets: UTF-8, a half of a pair alone as the three octets of its number. */
function octetsOf(text: string): Uint8Array {
  const out: number[] = [];
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    if (point < 0x80) {
      out.push(point);
    } else if (point < 0x800) {
      out.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
    } else if (point < 0x10000) {
      out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
    } else {
      out.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
    }
  }
  return Uint8Array.from(out);
}

const NIL = '00000000-0000-0000-0000-000000000000';
const V4 = '919108f7-52d1-4320-9bac-f847db4148a8';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';

describe('uuidRefusal', () => {
  it('answers what parseUuid throws, and nothing where it reads, of a string and of octets', () => {
    let refused = 0;
    let read = 0;
    for (const text of texts(1, 20000)) {
      for (const given of [text, octetsOf(text)]) {
        const named = `${typeof given === 'string' ? 'string' : 'octets'} ${shown(text)}`;
        const answered = uuidRefusal(given);
        expect(answered, named).toEqual(thrownBy(() => parseUuid(given)));
        expect(answered === undefined, named).toBe(isValidUuid(given));
        if (answered === undefined) {
          read++;
        } else {
          refused++;
        }
      }
    }
    // The texts drawn are of both kinds, so that neither half of the claim is held by none.
    expect(refused).toBeGreaterThan(5000);
    expect(read).toBeGreaterThan(5000);
  });

  it('states an index with every reason, that of the length among them', () => {
    const answers = [
      uuidRefusal(''),
      uuidRefusal(V4.slice(0, 35)),
      uuidRefusal(`${V4}0`),
      uuidRefusal(V4.replace('-', '0')),
      uuidRefusal(`${V4.slice(0, 35)}g`),
    ];
    expect(answers).toEqual([
      { reason: 'LENGTH', index: 0 },
      { reason: 'LENGTH', index: 35 },
      { reason: 'LENGTH', index: 36 },
      { reason: 'SEPARATOR', index: 8 },
      { reason: 'DIGIT', index: 35 },
    ]);
    for (const answer of answers) {
      expect(answer !== undefined && 'index' in answer).toBe(true);
    }
  });

  it('counts what it was given: units of a string, octets of an array', () => {
    // Every character before a refusal is ASCII, so the two count alike up to it: a character
    // of two units and four octets is refused where it stands, and is past the length after.
    const first = `\u{1d7d8}${V4.slice(2)}`;
    expect(uuidRefusal(first)).toEqual({ reason: 'DIGIT', index: 0 });
    expect(uuidRefusal(octetsOf(first))).toEqual({ reason: 'DIGIT', index: 0 });
    const longer = `${V4}\u{1d7d8}`;
    expect(uuidRefusal(longer)).toEqual({ reason: 'LENGTH', index: 36 });
    expect(uuidRefusal(octetsOf(longer))).toEqual({ reason: 'LENGTH', index: 36 });
    // A view is read as its own text, and the index is into the view.
    const within = octetsOf(`xy${V4.slice(0, 20)}z${V4.slice(21)}0-0`).subarray(2, 38);
    expect(uuidRefusal(within)).toEqual({ reason: 'DIGIT', index: 20 });
  });

  it('answers frozen data', () => {
    for (const text of ['', V4.slice(1), V4.replace('-', ':'), `${V4}-`]) {
      expect(Object.isFrozen(uuidRefusal(text)), text).toBe(true);
      expect(Object.isFrozen(uuidRefusal(octetsOf(text))), text).toBe(true);
    }
  });

  it('throws a TypeError for what is no text, as parseUuid does', () => {
    const given: readonly unknown[] = [42, null, undefined, {}, [0x30], new Uint16Array(36)];
    for (const value of given) {
      expect(() => uuidRefusal(value as string)).toThrow(TypeError);
      expect(() => parseUuid(value as string)).toThrow(TypeError);
    }
  });
});

describe("a parser's refusal", () => {
  const PARSERS: readonly (readonly [string, UuidParser])[] = [
    ['no option', uuidParser()],
    ['variants: [IETF]', uuidParser({ variants: ['IETF'] })],
    [
      'variants: [NCS_COMPATIBLE, RESERVED_FUTURE]',
      uuidParser({ variants: ['NCS_COMPATIBLE', 'RESERVED_FUTURE'] }),
    ],
    ['versions: [4]', uuidParser({ versions: [4] })],
    ['versions: [1, 6, 7]', uuidParser({ versions: [1, 6, 7] })],
    [
      'variants: [IETF, MICROSOFT_COMPATIBLE], versions: [0, 15]',
      uuidParser({ variants: ['IETF', 'MICROSOFT_COMPATIBLE'], versions: [0, 15] }),
    ],
  ];

  it('answers what parse throws, and nothing where it reads, of a string and of octets', () => {
    const constraints = new Set<string>();
    for (const text of texts(2, 2500)) {
      for (const given of [text, octetsOf(text)]) {
        for (const [options, parser] of PARSERS) {
          const named = `${options}: ${typeof given === 'string' ? 'string' : 'octets'} ${shown(text)}`;
          const answered = parser.refusal(given);
          expect(answered, named).toEqual(thrownBy(() => parser.parse(given)));
          expect(answered === undefined, named).toBe(parser.isValid(given));
          expect(answered === undefined, named).toBe(parser.tryParse(given) !== undefined);
          if (answered !== undefined && 'constraint' in answered) {
            constraints.add(answered.constraint);
          }
        }
      }
    }
    expect([...constraints].sort()).toEqual(['VARIANTS', 'VERSIONS']);
  });

  it('answers as uuidRefusal does where no option is set', () => {
    const any = uuidParser();
    for (const text of texts(3, 2000)) {
      expect(any.refusal(text), shown(text)).toEqual(uuidRefusal(text));
    }
  });

  it('names the option and the UUID where the text is a UUID', () => {
    const upper = V4.toUpperCase();
    const byVersion = uuidParser({ versions: [7] }).refusal(upper);
    expect(byVersion).toEqual({ constraint: 'VERSIONS', uuid: V4 });
    expect(Object.isFrozen(byVersion)).toBe(true);
    expect(uuidParser({ versions: [7] }).refusal(octetsOf(upper))).toEqual(byVersion);
    // The variant is judged first, and `versions` refuses a UUID that has no version.
    expect(uuidParser({ variants: ['IETF'], versions: [7] }).refusal(NIL)).toEqual({
      constraint: 'VARIANTS',
      uuid: NIL,
    });
    expect(uuidParser({ versions: [7] }).refusal(NIL)).toEqual({
      constraint: 'VERSIONS',
      uuid: NIL,
    });
    expect(uuidParser({ versions: [7] }).refusal(V7)).toBeUndefined();
  });

  it('refuses a text that is no UUID as such, whatever the options', () => {
    const refused = uuidParser({ versions: [7] }).refusal(V4.replace('-', '0'));
    expect(refused).toEqual({ reason: 'SEPARATOR', index: 8 });
    expect(Object.isFrozen(refused)).toBe(true);
  });

  it('is called alone', () => {
    const { refusal } = uuidParser({ versions: [7] });
    expect(refusal(V4)).toEqual({ constraint: 'VERSIONS', uuid: V4 });
  });

  it('throws a TypeError for what is no text, as parse does', () => {
    const parser = uuidParser({ versions: [7] });
    const given: readonly unknown[] = [42, null, undefined, {}];
    for (const value of given) {
      expect(() => parser.refusal(value as string)).toThrow(TypeError);
      expect(() => parser.parse(value as string)).toThrow(TypeError);
    }
  });
});
