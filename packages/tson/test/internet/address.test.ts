import { describe, expect, it } from 'vitest';
import {
  InternetAddressSyntaxError,
  ipv4AddressFromBytes,
  ipv4AddressToBytes,
  ipv6AddressFromBytes,
  ipv6AddressToBytes,
  isValidIpv4Address,
  isValidIpv6Address,
  parseIpv4Address,
  parseIpv6Address,
  tryParseIpv4Address,
  tryParseIpv6Address,
  type InternetAddressSyntaxReason,
} from '../../src/internet/index.js';

function hex(octets: Uint8Array): string {
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join('');
}

function unhex(text: string): Uint8Array {
  const octets = new Uint8Array(text.length / 2);
  for (let i = 0; i < octets.length; i++) {
    octets[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  }
  return octets;
}

function refusal(parse: () => unknown): readonly [InternetAddressSyntaxReason, number] {
  try {
    parse();
  } catch (error) {
    if (error instanceof InternetAddressSyntaxError) return [error.reason, error.index];
    throw error;
  }
  throw new Error('accepted');
}

describe('an IPv4 address (RFC 3986 IPv4address)', () => {
  const read: readonly (readonly [string, string])[] = [
    ['192.0.2.1', 'c0000201'],
    ['0.0.0.0', '00000000'],
    ['255.255.255.255', 'ffffffff'],
    ['10.0.0.1', '0a000001'],
    ['1.20.199.250', '0114c7fa'],
  ];

  it.each(read)('%s reads to its octets and is its own text', (text, octets) => {
    const address = parseIpv4Address(text);
    expect(address).toBe(text);
    expect(hex(ipv4AddressToBytes(address))).toBe(octets);
    expect(ipv4AddressFromBytes(unhex(octets))).toBe(address);
    expect(tryParseIpv4Address(text)).toBe(address);
    expect(isValidIpv4Address(text)).toBe(true);
  });

  const refused: readonly (readonly [string, InternetAddressSyntaxReason, number])[] = [
    ['0177.0.0.1', 'LEADING_ZERO', 1],
    ['1.2.3', 'UNEXPECTED_END', 5],
    ['3232235521', 'OCTET_ABOVE_255', 2],
    ['256.0.0.1', 'OCTET_ABOVE_255', 2],
    ['1.2.3.4.5', 'OCTET_COUNT', 7],
    ['', 'UNEXPECTED_END', 0],
    ['00.0.0.0', 'LEADING_ZERO', 1],
    ['1.2.3.1000', 'OCTET_ABOVE_255', 9],
    ['1.2.3.4x', 'UNEXPECTED_CHARACTER', 7],
    ['1..2.3', 'UNEXPECTED_CHARACTER', 2],
    ['1.2.3.', 'UNEXPECTED_END', 6],
    [' 1.2.3.4', 'UNEXPECTED_CHARACTER', 0],
    ['::1', 'UNEXPECTED_CHARACTER', 0],
    ['1.2.3.4/8', 'UNEXPECTED_CHARACTER', 7],
    // An Arabic-Indic digit is no digit of the grammar.
    ['1.2.3.٤', 'UNEXPECTED_CHARACTER', 6],
  ];

  it.each(refused)('%j is refused as %s at %i', (text, reason, index) => {
    expect(refusal(() => parseIpv4Address(text))).toEqual([reason, index]);
    expect(tryParseIpv4Address(text)).toBeUndefined();
    expect(isValidIpv4Address(text)).toBe(false);
  });

  it('takes four octets and no other count', () => {
    expect(ipv4AddressFromBytes(Uint8Array.of(192, 0, 2, 1))).toBe('192.0.2.1');
    expect(() => ipv4AddressFromBytes(new Uint8Array(16))).toThrow(RangeError);
    expect(() => ipv4AddressFromBytes(new Uint8Array(3))).toThrow(RangeError);
    expect(() => ipv4AddressFromBytes([192, 0, 2, 1] as unknown as Uint8Array)).toThrow(TypeError);
  });

  it('gives octets the caller may change', () => {
    const address = parseIpv4Address('192.0.2.1');
    ipv4AddressToBytes(address).fill(0);
    expect(hex(ipv4AddressToBytes(address))).toBe('c0000201');
  });
});

describe('an IPv6 address (RFC 4291 section 2.2)', () => {
  const read: readonly (readonly [string, string])[] = [
    ['1:2:3:4:5:6:7:8', '00010002000300040005000600070008'],
    ['::', '00000000000000000000000000000000'],
    ['::1', '00000000000000000000000000000001'],
    ['1::', '00010000000000000000000000000000'],
    ['2001:db8::1', '20010db8000000000000000000000001'],
    ['2001:DB8:0:0:0:0:0:1', '20010db8000000000000000000000001'],
    ['1:2::4:5:6:7:8', '00010002000000040005000600070008'],
    ['1:2:3:4:5:6:7::', '00010002000300040005000600070000'],
    ['::2:3:4:5:6:7:8', '00000002000300040005000600070008'],
    ['0000:0000:0000:0000:0000:0000:0000:0001', '00000000000000000000000000000001'],
    ['::ffff:192.0.2.1', '00000000000000000000ffffc0000201'],
    ['1:2:3:4:5:6:1.2.3.4', '00010002000300040005000601020304'],
    ['::1.2.3.4', '00000000000000000000000001020304'],
    ['1:2:3:4:5::1.2.3.4', '00010002000300040005000001020304'],
    ['fE80::aBcD', 'fe80000000000000000000000000abcd'],
  ];

  it.each(read)('%s reads to its octets', (text, octets) => {
    const address = parseIpv6Address(text);
    expect(hex(ipv6AddressToBytes(address))).toBe(octets);
    expect(ipv6AddressFromBytes(unhex(octets))).toBe(address);
    expect(tryParseIpv6Address(text)).toBe(address);
    expect(isValidIpv6Address(text)).toBe(true);
    // The value is canonical text, so reading it again is the same value.
    expect(parseIpv6Address(address)).toBe(address);
  });

  const refused: readonly (readonly [string, InternetAddressSyntaxReason, number])[] = [
    ['1::2::3', 'SECOND_COMPRESSION', 5],
    ['1:2:3:4:5:6:7:8:9', 'GROUP_COUNT', 15],
    ['12345::', 'GROUP_TOO_LONG', 4],
    ['1:2:3:4:5:6:7:8::', 'GROUP_COUNT', 15],
    ['[::1]', 'UNEXPECTED_CHARACTER', 0],
    ['::1%eth0', 'UNEXPECTED_CHARACTER', 3],
    ['fe80::1%eth0', 'UNEXPECTED_CHARACTER', 7],
    ['1:::2', 'UNEXPECTED_CHARACTER', 3],
    ['1:2:3:4:5:6:7', 'UNEXPECTED_END', 13],
    ['1:2:3:4:5:6:7::8', 'GROUP_COUNT', 15],
    ['1::2:3:4:5:6:7:8', 'GROUP_COUNT', 14],
    ['1.2.3.4::5', 'GROUP_COUNT', 1],
    ['192.168.0.1', 'GROUP_COUNT', 3],
    ['1:2:3:4:5:6:7:1.2.3.4', 'GROUP_COUNT', 15],
    ['1:2:3:4:5:6::1.2.3.4', 'GROUP_COUNT', 14],
    ['::ffff:192.0.02.1', 'LEADING_ZERO', 14],
    ['::ffff:01.2.3.4', 'LEADING_ZERO', 9],
    ['::ffff:1a.2.3.4', 'UNEXPECTED_CHARACTER', 9],
    ['::ffff:256.2.3.4', 'OCTET_ABOVE_255', 10],
    ['::ffff:1.2.3.256', 'OCTET_ABOVE_255', 15],
    ['::1.2.3', 'UNEXPECTED_END', 7],
    ['::1.2.3.4:5', 'UNEXPECTED_CHARACTER', 9],
    ['::1.2.3.4.5', 'OCTET_COUNT', 9],
    ['1:2:3:4:5:6:7:8x', 'UNEXPECTED_CHARACTER', 15],
    ['', 'UNEXPECTED_END', 0],
    [':', 'UNEXPECTED_END', 1],
    [':1', 'UNEXPECTED_CHARACTER', 1],
    ['1:', 'UNEXPECTED_END', 2],
    ['g::', 'UNEXPECTED_CHARACTER', 0],
  ];

  it.each(refused)('%j is refused as %s at %i', (text, reason, index) => {
    expect(refusal(() => parseIpv6Address(text))).toEqual([reason, index]);
    expect(tryParseIpv6Address(text)).toBeUndefined();
    expect(isValidIpv6Address(text)).toBe(false);
  });

  const written: readonly (readonly [string, string])[] = [
    ['2001:DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['::ffff:192.0.2.1', '::ffff:192.0.2.1'],
    ['1:0:0:2:0:0:0:3', '1:0:0:2::3'],
    ['1:0:0:2:0:0:3:4', '1::2:0:0:3:4'],
    ['1:2:3:4:5:6:0:8', '1:2:3:4:5:6:0:8'],
    ['0:0:0:0:0:0:0:0', '::'],
    ['2001:db8:0:0:0:0:0:0', '2001:db8::'],
    ['0:0:0:0:0:0:0:1', '::1'],
    ['fe80:0000:0000:0000:0204:61ff:fe9d:f156', 'fe80::204:61ff:fe9d:f156'],
  ];

  it.each(written)("%s is written as RFC 5952's %s", (text, canonical) => {
    expect(parseIpv6Address(text)).toBe(canonical);
  });

  it('takes sixteen octets and no other count', () => {
    expect(ipv6AddressFromBytes(new Uint8Array(16))).toBe('::');
    expect(() => ipv6AddressFromBytes(new Uint8Array(4))).toThrow(RangeError);
    expect(() => ipv6AddressFromBytes('::' as unknown as Uint8Array)).toThrow(TypeError);
  });
});

describe('the two families', () => {
  const texts = [
    '192.0.2.1',
    '0.0.0.0',
    '::',
    '::ffff:192.0.2.1',
    '2001:db8::1',
    '1:2:3:4:5:6:1.2.3.4',
  ];

  it.each(texts)('%s is an address of exactly one', (text) => {
    expect(isValidIpv4Address(text)).toBe(tryParseIpv4Address(text) !== undefined);
    expect(isValidIpv6Address(text)).toBe(tryParseIpv6Address(text) !== undefined);
    expect(isValidIpv4Address(text)).not.toBe(isValidIpv6Address(text));
  });

  it('an IPv4-mapped address stays an IPv6 address', () => {
    const mapped = parseIpv6Address('::ffff:192.0.2.1');
    expect(ipv6AddressToBytes(mapped)).toHaveLength(16);
    expect(mapped).not.toBe(parseIpv4Address('192.0.2.1'));
  });

  it('refuses what is not a string, and answers undefined and false for it', () => {
    expect(() => parseIpv4Address(null as unknown as string)).toThrow(TypeError);
    expect(() => parseIpv6Address(undefined as unknown as string)).toThrow(TypeError);
    expect(tryParseIpv6Address(null as unknown as string)).toBeUndefined();
    expect(isValidIpv4Address(7 as unknown as string)).toBe(false);
  });

  it('the message names the family and quotes the text escaped', () => {
    try {
      parseIpv4Address('1.2.3.\n');
      throw new Error('accepted');
    } catch (error) {
      expect(error).toBeInstanceOf(InternetAddressSyntaxError);
      expect(error).toBeInstanceOf(SyntaxError);
      const message = (error as Error).message;
      expect(message).toContain('"1.2.3.\\u000A"');
      expect(message).toContain('IPv4');
    }
  });
});
