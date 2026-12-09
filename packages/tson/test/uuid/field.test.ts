import { describe, expect, it } from 'vitest';
import {
  MAX_UUID,
  NIL_UUID,
  parseUuid,
  uuidVariant,
  uuidVersion,
  type UuidVariant,
} from '../../src/uuid/index.js';

/**
 * `uuidVersion` is the version field as it is, every one of its 16 values, in the variant RFC 9562
 * defines and `undefined` in every other, and `uuidVariant` is read from the top bits of the ninth
 * octet, every one of the 16 values of its first hexadecimal digit; neither is read from any bit
 * around its own. `NIL_UUID` and `MAX_UUID` are the RFC's.
 */
const NIBBLES = Array.from({ length: 16 }, (_, nibble) => nibble);

const VARIANTS: readonly (readonly [string, UuidVariant])[] = [
  ['0', 'NCS_COMPATIBLE'],
  ['1', 'NCS_COMPATIBLE'],
  ['2', 'NCS_COMPATIBLE'],
  ['3', 'NCS_COMPATIBLE'],
  ['4', 'NCS_COMPATIBLE'],
  ['5', 'NCS_COMPATIBLE'],
  ['6', 'NCS_COMPATIBLE'],
  ['7', 'NCS_COMPATIBLE'],
  ['8', 'RFC_9562'],
  ['9', 'RFC_9562'],
  ['a', 'RFC_9562'],
  ['b', 'RFC_9562'],
  ['c', 'MICROSOFT_COMPATIBLE'],
  ['d', 'MICROSOFT_COMPATIBLE'],
  ['e', 'RESERVED_FUTURE'],
  ['f', 'RESERVED_FUTURE'],
];

describe('the fields of a UUID', () => {
  it.each(NIBBLES)('the version %i is the first digit of the third group', (version) => {
    expect(
      uuidVersion(parseUuid(`00000000-0000-${version.toString(16)}000-8000-000000000000`)),
    ).toBe(version);
  });

  it.each(NIBBLES)('the version %i is read whatever every other bit of the variant', (version) => {
    expect(
      uuidVersion(parseUuid(`ffffffff-ffff-${version.toString(16)}fff-bfff-ffffffffffff`)),
    ).toBe(version);
  });

  it.each(NIBBLES)('the version is read from upper-case text, %i among them', (version) => {
    const text = `00000000-0000-${version.toString(16).toUpperCase()}000-B000-000000000000`;
    expect(uuidVersion(parseUuid(text))).toBe(version);
  });

  it.each(VARIANTS)(
    'a fourth group starting %s, of the variant %s, has a version only in the variant of the RFC',
    (digit, variant) => {
      expect(uuidVersion(parseUuid(`00000000-0000-7000-${digit}000-000000000000`))).toBe(
        variant === 'RFC_9562' ? 7 : undefined,
      );
    },
  );

  it.each(NIBBLES)('no value %i of the version field is a version in another variant', (field) => {
    expect(
      ['0', '7', 'c', 'd', 'e', 'f'].map((digit) =>
        uuidVersion(parseUuid(`01234567-89ab-${field.toString(16)}def-${digit}123-456789abcdef`)),
      ),
    ).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });

  it('nil and max have no version', () => {
    expect([uuidVersion(NIL_UUID), uuidVersion(MAX_UUID)]).toEqual([undefined, undefined]);
  });

  it.each(VARIANTS)('the variant of a fourth group starting %s is %s', (digit, variant) => {
    expect(uuidVariant(parseUuid(`00000000-0000-0000-${digit}000-000000000000`))).toBe(variant);
  });

  it.each(VARIANTS)(
    'the variant digit %s is read as %s whatever every other bit',
    (digit, variant) => {
      expect(uuidVariant(parseUuid(`ffffffff-ffff-ffff-${digit}fff-ffffffffffff`))).toBe(variant);
    },
  );

  it.each(VARIANTS)('the variant digit %s is read as %s from upper-case text', (digit, variant) => {
    expect(
      uuidVariant(parseUuid(`00000000-0000-0000-${digit.toUpperCase()}000-000000000000`)),
    ).toBe(variant);
  });

  it('nil is every bit zero', () => {
    expect(NIL_UUID).toBe('00000000-0000-0000-0000-000000000000');
  });

  it('max is every bit one', () => {
    expect(MAX_UUID).toBe('ffffffff-ffff-ffff-ffff-ffffffffffff');
  });

  it('nil is of the NCS-compatible variant', () => {
    expect(uuidVariant(NIL_UUID)).toBe('NCS_COMPATIBLE');
  });

  it('max is of the variant reserved for the future', () => {
    expect(uuidVariant(MAX_UUID)).toBe('RESERVED_FUTURE');
  });

  it('the text of nil parses to nil', () => {
    expect(parseUuid('00000000-0000-0000-0000-000000000000')).toBe(NIL_UUID);
  });

  it('the text of max parses to max', () => {
    expect(parseUuid('FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF')).toBe(MAX_UUID);
  });
});
