import { describe, expect, it } from 'vitest';
import {
  ALL_IPV4_NETWORK,
  ALL_IPV6_NETWORK,
  CidrSyntaxError,
  InternetAddressSyntaxError,
  ipv4Network,
  ipv6Network,
  isValidIpv4Network,
  isValidIpv6Network,
  ipv4NetworkParser,
  networkContains,
  networkFamilyBits,
  networkHalves,
  networkHostBitsAreZero,
  networkOverlaps,
  networkPrefix,
  networkPrefixLength,
  parseIpv4Address,
  parseIpv4Network,
  parseIpv6Address,
  parseIpv6Network,
  tryParseIpv4Network,
  tryParseIpv6Network,
  type CidrSyntaxReason,
} from '../../src/internet/index.js';

function refusal(parse: () => unknown): CidrSyntaxError {
  try {
    parse();
  } catch (error) {
    if (error instanceof CidrSyntaxError) return error;
    throw error;
  }
  throw new Error('accepted');
}

describe('a CIDR network', () => {
  it('is a value with containment', () => {
    const ten = parseIpv4Network('10.0.0.0/8');
    expect(ten).toBe(parseIpv4Network('10.0.0.0/8'));
    expect(networkContains(ten, parseIpv4Network('10.1.0.0/16'))).toBe(true);
    expect(networkContains(parseIpv4Network('10.1.0.0/16'), ten)).toBe(false);
    expect(networkHostBitsAreZero(ten)).toBe(true);
    expect(networkHostBitsAreZero(parseIpv4Network('10.1.0.0/8'))).toBe(false);
    expect(parseIpv6Network('2001:0db8:0000::/32')).toBe(parseIpv6Network('2001:db8::/32'));
    expect(parseIpv6Network('2001:0db8:0000::/32')).toBe('2001:db8::/32');
  });

  it('contains an address of its family', () => {
    const ten = parseIpv4Network('10.0.0.0/8');
    expect(networkContains(ten, parseIpv4Address('10.255.0.1'))).toBe(true);
    expect(networkContains(ten, parseIpv4Address('11.0.0.1'))).toBe(false);
    const documentation = parseIpv6Network('2001:db8::/32');
    expect(networkContains(documentation, parseIpv6Address('2001:db8:ffff::1'))).toBe(true);
    expect(networkContains(documentation, parseIpv6Address('2001:db9::1'))).toBe(false);
    expect(
      networkContains(parseIpv6Network('::ffff:0:0/96'), parseIpv6Address('::ffff:192.0.2.1')),
    ).toBe(true);
    // An address of the other family is in no network.
    expect(networkContains(ten, parseIpv6Address('::ffff:10.0.0.1'))).toBe(false);
  });

  it('has a prefix, a prefix length and a width', () => {
    const network = parseIpv4Network('192.0.2.128/25');
    expect(networkPrefix(network)).toBe('192.0.2.128');
    expect(networkPrefixLength(network)).toBe(25);
    expect(networkFamilyBits(network)).toBe(32);
    const six = parseIpv6Network('2001:DB8::/32');
    expect(networkPrefix(six)).toBe('2001:db8::');
    expect(networkPrefixLength(six)).toBe(32);
    expect(networkFamilyBits(six)).toBe(128);
    expect(ipv4Network(parseIpv4Address('10.0.0.0'), 8)).toBe('10.0.0.0/8');
    expect(ipv6Network(parseIpv6Address('2001:db8::'), 32)).toBe('2001:db8::/32');
    expect(() => ipv4Network(parseIpv4Address('10.0.0.0'), 33)).toThrow(RangeError);
    expect(() => ipv6Network(parseIpv6Address('::'), -1)).toThrow(RangeError);
    expect(() => ipv6Network(parseIpv6Address('::'), 1.5)).toThrow(RangeError);
  });

  it('overlaps another exactly when one contains the other', () => {
    const ten = parseIpv4Network('10.0.0.0/8');
    expect(networkOverlaps(ten, parseIpv4Network('10.1.0.0/16'))).toBe(true);
    expect(networkOverlaps(parseIpv4Network('10.1.0.0/16'), ten)).toBe(true);
    expect(networkOverlaps(ten, parseIpv4Network('11.0.0.0/8'))).toBe(false);
    expect(networkOverlaps(ALL_IPV4_NETWORK, ten)).toBe(true);
    expect(networkOverlaps(ALL_IPV6_NETWORK, parseIpv6Network('fe80::/10'))).toBe(true);
  });

  it('splits into its two halves, and a single address into none', () => {
    expect(networkHalves(parseIpv4Network('10.0.0.0/8'))).toEqual(['10.0.0.0/9', '10.128.0.0/9']);
    expect(networkHalves(ALL_IPV6_NETWORK)).toEqual(['::/1', '8000::/1']);
    expect(Object.isFrozen(networkHalves(ALL_IPV4_NETWORK))).toBe(true);
    expect(() => networkHalves(parseIpv4Network('203.0.113.5/32'))).toThrow(RangeError);
  });

  it.each(['10.0.0.0/8', '0.0.0.0/0', '203.0.113.5/32', '192.0.2.128/25', '10.1.0.0/8'])(
    'reads the IPv4 network %s, host bits kept as written',
    (text) => {
      expect(parseIpv4Network(text)).toBe(text);
      expect(tryParseIpv4Network(text)).toBe(text);
      expect(isValidIpv4Network(text)).toBe(true);
    },
  );

  it.each([
    '2001:db8::/32',
    '::/0',
    'fe80::/10',
    '::ffff:192.0.2.0/120',
    '2001:db8:abcd:1234:5678:9abc:def0:1/128',
    '2001:db8::1/32',
  ])('reads the IPv6 network %s, host bits kept as written', (text) => {
    expect(parseIpv6Network(text)).toBe(text);
    expect(tryParseIpv6Network(text)).toBe(text);
    expect(isValidIpv6Network(text)).toBe(true);
  });

  const notIpv4: readonly (readonly [string, CidrSyntaxReason, number])[] = [
    ['10.0.0.0', 'SLASH', 8],
    ['', 'SLASH', 0],
    ['10.0.0.0/8/16', 'SLASH', 10],
    ['10.0.0.0/', 'PREFIX_LENGTH', 9],
    ['10.0.0.0/08', 'PREFIX_LENGTH', 10],
    ['10.0.0.0/+8', 'PREFIX_LENGTH', 9],
    ['10.0.0.0/ 8', 'PREFIX_LENGTH', 9],
    ['10.0.0.0/8a', 'PREFIX_LENGTH', 10],
    ['10.0.0.0/1000', 'PREFIX_LENGTH', 12],
    ['10.0.0.0/33', 'PREFIX_ABOVE_WIDTH', 9],
    ['10.0.0.0/999', 'PREFIX_ABOVE_WIDTH', 9],
    ['10.0.0/999', 'PREFIX_ABOVE_WIDTH', 7],
    ['10.0.0/1000', 'PREFIX_LENGTH', 10],
    ['10.0.0/8', 'ADDRESS', 6],
    ['/8', 'ADDRESS', 0],
    ['0177.0.0.0/8', 'ADDRESS', 1],
    ['2001:db8::/32', 'ADDRESS', 3],
  ];

  it.each(notIpv4)('%j is no IPv4 network: %s at %i', (text, reason, index) => {
    const thrown = refusal(() => parseIpv4Network(text));
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(tryParseIpv4Network(text)).toBeUndefined();
    expect(isValidIpv4Network(text)).toBe(false);
    expect(ipv4NetworkParser().tryParse(text)).toBeUndefined();
  });

  const notIpv6: readonly (readonly [string, CidrSyntaxReason, number])[] = [
    ['2001:db8::', 'SLASH', 10],
    ['2001:db8::/32/48', 'SLASH', 13],
    ['2001:db8::/032', 'PREFIX_LENGTH', 12],
    ['2001:db8::/1000', 'PREFIX_LENGTH', 14],
    ['2001:db8::/129', 'PREFIX_ABOVE_WIDTH', 11],
    ['2001:db8::/999', 'PREFIX_ABOVE_WIDTH', 11],
    ['2001:db8:::/32', 'ADDRESS', 10],
    ['fe80::1%eth0/64', 'ADDRESS', 7],
    ['10.0.0.0/8', 'ADDRESS', 2],
  ];

  it.each(notIpv6)('%j is no IPv6 network: %s at %i', (text, reason, index) => {
    const thrown = refusal(() => parseIpv6Network(text));
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(tryParseIpv6Network(text)).toBeUndefined();
    expect(isValidIpv6Network(text)).toBe(false);
  });

  it('an overlong prefix length is the text from the index', () => {
    const thrown = refusal(() => parseIpv4Network('10.0.0/999'));
    expect('10.0.0/999'.slice(thrown.index)).toBe('999');
  });

  it("an address refusal carries the address's reason as its cause", () => {
    const thrown = refusal(() => parseIpv4Network('0177.0.0.0/8'));
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(thrown.cause).toBeInstanceOf(InternetAddressSyntaxError);
    expect(thrown.cause?.reason).toBe('LEADING_ZERO');
    expect(thrown.cause?.index).toBe(1);
    expect(refusal(() => parseIpv4Network('10.0.0.0/33')).cause).toBeUndefined();
  });

  it('refuses what is not a string, and answers undefined and false for it', () => {
    expect(() => parseIpv4Network(null as unknown as string)).toThrow(TypeError);
    expect(tryParseIpv6Network(null as unknown as string)).toBeUndefined();
    expect(isValidIpv6Network(undefined as unknown as string)).toBe(false);
  });
});
