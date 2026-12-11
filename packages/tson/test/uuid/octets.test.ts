import { describe, expect, it } from 'vitest';
import {
  isValidUuid,
  parseUuid,
  tryParseUuid,
  UuidConstraintError,
  uuidParser,
  UuidSyntaxError,
  type UuidParser,
} from '../../src/uuid/index.js';

/**
 * A text held as its octets, ASCII or UTF-8, is read as the string it encodes: the same UUID,
 * or the same refusal with the same reason and index. Octets that encode no text are refused as
 * any other, and an octet beyond ASCII is never a digit nor a hyphen.
 */
const VALID = 'f81d4fae-7dec-11d0-a765-00a0c91e6bf6';
const V1 = 'c232ab00-9414-11ec-b3c8-9f6bdeced846';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
const V7_ONLY = uuidParser({ versions: [7] });
const ANY = uuidParser();

const TEXTS: readonly string[] = [
  VALID,
  VALID.toUpperCase(),
  'F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6',
  '00000000-0000-0000-0000-000000000000',
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
  V1,
  V7,
  '',
  'f81d4fae',
  'f81d4fae-',
  `${VALID}0`,
  `${VALID}\n`,
  `${VALID}é`,
  `${VALID}𝟏`,
  'f81d4fae7dec-11d0-a765-00a0c91e6bf6',
  'f81d4fae‐7dec-11d0-a765-00a0c91e6bf6',
  '1-2-3-4-5',
  `{${VALID}}`,
  `urn:uuid:${VALID}`,
  ` ${VALID}`,
  `１${VALID.slice(1)}`,
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf١',
  'f81d4fae-7dec-11d0-ａ765-00a0c91e6bf6',
  'f81d4fae-7dec-11d0-a765-00a0c91e6b𝟏',
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf𝟏',
  `é${VALID.slice(1)}`,
  `\u0000${VALID.slice(1)}`,
];

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

