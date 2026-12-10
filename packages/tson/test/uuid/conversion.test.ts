import { describe, expect, it } from 'vitest';
import { parseUuid, uuidFromBytes, uuidToBytes } from '../../src/uuid/index.js';

/**
 * A UUID goes to and from its text and its 16 octets without losing a bit, the octets in network
 * order, and no array passed in or handed out is shared.
 */
const SAMPLES = [
  '00000000-0000-0000-0000-000000000000',
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf6',
  '017f22e2-79b0-7cc3-98c4-dc0c0c07398f',
  '80000000-0000-0000-8000-000000000000',
  '7fffffff-ffff-ffff-7fff-ffffffffffff',
  '00000000-0000-0001-0000-000000000001',
  '01234567-89ab-cdef-fedc-ba9876543210',
] as const;

function hex(octets: Uint8Array): string {
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join('');
}

function octetsOf(digits: string): Uint8Array {
  return Uint8Array.from({ length: digits.length / 2 }, (_, i) =>
    Number.parseInt(digits.slice(2 * i, 2 * i + 2), 16),
  );
}

describe('the conversions of a UUID', () => {
  it.each(SAMPLES)('the text %s round trips', (text) => {
    expect(parseUuid(text)).toBe(text);
  });

  it.each(SAMPLES)('the octets of %s round trip', (text) => {
    expect(uuidFromBytes(uuidToBytes(parseUuid(text)))).toBe(text);
  });

  it.each(SAMPLES)('the octets of %s are the digits of the text in order', (text) => {
    expect(hex(uuidToBytes(parseUuid(text)))).toBe(text.replaceAll('-', ''));
  });

  it('the first octet is the first two digits of the text', () => {
    const octets = new Uint8Array(16);
    octets[0] = 0x80;
    octets[8] = 0x01;
    expect(uuidFromBytes(octets)).toBe('80000000-0000-0000-0100-000000000000');
  });

  it('the text made from octets is in lower case', () => {
    expect(uuidFromBytes(octetsOf('ABCDEFABCDEFABCDEFABCDEFABCDEFAB'))).toBe(
      'abcdefab-cdef-abcd-efab-cdefabcdefab',
    );
  });

  it('the UUID made from octets is the UUID parsed from their text', () => {
    expect(uuidFromBytes(octetsOf('f81d4fae7dec11d0a76500a0c91e6bf6'))).toBe(
      parseUuid('F81D4FAE-7DEC-11D0-A765-00A0C91E6BF6'),
    );
  });

  it('keeps nothing of the array it is given', () => {
    const octets = octetsOf('f81d4fae7dec11d0a76500a0c91e6bf6');
    const uuid = uuidFromBytes(octets);
    octets.fill(0);
    expect(uuid).toBe('f81d4fae-7dec-11d0-a765-00a0c91e6bf6');
  });

  it('hands out a new array each call', () => {
    const uuid = parseUuid('f81d4fae-7dec-11d0-a765-00a0c91e6bf6');
    expect(uuidToBytes(uuid)).not.toBe(uuidToBytes(uuid));
  });

  it('changing the array handed out changes nothing', () => {
    const uuid = parseUuid('f81d4fae-7dec-11d0-a765-00a0c91e6bf6');
    uuidToBytes(uuid).fill(0);
    expect(hex(uuidToBytes(uuid))).toBe('f81d4fae7dec11d0a76500a0c91e6bf6');
  });

  it('reads a view of a larger buffer from where the view starts', () => {
    const buffer = new Uint8Array(20).fill(0xee);
    buffer.set(octetsOf('f81d4fae7dec11d0a76500a0c91e6bf6'), 2);
    expect(uuidFromBytes(buffer.subarray(2, 18))).toBe('f81d4fae-7dec-11d0-a765-00a0c91e6bf6');
  });

  it.each([0, 1, 15, 17, 32])('refuses %i octets, which are not 16', (length) => {
    expect(() => uuidFromBytes(new Uint8Array(length))).toThrow(
      new RangeError(`expected 16 octets, found ${String(length)}`),
    );
  });

  it.each([
    undefined,
    null,
    'f81d4fae7dec11d0',
    new Array<number>(16).fill(0),
    new Uint16Array(16),
  ])('refuses %j, which is no Uint8Array, with a TypeError', (value) => {
    expect(() => uuidFromBytes(value as unknown as Uint8Array)).toThrow(
      new TypeError('octets must be a Uint8Array'),
    );
  });
});
