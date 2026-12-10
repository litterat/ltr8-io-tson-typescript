import { describe, expect, it } from 'vitest';
import {
  parseUuid,
  uuidEpochMilliseconds,
  uuidTimestamp,
  uuidTimestampField,
  uuidToBytes,
  uuidVariant,
  uuidVersion,
} from '../../src/uuid/index.js';

/**
 * The examples and test vectors of RFC 9562, each read by `parseUuid` and answered as the RFC
 * states: the example of its section 4, the version 4 examples of section 4.2, the test vectors
 * of Appendix A and the version 8 examples of Appendix B.
 */

/** Tuesday, February 22, 2022 2:22:22 PM GMT-05:00, which every time-based vector of Appendix A carries. */
const VECTOR_MILLISECONDS = Date.parse('2022-02-22T19:22:22Z');

const VECTORS: readonly (readonly [string, number])[] = [
  // Section 4, Figure 1.
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf6', 1],
  // Section 6.6, the namespace ID for DNS that Appendix A's name-based vectors use.
  ['6ba7b810-9dad-11d1-80b4-00c04fd430c8', 1],
  // Appendix A.1 to A.6.
  ['C232AB00-9414-11EC-B3C8-9F6BDECED846', 1],
  ['5df41881-3aed-3515-88a7-2f4a814cf09e', 3],
  ['919108f7-52d1-4320-9bac-f847db4148a8', 4],
  ['2ed6657d-e927-568b-95e1-2665a8aea6a2', 5],
  ['1EC9414C-232A-6B00-B3C8-9F6BDECED846', 6],
  ['017F22E2-79B0-7CC3-98C4-DC0C0C07398F', 7],
  // Appendix B.1 and B.2.
  ['2489E9AD-2EE2-8E00-8EC9-32D5F69181C0', 8],
  ['5c146b14-3c52-8afd-938a-375d0df1fbf6', 8],
];

describe('the examples and test vectors of RFC 9562', () => {
  it.each(VECTORS)('%s has version %i', (text, version) => {
    expect(uuidVersion(parseUuid(text))).toBe(version);
  });

  it.each(VECTORS)("%s is of the RFC's own variant", (text) => {
    expect(uuidVariant(parseUuid(text))).toBe('RFC_9562');
  });

  it.each(VECTORS)('%s is answered in lower case', (text) => {
    expect(parseUuid(text)).toBe(text.toLowerCase());
  });

  it.each([
    'C232AB00-9414-11EC-B3C8-9F6BDECED846',
    '1EC9414C-232A-6B00-B3C8-9F6BDECED846',
    '017F22E2-79B0-7CC3-98C4-DC0C0C07398F',
  ])('the time-based vector %s of Appendix A carries the time the RFC states', (text) => {
    const uuid = parseUuid(text);
    expect([uuidTimestamp(uuid), uuidEpochMilliseconds(uuid)]).toEqual([
      {
        epochMilliseconds: VECTOR_MILLISECONDS,
        epochNanoseconds: BigInt(VECTOR_MILLISECONDS) * 1_000_000n,
      },
      VECTOR_MILLISECONDS,
    ]);
  });

  it('the vector time is the seconds counted from its date', () => {
    // 52 years to 2022, 13 of them leap, and 52 days to February 22, then 19:22:22.
    expect((52 * 365 + 13 + 31 + 21) * 86_400 + 19 * 3_600 + 22 * 60 + 22).toBe(
      VECTOR_MILLISECONDS / 1_000,
    );
  });

  it.each([
    '5df41881-3aed-3515-88a7-2f4a814cf09e',
    '919108f7-52d1-4320-9bac-f847db4148a8',
    '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    '2489E9AD-2EE2-8E00-8EC9-32D5F69181C0',
    '5c146b14-3c52-8afd-938a-375d0df1fbf6',
  ])('the vector %s, of another version, carries no time', (text) => {
    const uuid = parseUuid(text);
    expect([uuidTimestampField(uuid), uuidEpochMilliseconds(uuid), uuidTimestamp(uuid)]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it.each(['C232AB00-9414-11EC-B3C8-9F6BDECED846', '1EC9414C-232A-6B00-B3C8-9F6BDECED846'])(
    "the Gregorian vector %s's field is the sixty-bit count the RFC gives",
    (text) => {
      // Appendix A.1 and A.5 give 0x1EC9414C232AB00: the vector time's seconds and the 141,427
      // days from 1582-10-15 to 1970-01-01, in intervals of 100 nanoseconds.
      const field = (BigInt(VECTOR_MILLISECONDS / 1_000) + 141_427n * 86_400n) * 10_000_000n;
      expect([field, uuidTimestampField(parseUuid(text))]).toEqual([
        138_648_505_420_000_000n,
        0x1ec9414c232ab00n,
      ]);
    },
  );

  it("the version 1 vector's time is the sixty-bit count the RFC gives", () => {
    // 0x1EC9414C232AB00 intervals of 100 nanoseconds from 1582-10-15T00:00:00Z.
    const nanoseconds = 138_648_505_420_000_000n * 100n - 12_219_292_800n * 1_000_000_000n;
    expect(uuidTimestamp(parseUuid('C232AB00-9414-11EC-B3C8-9F6BDECED846'))?.epochNanoseconds).toBe(
      nanoseconds,
    );
  });

  it("the version 7 vector's field is the millisecond count the RFC gives", () => {
    // Appendix A.6 gives 0x017F22E279B0, 1645557742000.
    const uuid = parseUuid('017F22E2-79B0-7CC3-98C4-DC0C0C07398F');
    expect([
      uuidTimestampField(uuid),
      uuidEpochMilliseconds(uuid),
      uuidTimestamp(uuid)?.epochMilliseconds,
    ]).toEqual([0x017f22e279b0n, 1_645_557_742_000, 1_645_557_742_000]);
  });

  it.each([
    '00000000-0000-4000-8000-000000000000',
    '00000000-0000-4000-9000-000000000000',
    '00000000-0000-4000-A000-000000000000',
    '00000000-0000-4000-B000-000000000000',
  ])("the example %s of section 4.2 is version 4 of the RFC's variant", (text) => {
    const uuid = parseUuid(text);
    expect(`${String(uuidVersion(uuid))} ${uuidVariant(uuid)}`).toBe('4 RFC_9562');
  });

  it('the octets of the section 4 example are the unsigned integer the RFC gives', () => {
    const octets = uuidToBytes(parseUuid('f81d4fae-7dec-11d0-a765-00a0c91e6bf6'));
    expect(octets.reduce((sum, octet) => sum * 256n + BigInt(octet), 0n)).toBe(
      329_800_735_698_586_629_295_641_978_511_506_172_918n,
    );
  });
});
