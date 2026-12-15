import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkUtf8,
  codePointLength,
  decodeUtf8,
  isLongerThanCodePoints,
  isShorterThanCodePoints,
  isValidUtf8,
  utf16Length,
  utf8Refusal,
  type Utf8Reason,
  Utf8SyntaxError,
} from '../../src/unicode-units/index.js';
import { encodeUtf8, tryDecodeUtf8, utf8SequenceLength } from '../../src/unicode-units/utf8.js';
import { random } from './helpers.js';

/** Bytes near UTF-8: whole sequences, and single bytes of any value, so that most are not. */
function octetRuns(count: number, seed: number): Uint8Array[] {
  const next = random(seed);
  const sequences = ['a', 'é', '€', '\u{1F600}', '\u{10FFFF}', '\uFEFF'].map((t) =>
    Array.from(new TextEncoder().encode(t)),
  );
  const out: Uint8Array[] = [];
  for (let n = 0; n < count; n++) {
    const octets: number[] = [];
    const parts = Math.floor(next() * 8);
    for (let k = 0; k < parts; k++) {
      if (next() < 0.6) {
        octets.push(...(sequences[Math.floor(next() * sequences.length)] ?? []));
      } else {
        octets.push(Math.floor(next() * 256));
      }
    }
    out.push(Uint8Array.from(octets));
  }
  return out;
}

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const replacing = new TextDecoder('utf-8', { ignoreBOM: true });

function hostDecode(octets: Uint8Array): string | undefined {
  try {
    return strict.decode(octets);
  } catch {
    return undefined;
  }
}

const bytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.split(' '), (h) => Number.parseInt(h, 16));

