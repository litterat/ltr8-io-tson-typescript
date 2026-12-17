import { describe, expect, it } from 'vitest';
import {
  TsonAtomParseError,
  TsonAtomTypeError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../src/core/errors.js';
import { createBinaryParser } from '../src/atom/numeric/binary.js';
import type { AtomToken } from '../src/atom/contract.js';
import type { BytesType } from '../src/schema/meta/atoms-bytes.js';

// §5.3: `!bytes` is Part 1's one binary annotation, and its spelling is base64. base64url/base32/
// hex are not Part 1 vocabulary any more (`reader-schemaless-vocabulary.test.ts` asserts that),
// but `createBinaryParser` stays parameterised over all four RFC 4648 alphabets for the schema
// layer's `bytes_type.encoding` selector to hand it one -- these tests exercise that
// encoding-parameterised decode logic directly, not a `!` annotation dispatch.

function token(text: string): AtomToken {
  return { text, form: 'single-line' };
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const BASE64: BytesType = { kind: 'bytes_type', encoding: 'BASE64' };
const BASE64URL: BytesType = { kind: 'bytes_type', encoding: 'BASE64URL' };
const BASE32: BytesType = { kind: 'bytes_type', encoding: 'BASE32' };
const HEX: BytesType = { kind: 'bytes_type', encoding: 'HEX' };

describe("§5.3 BASE64 -- !bytes' one alphabet", () => {
  it('decodes RFC 4648 §4 -- "ZGVhZGJlZWY=" decodes to the ASCII text "deadbeef"', () => {
    const value = createBinaryParser('bytes', BASE64).read(token('ZGVhZGJlZWY='));
    expect(hex(value)).toBe('6465616462656566');
  });

  it('RFC 4648 §5.3 requires padding -- "TWE" (missing the "=") is rejected, not silently accepted', () => {
    expect(() => createBinaryParser('bytes', BASE64).read(token('TWE'))).toThrow(
      TsonAtomParseError,
    );
    expect(createBinaryParser('bytes', BASE64).read(token('TWE='))).toBeInstanceOf(Uint8Array);
  });

  it("the standard alphabet doesn't include '-'/'_' -- base64url's characters are rejected here", () => {
    expect(() => createBinaryParser('bytes', BASE64).read(token('-_--'))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('BASE64URL -- a schema-layer bytes_type.encoding alphabet, RFC 4648 §5', () => {
  it('decodes RFC 4648 §5\'s URL-safe alphabet -- 0xfbffbe as "-_--"', () => {
    const value = createBinaryParser('base64url', BASE64URL).read(token('-_--'));
    expect(hex(value)).toBe('fbffbe');
  });
});

describe('BASE32 -- a schema-layer bytes_type.encoding alphabet, RFC 4648 §6', () => {
  it('decodes RFC 4648 §6 -- "MZXW6YTB" is one of RFC 4648 §10\'s own test vectors ("fooba")', () => {
    const value = createBinaryParser('base32', BASE32).read(token('MZXW6YTB'));
    expect(hex(value)).toBe('666f6f6261');
  });

  it("RFC 4648 §6's padding table only permits 0/1/3/4/6 trailing '=' in a length-8 block -- 2 is never legal", () => {
    expect(() => createBinaryParser('base32', BASE32).read(token('MZXW6Y=='))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('HEX -- a schema-layer bytes_type.encoding alphabet, RFC 4648 §8', () => {
  it('decodes RFC 4648 §8 base16', () => {
    const value = createBinaryParser('hex', HEX).read(token('deadbeef'));
    expect(hex(value)).toBe('deadbeef');
  });

  it("an odd number of hex digits can't encode a whole number of bytes", () => {
    expect(() => createBinaryParser('hex', HEX).read(token('abc'))).toThrow(TsonAtomParseError);
  });
});

describe('§5.3 bytes -- length bounds', () => {
  it('min_length/max_length validate the decoded byte count', () => {
    const bounded: BytesType = {
      kind: 'bytes_type',
      encoding: 'HEX',
      minLength: 2n,
      maxLength: 4n,
    };
    const parser = createBinaryParser('bounded', bounded);
    expect(parser.read(token('deadbeef'))).toHaveLength(4);
    expect(() => parser.read(token('de'.repeat(1)))).toThrow(TsonAtomValidationError);
    expect(() => parser.read(token('dead'.repeat(3)))).toThrow(TsonAtomValidationError);
  });
});

/** The refusal of a read, as its class, its message and its `expected` fragment. */
function refusal(constraints: BytesType, text: string): string {
  try {
    createBinaryParser('t', constraints).read(token(text));
  } catch (e) {
    if (e instanceof TsonAtomTypeError) {
      return `${e.name}|${e.message}|${e.expected}`;
    }
    throw e;
  }
  return 'accepted';
}

describe('§5.3 bytes -- the words of a refusal', () => {
  const parse = 'TsonAtomParseError';
  it.each([
    [
      BASE64,
      'TWE',
      `${parse}|"TWE" is not a valid base64 encoding -- length must be a multiple of 4 once padded (RFC 4648, §5.3)|a base64 encoding`,
    ],
    [
      BASE64,
      'TW$=',
      `${parse}|"TW$=" is not a valid base64 encoding -- "$" is not in the base64 alphabet (RFC 4648)|a base64 encoding`,
    ],
    // A `=` out of place is named as a character, whether or not padding could end there.
    [
      BASE64,
      'TW=A',
      `${parse}|"TW=A" is not a valid base64 encoding -- "=" is not in the base64 alphabet (RFC 4648)|a base64 encoding`,
    ],
    [
      BASE64,
      'TQ==TWFu',
      `${parse}|"TQ==TWFu" is not a valid base64 encoding -- "=" is not in the base64 alphabet (RFC 4648)|a base64 encoding`,
    ],
    // A run of more than two `=` ending the text is named for its length, before any character.
    [
      BASE64,
      'T===',
      `${parse}|"T===" is not a valid base64 encoding -- 3 trailing padding characters is not a legal count (RFC 4648)|a base64 encoding`,
    ],
    [
      BASE64,
      'TW$=====',
      `${parse}|"TW$=====" is not a valid base64 encoding -- 5 trailing padding characters is not a legal count (RFC 4648)|a base64 encoding`,
    ],
    [
      BASE64URL,
      '+/==',
      `${parse}|"+/==" is not a valid base64url encoding -- "+" is not in the base64url alphabet (RFC 4648)|a base64url encoding`,
    ],
    [
      BASE64URL,
      '-_==-_-_',
      `${parse}|"-_==-_-_" is not a valid base64url encoding -- "=" is not in the base64url alphabet (RFC 4648)|a base64url encoding`,
    ],
    [
      BASE32,
      'MY=====',
      `${parse}|"MY=====" is not a valid base32 encoding -- length must be a multiple of 8 once padded (RFC 4648 §6, §5.3)|a base32 encoding`,
    ],
    [
      BASE32,
      'MZXW6Y==',
      `${parse}|"MZXW6Y==" is not a valid base32 encoding -- 2 padding characters is not a legal count (RFC 4648 §6)|a base32 encoding`,
    ],
    [
      BASE32,
      '========',
      `${parse}|"========" is not a valid base32 encoding -- 8 padding characters is not a legal count (RFC 4648 §6)|a base32 encoding`,
    ],
    [
      BASE32,
      'my======',
      `${parse}|"my======" is not a valid base32 encoding -- "m" is not in the base32 alphabet (RFC 4648 §6)|a base32 encoding`,
    ],
    [
      BASE32,
      'MZ=W6YTB',
      `${parse}|"MZ=W6YTB" is not a valid base32 encoding -- "=" is not in the base32 alphabet (RFC 4648 §6)|a base32 encoding`,
    ],
    [
      HEX,
      'abc',
      `${parse}|"abc" is not valid hex (RFC 4648 §8, §5.3) -- an odd number of hex digits can't encode a whole number of bytes|a hex encoding`,
    ],
    [
      HEX,
      'zz',
      `${parse}|"zz" is not valid hex (RFC 4648 §8, §5.3) -- contains a character outside 0-9/a-f/A-F|a hex encoding`,
    ],
    [
      HEX,
      'ab==',
      `${parse}|"ab==" is not valid hex (RFC 4648 §8, §5.3) -- contains a character outside 0-9/a-f/A-F|a hex encoding`,
    ],
  ] as const)('%j refuses %j', (constraints, text, expected) => {
    expect(refusal(constraints, text)).toBe(expected);
  });

  it('a text of a count the facets refuse is refused for its count, before its alphabet', () => {
    const one: BytesType = { kind: 'bytes_type', encoding: 'BASE64', length: 1n };
    expect(refusal(one, 'TW$=')).toBe(
      'TsonAtomValidationError|"TW$=" decodes to 2 bytes, not the required 1|exactly 1 bytes',
    );
    const two: BytesType = { kind: 'bytes_type', encoding: 'BASE64', length: 2n };
    expect(refusal(two, 'TW$=')).toBe(
      `${parse}|"TW$=" is not a valid base64 encoding -- "$" is not in the base64 alphabet (RFC 4648)|a base64 encoding`,
    );
  });
});

describe('§5.3 bytes -- the length facets count octets', () => {
  const validation = 'TsonAtomValidationError';

  it('the minimum, the maximum and the exact length each say what they refuse', () => {
    const bounded: BytesType = {
      kind: 'bytes_type',
      encoding: 'HEX',
      minLength: 2n,
      maxLength: 4n,
    };
    expect(refusal(bounded, 'de')).toBe(
      `${validation}|"de" decodes to 1 bytes, less than the minimum 2|at least 2 bytes`,
    );
    expect(refusal(bounded, 'deadbeef00')).toBe(
      `${validation}|"deadbeef00" decodes to 5 bytes, more than the maximum 4|at most 4 bytes`,
    );
    const exact: BytesType = { kind: 'bytes_type', encoding: 'BASE64', length: 2n };
    expect(refusal(exact, 'TWFu')).toBe(
      `${validation}|"TWFu" decodes to 3 bytes, not the required 2|exactly 2 bytes`,
    );
    expect(createBinaryParser('t', exact).read(token('TWE='))).toEqual(
      new Uint8Array([0x4d, 0x61]),
    );
  });

  it('the bounds are judged before the exact length', () => {
    const all: BytesType = {
      kind: 'bytes_type',
      encoding: 'HEX',
      minLength: 2n,
      maxLength: 4n,
      length: 3n,
    };
    expect(refusal(all, 'aa')).toContain('less than the minimum 2');
    expect(refusal(all, 'aabbccddee')).toContain('more than the maximum 4');
    expect(refusal(all, 'aabb')).toContain('not the required 3');
    expect(refusal(all, 'aabbcc')).toBe('accepted');
  });

  it('a facet beyond any count of octets is judged as the number it is, and stated as written', () => {
    const huge = 2n ** 63n - 1n;
    const atMost: BytesType = { kind: 'bytes_type', encoding: 'BASE64', maxLength: huge };
    expect(refusal(atMost, 'TWFu')).toBe('accepted');
    const atLeast: BytesType = { kind: 'bytes_type', encoding: 'BASE64', minLength: huge };
    expect(refusal(atLeast, 'TWFu')).toBe(
      `${validation}|"TWFu" decodes to 3 bytes, less than the minimum 9223372036854775807|at least 9223372036854775807 bytes`,
    );
    const between: BytesType = {
      kind: 'bytes_type',
      encoding: 'BASE64',
      minLength: 2n ** 53n + 1n,
      length: 2n ** 53n + 2n,
      maxLength: 2n ** 53n + 3n,
    };
    expect(refusal(between, 'TWFu')).toContain('less than the minimum 9007199254740993');
  });

  it.each([
    [{ minLength: -1n }, 'minLength is -1'],
    [{ maxLength: -1n }, 'maxLength is -1'],
    [{ length: -1n }, 'length is -1'],
    [{ minLength: 3n, maxLength: 2n }, 'minLength 3 is above maxLength 2'],
    [{ minLength: 3n, length: 2n }, 'length 2 is below minLength 3'],
    [{ maxLength: 3n, length: 4n }, 'length 4 is above maxLength 3'],
  ])('facets %o that admit no octets make no reader', (facets, words) => {
    const incoherent: BytesType = { kind: 'bytes_type', encoding: 'BASE64', ...facets };
    let thrown: unknown;
    try {
      createBinaryParser('t', incoherent);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(TsonInternalError);
    expect((thrown as TsonInternalError).message).toContain(
      `'t': a length facet reached a reader without its coherence check -- ${words}`,
    );
  });
});

describe('§5.3 bytes -- the arrays of a read and of a write', () => {
  it.each([
    ['bytes (base64)', BASE64],
    ['base64url', BASE64URL],
    ['base32', BASE32],
    ['hex', HEX],
  ] as const)(
    '%s: a read returns a new array, and a write keeps nothing of the one given',
    (typeRef, constraints) => {
      const parser = createBinaryParser(typeRef, constraints);
      const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
      const text = parser.write(bytes);
      bytes.fill(0);
      const first = parser.read(token(text));
      expect(hex(first)).toBe('deadbeef');
      first.fill(1);
      expect(hex(parser.read(token(text)))).toBe('deadbeef');
    },
  );

  it('writes with padding, base32 in upper case and hex in lower case', () => {
    const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    expect(createBinaryParser('t', BASE64).write(bytes)).toBe('3q2+7w==');
    expect(createBinaryParser('t', BASE64URL).write(bytes)).toBe('3q2-7w==');
    expect(createBinaryParser('t', BASE32).write(bytes)).toBe('32W353Y=');
    expect(createBinaryParser('t', HEX).write(bytes)).toBe('deadbeef');
  });
});

describe('bytes_type.encoding -- write round-trips through read for every alphabet', () => {
  it.each([
    ['bytes (base64)', BASE64],
    ['base64url', BASE64URL],
    ['base32', BASE32],
    ['hex', HEX],
  ] as const)('%s', (typeRef, constraints) => {
    const parser = createBinaryParser(typeRef, constraints);
    const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x00, 0x01]);
    const text = parser.write(bytes);
    expect(parser.read(token(text))).toEqual(bytes);
  });
});
