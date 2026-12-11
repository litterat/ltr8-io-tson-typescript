import { describe, expect, it } from 'vitest';
import {
  eui48Text,
  eui64Text,
  isValidEui48,
  isValidEui64,
  MacAddressSyntaxError,
  parseEui48,
  parseEui64,
  tryParseEui48,
  tryParseEui64,
  type MacAddressSyntaxReason,
} from '../../src/internet/index.js';

type Refusal = readonly [string, MacAddressSyntaxReason, number];

function refusal(parse: () => unknown): MacAddressSyntaxError {
  try {
    parse();
  } catch (error) {
    if (error instanceof MacAddressSyntaxError) return error;
    throw error;
  }
  throw new Error('accepted');
}

/** Two fullwidth zeros, which are digits of no grammar here. */
const FULLWIDTH = '００';

describe('an EUI-48 address (RFC 9542)', () => {
  it('is six octets with one separator', () => {
    expect(Array.from(parseEui48('aa-bb-cc-dd-ee-ff'))).toEqual([
      0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ]);
    expect(isValidEui48('AA:BB:CC:DD:EE:FF')).toBe(true);
    expect(Array.from(parseEui48('ff-ff-ff-ff-ff-ff'))).toEqual([255, 255, 255, 255, 255, 255]);
  });

  it.each(['00-1B-63-84-45-E6', '00:1b:63:84:45:e6', '00:1B:63:84:45:e6'])(
    '%s reads the same octets by every form',
    (text) => {
      const expected = [0x00, 0x1b, 0x63, 0x84, 0x45, 0xe6];
      expect(Array.from(parseEui48(text))).toEqual(expected);
      expect(Array.from(tryParseEui48(text) ?? [])).toEqual(expected);
      expect(isValidEui48(text)).toBe(true);
    },
  );

  const refused: readonly Refusal[] = [
    ['nope', 'DIGIT', 0],
    ['AA:BB:CC:DD:EE:FG', 'DIGIT', 16],
    [`${FULLWIDTH}:00:00:00:00:00`, 'DIGIT', 0],
    ['AA:B:CC:DD:EE:FF', 'DIGIT', 4],
    ['AA-BB:CC-DD:EE-FF', 'SEPARATOR', 5],
    ['AABBCCDDEEFF', 'SEPARATOR', 2],
    ['AA.BB.CC.DD.EE.FF', 'SEPARATOR', 2],
    ['', 'LENGTH', 0],
    ['AA:BB:CC:DD:EE', 'LENGTH', 14],
    ['AA:BB:CC:DD:EE:F', 'LENGTH', 16],
    ['AA:BB:CC:DD:EE:FF:', 'LENGTH', 17],
    ['AA:BB:CC:DD:EE:FFé', 'LENGTH', 17],
    // A text of the other width.
    ['02-00-5E-10-00-00-00-01', 'LENGTH', 17],
    ['02:00:5e:10:00:00:00:01', 'LENGTH', 17],
  ];

  it.each(refused)('%j is refused as %s at %i', (text, reason, index) => {
    const thrown = refusal(() => parseEui48(text));
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(isValidEui48(text)).toBe(false);
    expect(tryParseEui48(text)).toBeUndefined();
  });
});