describe('decoding', () => {
  it('reads and refuses as the host decoder does, a byte order mark kept', () => {
    for (const octets of octetRuns(3000, 7)) {
      const host = hostDecode(octets);
      const what = Array.from(octets, (o) => o.toString(16)).join(' ');
      expect(tryDecodeUtf8(octets), what).toBe(host);
      expect(isValidUtf8(octets), what).toBe(host !== undefined);
      if (host === undefined) {
        expect(() => decodeUtf8(octets)).toThrow(Utf8SyntaxError);
        expect(() => {
          checkUtf8(octets);
        }).toThrow(Utf8SyntaxError);
      } else {
        expect(decodeUtf8(octets)).toBe(host);
        expect(() => {
          checkUtf8(octets);
        }).not.toThrow();
      }
    }
  });

  it('refuses the maximal subpart a replacing decoder writes one U+FFFD for', () => {
    for (const octets of octetRuns(3000, 8)) {
      const refusal = utf8Refusal(octets);
      if (refusal === undefined) continue;
      const { index, length } = refusal;
      const what = Array.from(octets, (o) => o.toString(16)).join(' ');
      expect(hostDecode(octets.subarray(0, index)), what).toBeDefined();
      expect(replacing.decode(octets.subarray(index)), what).toBe(
        '\uFFFD' + replacing.decode(octets.subarray(index + length)),
      );
    }
  });

  it('reads a range of the bytes as bytes of their own', () => {
    const octets = new TextEncoder().encode('a\u{1F600}b');
    expect(decodeUtf8(octets, 1, 5)).toBe('\u{1F600}');
    expect(utf8Refusal(octets, 1, 4)).toEqual({ reason: 'TRUNCATED', index: 1, length: 3 });
    expect(utf8Refusal(octets, 2, 6)).toEqual({ reason: 'INVALID_START', index: 2, length: 1 });
    expect(() => decodeUtf8(octets, 4, 3)).toThrow(RangeError);
  });

  /** The fixed cases of the Java library, each after `ab`, with Python's reasons and lengths. */
  const REFUSED: readonly (readonly [Utf8Reason, number, readonly string[]])[] = [
    [
      'INVALID_START',
      1,
      ['80', 'BF', 'C0 80', 'C1 BF', 'C0', 'F5 80 80 80', 'F7', 'F8 80 80 80', 'FF'],
    ],
    [
      'INVALID_CONTINUATION',
      1,
      ['C2 41', 'E2 C0 80', 'E0 80 80', 'E0 9F BF', 'E0 9F', 'F0 80 80 80'],
    ],
    [
      'INVALID_CONTINUATION',
      1,
      ['F0 8F BF BF', 'ED A0 80', 'ED BF BF', 'ED B0', 'F4 90 80 80', 'F4 BF BF BF'],
    ],
    ['INVALID_CONTINUATION', 2, ['E2 82 41', 'F0 9F 41']],
    ['INVALID_CONTINUATION', 3, ['F0 9F 98 41']],
    ['TRUNCATED', 1, ['C2', 'F4']],
    ['TRUNCATED', 2, ['E2 82']],
    ['TRUNCATED', 3, ['F0 9F 98']],
  ];

  const cases = REFUSED.flatMap(([reason, length, hexes]) =>
    hexes.map((hex) => [hex, reason, length] as const),
  );

  it.each(cases)('refuses ab %s for %s, of %d', (hex, reason, length) => {
    const octets = bytes(`61 62 ${hex}`);
    const index = 2;
    expect(utf8Refusal(octets)).toEqual({ reason, index, length });
    expect(Object.isFrozen(utf8Refusal(octets))).toBe(true);
    let error: unknown;
    try {
      decodeUtf8(octets);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Utf8SyntaxError);
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error).toMatchObject({ name: 'Utf8SyntaxError', reason, index, length });
    expect(tryDecodeUtf8(octets)).toBeUndefined();
  });

  it('says in its message what is wrong with the bytes', () => {
    const message = (hex: string): string => {
      try {
        decodeUtf8(bytes(hex));
      } catch (caught) {
        return (caught as Error).message;
      }
      return '';
    };
    expect(message('80')).toContain('continues a sequence, and none begins before it');
    expect(message('C0 80')).toContain('only an overlong form');
    expect(message('F5')).toContain('only a value past U+10FFFF');
    expect(message('FF')).toContain('never in UTF-8');
    expect(message('E0 80 80')).toContain('begins an overlong form');
    expect(message('ED A0 80')).toContain('begins a surrogate code point');
    expect(message('F4 90 80 80')).toContain('begins a value past U+10FFFF');
    expect(message('E2 82 41')).toContain('0x41 at index 2 does not continue');
    expect(message('F0 9F 98')).toContain('the bytes end inside');
  });

  it('reads the greatest of each length, and the first past each gap', () => {
    for (const hex of [
      '7F',
      'DF BF',
      'EF BF BF',
      'F4 8F BF BF',
      'ED 9F BF',
      'EE 80 80',
      'F0 90 80 80',
    ]) {
      expect(decodeUtf8(bytes(hex))).toBe(hostDecode(bytes(hex)));
    }
  });

  it('decodes a long text in one piece', () => {
    const text = 'aé€\u{1F600}'.repeat(20_000);
    expect(decodeUtf8(encodeUtf8(text))).toBe(text);
  });

  it('refuses what is not a Uint8Array', () => {
    const loose = decodeUtf8 as unknown as (octets: unknown) => string;
    expect(() => loose(new ArrayBuffer(2))).toThrow(TypeError);
    expect(() => loose('ab')).toThrow(TypeError);
  });

  it('makes an error a caller can build from a refusal', () => {
    const error = new Utf8SyntaxError({ reason: 'TRUNCATED', index: 4, length: 2 });
    expect(error).toMatchObject({ reason: 'TRUNCATED', index: 4, length: 2 });
    expect(error.message).toContain('index 4');
  });
});

