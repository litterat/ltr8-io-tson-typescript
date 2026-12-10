import { describe, expect, it } from 'vitest';
import {
  BYTES_ENCODINGS,
  bytesParser,
  bytesText,
  isValidBytes,
  parseBytes,
  tryParseBytes,
} from '../../src/bytes/index.js';
import { drawnOctets, hex, QUANTUM, referenceText, seeded } from './support.js';

/**
 * Octets written and read back to themselves, in the case and with the padding each encoding
 * writes, and the arrays each side keeps to itself.
 */
describe('octets written as text', () => {
  it.each(BYTES_ENCODINGS)('in %s, every length to 64 reads back to its octets', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding));
    for (let count = 0; count <= 64; count++) {
      for (let n = 0; n < 40; n++) {
        const octets = drawnOctets(random, count);
        const text = bytesText(octets, encoding);
        expect(text.length % QUANTUM[encoding]).toBe(0);
        expect(text).toBe(referenceText(octets, encoding));
        expect(hex(parseBytes(text, encoding))).toBe(hex(octets));
        expect(hex(bytesParser(encoding).parse(text))).toBe(hex(octets));
        expect(isValidBytes(text, encoding)).toBe(true);
      }
    }
  });

  it.each(BYTES_ENCODINGS)('in %s, each single octet is written as the RFC lays it', (encoding) => {
    for (let octet = 0; octet < 256; octet++) {
      const text = bytesText(Uint8Array.of(octet), encoding);
      expect(text).toBe(referenceText(Uint8Array.of(octet), encoding));
      expect(Array.from(parseBytes(text, encoding))).toEqual([octet]);
    }
  });

  /** A long text is written in pieces: the lengths either side of each place two pieces meet. */
  it.each(BYTES_ENCODINGS)('in %s, octets by the thousand read back to themselves', (encoding) => {
    const random = seeded(97);
    for (const count of [5_999, 6_000, 6_001, 6_002, 6_004, 11_999, 12_000, 12_003, 40_007]) {
      const octets = drawnOctets(random, count);
      const text = bytesText(octets, encoding);
      expect(text === referenceText(octets, encoding)).toBe(true);
      expect(hex(parseBytes(text, encoding)) === hex(octets)).toBe(true);
    }
  });

  it('base32 and base16 are written in their own case', () => {
    const octets = Uint8Array.of(0xde, 0xad, 0xbe, 0xef);
    expect(bytesText(octets, 'BASE16')).toBe('deadbeef');
    expect(bytesText(octets, 'BASE32')).toBe('32W353Y=');
    expect(bytesText(octets, 'BASE64')).toBe('3q2+7w==');
    expect(bytesText(octets, 'BASE64URL')).toBe('3q2-7w==');
  });

  it('base16 is read in either case, mixed included', () => {
    expect(hex(parseBytes('DEADBEEF', 'BASE16'))).toBe('deadbeef');
    expect(hex(parseBytes('DeAdBeEf', 'BASE16'))).toBe('deadbeef');
    expect(hex(parseBytes('0123456789abcdefABCDEF', 'BASE16'))).toBe('0123456789abcdefabcdef');
  });

  /** A reader may refuse bits beyond the last whole octet; this one reads and drops them. */
  it('trailing bits that are not zero are read and dropped, and written back as zero', () => {
    expect(Array.from(parseBytes('TR==', 'BASE64'))).toEqual([0x4d]);
    expect(bytesText(parseBytes('TR==', 'BASE64'), 'BASE64')).toBe('TQ==');
    expect(Array.from(parseBytes('TWF=', 'BASE64'))).toEqual([0x4d, 0x61]);
    expect(Array.from(parseBytes('TR==', 'BASE64URL'))).toEqual([0x4d]);
    expect(Array.from(parseBytes('MZ======', 'BASE32'))).toEqual([0x66]);
    expect(bytesText(parseBytes('MZ======', 'BASE32'), 'BASE32')).toBe('MY======');
  });

  it('the empty text is no octets, and no octets are the empty text', () => {
    for (const encoding of BYTES_ENCODINGS) {
      expect(parseBytes('', encoding)).toEqual(new Uint8Array(0));
      expect(bytesText(new Uint8Array(0), encoding)).toBe('');
      expect(isValidBytes('', encoding)).toBe(true);
    }
  });
});

describe('the arrays of a read and of a write', () => {
  it.each(BYTES_ENCODINGS)('in %s, each read returns a new array', (encoding) => {
    const text = bytesText(Uint8Array.of(1, 2, 3), encoding);
    const first = parseBytes(text, encoding);
    first[0] = 9;
    expect(Array.from(parseBytes(text, encoding))).toEqual([1, 2, 3]);
    expect(parseBytes('', encoding)).not.toBe(parseBytes('', encoding));
    expect(tryParseBytes(text, encoding)).not.toBe(tryParseBytes(text, encoding));
    const parser = bytesParser(encoding);
    expect(parser.parse(text)).not.toBe(parser.parse(text));
    expect(parser.tryParse(text)).not.toBe(parser.tryParse(text));
  });

  it.each(BYTES_ENCODINGS)(
    'in %s, the array returned is the whole of a buffer of its own',
    (encoding) => {
      const octets = parseBytes(bytesText(Uint8Array.of(1, 2, 3, 4, 5), encoding), encoding);
      expect(octets).toBeInstanceOf(Uint8Array);
      expect(octets.byteOffset).toBe(0);
      expect(octets.buffer.byteLength).toBe(5);
    },
  );

  it.each(BYTES_ENCODINGS)('in %s, a write keeps nothing of the array it is given', (encoding) => {
    const octets = Uint8Array.of(0xde, 0xad, 0xbe, 0xef);
    const text = bytesText(octets, encoding);
    octets.fill(0);
    expect(hex(parseBytes(text, encoding))).toBe('deadbeef');
    expect(Array.from(octets)).toEqual([0, 0, 0, 0]);
  });

  it.each(BYTES_ENCODINGS)(
    'in %s, a view of a larger buffer is written from where the view starts to where it ends',
    (encoding) => {
      const random = seeded(7);
      const buffer = drawnOctets(random, 40);
      for (let from = 0; from <= buffer.length; from += 3) {
        for (let to = from; to <= buffer.length; to += 5) {
          expect(bytesText(buffer.subarray(from, to), encoding)).toBe(
            bytesText(buffer.slice(from, to), encoding),
          );
        }
      }
    },
  );

  const notArrays: readonly unknown[] = [
    undefined,
    null,
    'deadbeef',
    [0xde, 0xad],
    new Uint16Array(4),
    new ArrayBuffer(4),
  ];

  it.each(notArrays)('octets that are %j are refused with a TypeError', (value) => {
    const refused = new TypeError('octets must be a Uint8Array');
    expect(() => bytesText(value as Uint8Array, 'BASE64')).toThrow(refused);
    expect(() => bytesParser('BASE64').violation(value as Uint8Array)).toThrow(refused);
  });
});