describe('an EUI-64 address (RFC 9542)', () => {
  it('is eight octets with one separator', () => {
    expect(Array.from(parseEui64('02-00-5E-FF-FE-00-53-01'))).toEqual([
      0x02, 0x00, 0x5e, 0xff, 0xfe, 0x00, 0x53, 0x01,
    ]);
    expect(isValidEui64('02:00:5e:ff:fe:00:53:01')).toBe(true);
    expect(Array.from(parseEui64('ff-ff-ff-ff-ff-ff-ff-ff'))).toEqual(new Array(8).fill(255));
  });

  it.each(['02-00-5E-10-00-00-00-AB', '02:00:5e:10:00:00:00:ab', '02:00:5E:10:00:00:00:aB'])(
    '%s reads the same octets by every form',
    (text) => {
      const expected = [0x02, 0x00, 0x5e, 0x10, 0x00, 0x00, 0x00, 0xab];
      expect(Array.from(parseEui64(text))).toEqual(expected);
      expect(Array.from(tryParseEui64(text) ?? [])).toEqual(expected);
      expect(isValidEui64(text)).toBe(true);
    },
  );

  const refused: readonly Refusal[] = [
    ['nope', 'DIGIT', 0],
    ['AA:BB:CC:DD:EE:FF:00:1G', 'DIGIT', 22],
    [`${FULLWIDTH}:00:00:00:00:00:00:00`, 'DIGIT', 0],
    ['AA:BB:CC:DD:EE:FF:0:11', 'DIGIT', 19],
    ['AA-BB-CC-DD-EE-FF-00:11', 'SEPARATOR', 20],
    ['AA:BB-CC:DD:EE:FF:00:11', 'SEPARATOR', 5],
    ['AABBCCDDEEFF0011', 'SEPARATOR', 2],
    ['AA.BB.CC.DD.EE.FF.00.11', 'SEPARATOR', 2],
    ['', 'LENGTH', 0],
    ['AA:BB:CC:DD:EE:FF:00', 'LENGTH', 20],
    ['AA:BB:CC:DD:EE:FF:00:1', 'LENGTH', 22],
    ['AA:BB:CC:DD:EE:FF:00:11:', 'LENGTH', 23],
    ['AA:BB:CC:DD:EE:FF:00:11é', 'LENGTH', 23],
    // A text of the other width.
    ['00-1B-63-84-45-E6', 'LENGTH', 17],
    ['00:1b:63:84:45:e6', 'LENGTH', 17],
  ];

  it.each(refused)('%j is refused as %s at %i', (text, reason, index) => {
    const thrown = refusal(() => parseEui64(text));
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(isValidEui64(text)).toBe(false);
    expect(tryParseEui64(text)).toBeUndefined();
  });

  it.each([
    '02-00-5E-FF:FE-00-53-01',
    '02-00-5E-FF-FE-00-53',
    '02005EFFFE005301',
    '0200.5EFF.FE00.5301',
    '02-00-5E-FF-FE-00-53-01-00',
    '02-00-5E-00-53-01',
  ])('%s is no EUI-64 address', (text) => {
    expect(isValidEui64(text)).toBe(false);
  });
});

describe('an EUI refusal', () => {
  it('names the width in its message', () => {
    expect(refusal(() => parseEui64('00-1B-63-84-45-E6')).message).toBe(
      'not an EUI-64 address: expected 23 characters at index 17 in "00-1B-63-84-45-E6"',
    );
    expect(refusal(() => parseEui48('02-00-5E-10-00-00-00-01')).message).toBe(
      'not an EUI-48 address: expected 17 characters at index 17 in "02-00-5E-10-00-00-00-01"',
    );
  });

  it('is a TypeError for what is not a string, where a form throws', () => {
    expect(() => parseEui48(null as unknown as string)).toThrow(TypeError);
    expect(() => parseEui64(undefined as unknown as string)).toThrow(TypeError);
    expect(isValidEui48(null as unknown as string)).toBe(false);
    expect(tryParseEui64(null as unknown as string)).toBeUndefined();
    expect(isValidEui64(7 as unknown as string)).toBe(false);
  });

  it('gives octets the caller may change', () => {
    const octets = parseEui48('00-1B-63-84-45-E6');
    octets.fill(0);
    expect(Array.from(parseEui48('00-1B-63-84-45-E6'))).toEqual([0, 0x1b, 0x63, 0x84, 0x45, 0xe6]);
  });
});

describe('an EUI written', () => {
  it("is RFC 9542's notation: upper case, a hyphen between octets", () => {
    expect(eui48Text(Uint8Array.of(0x00, 0x00, 0x5e, 0x00, 0x53, 0x01))).toBe('00-00-5E-00-53-01');
    expect(eui64Text(Uint8Array.of(0x02, 0x00, 0x5e, 0x10, 0, 0, 0, 0x01))).toBe(
      '02-00-5E-10-00-00-00-01',
    );
    expect(eui48Text(new Uint8Array(6).fill(0xff))).toBe('FF-FF-FF-FF-FF-FF');
  });

  it.each(['00:1b:63:84:45:e6', '00-1B-63-84-45-E6', 'aa-bb-cc-dd-ee-ff'])(
    'what is written of %s reads back to its octets',
    (text) => {
      const octets = parseEui48(text);
      expect(Array.from(parseEui48(eui48Text(octets)))).toEqual(Array.from(octets));
      expect(eui48Text(octets)).toBe(text.toUpperCase().replaceAll(':', '-'));
    },
  );

  it('refuses octets of another count, and what is no array of octets', () => {
    expect(() => eui48Text(new Uint8Array(8))).toThrow(RangeError);
    expect(() => eui64Text(new Uint8Array(6))).toThrow(RangeError);
    expect(() => eui48Text([0, 0, 0, 0, 0, 0] as unknown as Uint8Array)).toThrow(TypeError);
    expect(() => eui64Text('02-00-5E-10-00-00-00-01' as unknown as Uint8Array)).toThrow(TypeError);
  });
});