/** What `parse` came to: the UUID, or the constraint and the UUID, or the reason and index. */
function outcome(parse: () => string): string {
  try {
    return `value ${parse()}`;
  } catch (e) {
    if (e instanceof UuidConstraintError) {
      return `constraint ${e.constraint} ${e.uuid}`;
    }
    if (e instanceof UuidSyntaxError) {
      return `syntax ${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
}

function refusalOf(parse: () => unknown): unknown {
  try {
    parse();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('a UUID read from the octets of its text', () => {
  it.each(TEXTS)('reads the octets of %j as the string they encode', (text) => {
    const octets = utf8(text);
    const expected = outcome(() => parseUuid(text));
    const accepted = expected.startsWith('value');
    expect([
      outcome(() => parseUuid(octets)),
      outcome(() => ANY.parse(octets)),
      tryParseUuid(octets),
      isValidUuid(octets),
      ANY.tryParse(octets),
      ANY.isValid(octets),
    ]).toEqual([expected, expected, tryParseUuid(text), accepted, tryParseUuid(text), accepted]);
  });

  it.each(TEXTS)('a parser judges the octets of %j as it judges the string', (text) => {
    const octets = utf8(text);
    expect([
      outcome(() => V7_ONLY.parse(octets)),
      V7_ONLY.tryParse(octets),
      V7_ONLY.isValid(octets),
    ]).toEqual([outcome(() => V7_ONLY.parse(text)), V7_ONLY.tryParse(text), V7_ONLY.isValid(text)]);
  });

  it('answers the text in lower case, which is the UUID', () => {
    expect(parseUuid(ascii(VALID.toUpperCase()))).toBe(VALID);
  });

  it('reads a view of a larger array as its own text, and indexes a refusal into the view', () => {
    const buffer = ascii(`{"id":"${V1}00"}`);
    const from = 7;
    expect([
      parseUuid(buffer.subarray(from, from + 36)),
      outcome(() => parseUuid(buffer.subarray(from, from + 9))),
      outcome(() => parseUuid(buffer.subarray(from, from + 37))),
      outcome(() => parseUuid(buffer.subarray(from, from))),
      outcome(() => parseUuid(buffer.subarray(from - 1, from + 35))),
      outcome(() => parseUuid(buffer)),
    ]).toEqual([
      V1,
      'syntax LENGTH 9',
      'syntax LENGTH 36',
      'syntax LENGTH 0',
      'syntax DIGIT 0',
      'syntax DIGIT 0',
    ]);
  });

  it('does not keep the array', () => {
    const octets = ascii(VALID);
    const uuid = parseUuid(octets);
    octets.fill(0x30);
    expect(uuid).toBe(VALID);
  });

  it('refuses octets that encode no text where they stand', () => {
    const at = (index: number, ...octets: number[]): Uint8Array => {
      const out = Array.from(ascii(VALID));
      out.splice(index, 1, ...octets);
      return Uint8Array.from(out);
    };
    expect([
      outcome(() => parseUuid(at(0, 0xff))),
      outcome(() => parseUuid(at(8, 0xff))),
      outcome(() => parseUuid(at(35, 0xc0))),
      outcome(() => parseUuid(Uint8Array.from([...ascii(VALID), 0xff]))),
      outcome(() => parseUuid(Uint8Array.from([...ascii(VALID), 0xed, 0xa0, 0x80]))),
      // An overlong encoding of a hyphen, where a hyphen belongs, is no hyphen.
      outcome(() => parseUuid(at(8, 0xc0, 0xad))),
    ]).toEqual([
      'syntax DIGIT 0',
      'syntax SEPARATOR 8',
      'syntax DIGIT 35',
      'syntax LENGTH 36',
      'syntax LENGTH 36',
      'syntax SEPARATOR 8',
    ]);
  });

  it('judges every octet in every place as the character of its value', () => {
    // The string of the same values, each octet a character at its own index, is what the scan
    // of a string judges: an octet whose low seven bits are a digit's or a hyphen's is neither.
    const differing: string[] = [];
    const octets = ascii(VALID);
    for (let at = 0; at < octets.length; at++) {
      const kept = octets[at] ?? 0;
      for (let value = 0; value <= 0xff; value++) {
        octets[at] = value;
        const text = String.fromCharCode(...octets);
        const expected = outcome(() => parseUuid(text));
        const answered = outcome(() => parseUuid(octets));
        if (
          answered !== expected ||
          isValidUuid(octets) !== isValidUuid(text) ||
          tryParseUuid(octets) !== tryParseUuid(text)
        ) {
          differing.push(`${String(value)} at ${String(at)}: ${answered}, expected ${expected}`);
        }
      }
      octets[at] = kept;
    }
    expect(differing).toEqual([]);
  });

  it('a refusal by a constraint carries the UUID the octets name', () => {
    const refusal = refusalOf(() => V7_ONLY.parse(ascii(V1.toUpperCase())));
    expect(refusal).toEqual(
      expect.objectContaining({ name: 'UuidConstraintError', constraint: 'VERSIONS', uuid: V1 }),
    );
  });

  it.each<readonly [string, Uint8Array, string]>([
    ['short', ascii('f81d4fae'), 'expected 36 octets, found 8 in "f81d4fae"'],
    ['none', new Uint8Array(0), 'expected 36 octets, found 0 in ""'],
    [
      'long',
      ascii(`${VALID}${'0'.repeat(100)}`),
      'expected 36 octets, found 136 in "f81d4fae-7dec-11d0-a765-00a0c91e6bf60000..."',
    ],
    [
      'beyond ASCII',
      utf8('é81d4fae'),
      'expected a hexadecimal digit at index 0 in "\\u00C3\\u00A981d4fae"',
    ],
    [
      'a line of a log',
      ascii('f81d4fae\n[INFO] "forged"'),
      'expected \'-\' at index 8 in "f81d4fae\\u000A[INFO] \\u0022forged\\u0022"',
    ],
    [
      'no UTF-8',
      Uint8Array.from([0xff, 0x00]),
      'expected a hexadecimal digit at index 0 in "\\u00FF\\u0000"',
    ],
  ])(
    'the message of a refusal of octets, %s, quotes each as the character of its value',
    (_name, octets, message) => {
      expect(refusalOf(() => parseUuid(octets))).toEqual(
        expect.objectContaining({ name: 'UuidSyntaxError', message }),
      );
    },
  );

  const notOctets: readonly (readonly [string, unknown])[] = [
    ['an array of numbers', Array.from(ascii(VALID))],
    ['an ArrayBuffer', ascii(VALID).buffer],
    ['a DataView', new DataView(ascii(VALID).buffer)],
    ['a Uint16Array', Uint16Array.from(ascii(VALID))],
    ['a Uint8ClampedArray', Uint8ClampedArray.from(ascii(VALID))],
  ];

  it.each(notOctets)('%s is no text: parse refuses it with a TypeError', (_name, value) => {
    const parsers: readonly UuidParser['parse'][] = [parseUuid, ANY.parse];
    expect(parsers.map((parse) => refusalOf(() => parse(value as Uint8Array)))).toEqual([
      new TypeError('text must be a string or a Uint8Array'),
      new TypeError('text must be a string or a Uint8Array'),
    ]);
  });

  it.each(notOctets)('%s is no text to the forms that do not throw', (_name, value) => {
    const given = value as Uint8Array;
    expect([
      tryParseUuid(given),
      isValidUuid(given),
      ANY.tryParse(given),
      ANY.isValid(given),
    ]).toEqual([undefined, false, undefined, false]);
  });
});