describe('utf8Refusal', () => {
  /** The error a raising read throws, or `undefined` where it reads the bytes. */
  function thrown(read: () => unknown): Utf8SyntaxError | undefined {
    try {
      read();
      return undefined;
    } catch (error) {
      if (error instanceof Utf8SyntaxError) return error;
      throw error;
    }
  }

  it('answers what checkUtf8 and decodeUtf8 throw, as data, and throws nothing', () => {
    for (const octets of octetRuns(3000, 14)) {
      const from = Math.floor(octets.length / 3);
      const refusal = utf8Refusal(octets, from);
      for (const error of [
        thrown(() => {
          checkUtf8(octets, from);
        }),
        thrown(() => decodeUtf8(octets, from)),
      ]) {
        if (refusal === undefined) {
          expect(error).toBeUndefined();
          continue;
        }
        expect(Object.isFrozen(refusal)).toBe(true);
        expect(error).toMatchObject(refusal);
        expect(error?.message).toBe(new Utf8SyntaxError(refusal, octets).message);
      }
    }
  });
});

describe('lengths of the text that bytes encode', () => {
  it('count as a replacing decoder does, one U+FFFD to each maximal subpart', () => {
    for (const octets of octetRuns(3000, 9)) {
      const text = replacing.decode(octets);
      const what = Array.from(octets, (o) => o.toString(16)).join(' ');
      expect(utf16Length(octets), what).toBe(text.length);
      expect(codePointLength(octets), what).toBe(Array.from(text).length);
    }
  });

  it('count a range as bytes of their own', () => {
    for (const octets of octetRuns(200, 10)) {
      for (let from = 0; from <= octets.length; from++) {
        for (let to = from; to <= octets.length; to++) {
          const text = replacing.decode(octets.subarray(from, to));
          expect(utf16Length(octets, from, to)).toBe(text.length);
          expect(codePointLength(octets, from, to)).toBe(Array.from(text).length);
        }
      }
    }
  });

  it('count the cases where the JDK differs as section 3.9 does', () => {
    expect(codePointLength(bytes('ED A0 80'))).toBe(3);
    expect(utf16Length(bytes('F0 9F 98 80'))).toBe(2);
    expect(codePointLength(bytes('F0 9F 98'))).toBe(1);
    expect(() => utf16Length('ab' as unknown as Uint8Array)).toThrow(TypeError);
  });
});

describe('the code-point bounds of bytes', () => {
  it('answer as the count compared, at every limit around it', () => {
    for (const octets of octetRuns(3000, 11)) {
      const count = Array.from(replacing.decode(octets)).length;
      for (let limit = 0; limit <= octets.length + 2; limit++) {
        const what = `${String(limit)} of ${Array.from(octets, (o) => o.toString(16)).join(' ')}`;
        expect(isLongerThanCodePoints(octets, limit), what).toBe(count > limit);
        expect(isShorterThanCodePoints(octets, limit), what).toBe(count < limit);
      }
    }
  });

  it('answer of a range as of bytes of their own', () => {
    for (const octets of octetRuns(80, 12)) {
      for (let from = 0; from <= octets.length; from++) {
        for (let to = from; to <= octets.length; to++) {
          const count = Array.from(replacing.decode(octets.subarray(from, to))).length;
          for (let limit = 0; limit <= to - from + 1; limit++) {
            expect(isLongerThanCodePoints(octets, from, to, limit)).toBe(count > limit);
            expect(isShorterThanCodePoints(octets, from, to, limit)).toBe(count < limit);
          }
        }
      }
    }
  });

  it('answer runs of the widest sequences and of what is not UTF-8', () => {
    const wide = encodeUtf8('\u{1F600}'.repeat(64));
    expect(isLongerThanCodePoints(wide, 63)).toBe(true);
    expect(isLongerThanCodePoints(wide, 64)).toBe(false);
    expect(isShorterThanCodePoints(wide, 64)).toBe(false);
    expect(isShorterThanCodePoints(wide, 65)).toBe(true);
    const broken = bytes('ED A0 80 F0 9F 98 E2 82');
    expect(codePointLength(broken)).toBe(5);
    expect(isLongerThanCodePoints(broken, 4)).toBe(true);
    expect(isShorterThanCodePoints(broken, 6)).toBe(true);
  });
});

describe('utf8SequenceLength', () => {
  it('answers the bytes of a well-formed sequence, and 0 of any other', () => {
    const octets = new TextEncoder().encode('aé€\u{1F600}');
    expect([0, 1, 3, 6].map((i) => utf8SequenceLength(octets, i))).toEqual([1, 2, 3, 4]);
    expect(utf8SequenceLength(octets, 2)).toBe(0);
    expect(utf8SequenceLength(octets, 6, 9)).toBe(0);
    expect(() => utf8SequenceLength(octets, octets.length)).toThrow(RangeError);
  });
});

describe('encodeUtf8', () => {
  it('writes as the host encoder does, an unpaired surrogate as U+FFFD', () => {
    const encoder = new TextEncoder();
    for (const text of [
      '',
      'abc',
      'é€\u{1F600}',
      '\uD800',
      'a\uDC00b',
      '\u{10FFFF}',
      '\uD800\uD800',
    ]) {
      expect(Array.from(encodeUtf8(text))).toEqual(Array.from(encoder.encode(text)));
    }
  });

  it('writes a range as a text of its own', () => {
    expect(Array.from(encodeUtf8('a\u{1F600}', 0, 2))).toEqual([0x61, 0xef, 0xbf, 0xbd]);
    expect(Array.from(encodeUtf8('a\u{1F600}', 1))).toEqual([0xf0, 0x9f, 0x98, 0x80]);
  });

  it('round-trips every scalar value', () => {
    let text = '';
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint += codePoint < 0x3000 ? 1 : 97) {
      if (codePoint < 0xd800 || codePoint > 0xdfff) text += String.fromCodePoint(codePoint);
    }
    expect(decodeUtf8(encodeUtf8(text))).toBe(text);
  });
});

describe('decodeUtf8 with and without the host decoder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** What decodeUtf8 answers of the bytes from `from`: the text, or the refusal thrown. */
  function outcome(octets: Uint8Array, from: number): unknown {
    try {
      return { text: decodeUtf8(octets, from) };
    } catch (error) {
      if (!(error instanceof Utf8SyntaxError)) throw error;
      return { reason: error.reason, index: error.index, length: error.length };
    }
  }

  /** Every run of one or two bytes, and the random runs. */
  function runs(): Uint8Array[] {
    const out = octetRuns(4000, 21);
    for (let a = 0; a < 256; a++) {
      out.push(Uint8Array.of(a));
      for (let b = 0x70; b < 0xd0; b++) out.push(Uint8Array.of(a, b));
    }
    return out;
  }

  const hosts: Record<string, unknown> = {
    'no TextDecoder': undefined,
    'a TextDecoder that takes no options': function (): never {
      throw new RangeError('no such options');
    },
    'a TextDecoder that cannot read the bytes': class {
      decode(): string {
        throw new TypeError('shared memory');
      }
    },
  };

  for (const [name, host] of Object.entries(hosts)) {
    it(`answers alike on a host with ${name}`, () => {
      const all = runs();
      const expected = all.map((octets) => outcome(octets, Math.floor(octets.length / 3)));
      vi.stubGlobal('TextDecoder', host);
      const answered = all.map((octets) => outcome(octets, Math.floor(octets.length / 3)));
      expect(answered).toEqual(expected);
    });
  }

  it('keeps a byte order mark, and reads a range of a view', () => {
    const whole = Uint8Array.of(0x78, 0xef, 0xbb, 0xbf, 0x61, 0x79);
    expect(decodeUtf8(whole.subarray(1, 5))).toBe('\uFEFFa');
    expect(decodeUtf8(whole, 1, 5)).toBe('\uFEFFa');
    vi.stubGlobal('TextDecoder', undefined);
    expect(decodeUtf8(whole.subarray(1, 5))).toBe('\uFEFFa');
    expect(decodeUtf8(whole, 1, 5)).toBe('\uFEFFa');
  });
});
