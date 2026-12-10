import { describe, expect, it } from 'vitest';
import {
  compareUuids,
  MAX_UUID,
  NIL_UUID,
  parseUuid,
  uuidFromBytes,
  uuidToBytes,
} from '../../src/uuid/index.js';

/**
 * `compareUuids` orders by the 16 octets, unsigned, the first most significant, which is the
 * order of the text, and two UUIDs are `===` exactly where it answers 0.
 */

/** Each differs from its neighbours at a bit where a signed comparison of halves goes wrong. */
const ASCENDING = [
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-7fff-ffffffffffff',
  '00000000-0000-0000-8000-000000000000',
  '00000000-0000-0000-ffff-ffffffffffff',
  '00000000-0000-0001-0000-000000000000',
  '00000000-0000-7fff-ffff-ffffffffffff',
  '00000000-0000-8000-0000-000000000000',
  '017f22e2-79b0-7cc3-98c4-dc0c0c07398f',
  '1ec9414c-232a-6b00-b3c8-9f6bdeced846',
  '7fffffff-ffff-ffff-ffff-ffffffffffff',
  '80000000-0000-0000-0000-000000000000',
  '9aaaaaaa-0000-0000-0000-000000000000',
  'a0000000-0000-0000-0000-000000000000',
  'c232ab00-9414-11ec-b3c8-9f6bdeced846',
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf6',
  'ffffffff-ffff-ffff-0000-000000000000',
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
].map(parseUuid);

/** The octets of `a` against those of `b`, each an unsigned number, the first most significant. */
function byOctets(a: Uint8Array, b: Uint8Array): number {
  for (let i = 0; i < 16; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) {
      return Math.sign(difference);
    }
  }
  return 0;
}

describe('the order of UUIDs', () => {
  it('every pair compares as its octets do', () => {
    for (const a of ASCENDING) {
      for (const b of ASCENDING) {
        expect(`${a} to ${b}: ${String(compareUuids(a, b))}`).toBe(
          `${a} to ${b}: ${String(byOctets(uuidToBytes(a), uuidToBytes(b)))}`,
        );
      }
    }
  });

  it('every pair compares as its place in the table says', () => {
    ASCENDING.forEach((a, i) => {
      ASCENDING.forEach((b, j) => {
        expect(compareUuids(a, b)).toBe(Math.sign(i - j));
      });
    });
  });

  it('sorting by compareUuids gives the order of the octets', () => {
    expect([...ASCENDING].reverse().sort(compareUuids)).toEqual(ASCENDING);
  });

  it('sorting with no comparator gives it too', () => {
    expect([...ASCENDING].reverse().sort()).toEqual(ASCENDING);
  });

  it('a UUID read from upper-case text takes the place of its octets', () => {
    // As text, "A" sorts before "a" and before "9"'s successors only by accident of ASCII: the
    // value is the lower-case text, so the case read has no part in the order.
    const upper = parseUuid('A0000000-0000-0000-0000-000000000000');
    const nine = parseUuid('9aaaaaaa-0000-0000-0000-000000000000');
    expect(compareUuids(upper, nine)).toBe(1);
  });

  it('a top bit set in the first half orders after one clear', () => {
    const high = parseUuid('80000000-0000-0000-0000-000000000000');
    const low = parseUuid('7fffffff-ffff-ffff-ffff-ffffffffffff');
    expect(compareUuids(high, low)).toBe(1);
  });

  it('a top bit set in the second half orders after one clear', () => {
    const high = parseUuid('00000000-0000-0000-8000-000000000000');
    const low = parseUuid('00000000-0000-0000-7fff-ffffffffffff');
    expect(compareUuids(high, low)).toBe(1);
  });

  it('nil is the least and max the greatest', () => {
    const sorted = [...ASCENDING].sort(compareUuids);
    expect([sorted.at(0), sorted.at(-1)]).toEqual([NIL_UUID, MAX_UUID]);
  });

  it.each(['f81d4fae-7dec-11d0-a765-00a0c91e6bf6', '80000000-0000-0000-8000-000000000000'])(
    '%s is the same UUID however it is made',
    (text) => {
      const parsed = parseUuid(text);
      expect([parseUuid(text.toUpperCase()), uuidFromBytes(uuidToBytes(parsed))]).toEqual([
        parsed,
        parsed,
      ]);
    },
  );

  it('the same UUID is one key of a Map and one member of a Set', () => {
    const lower = parseUuid('f81d4fae-7dec-11d0-a765-00a0c91e6bf6');
    const upper = parseUuid('F81D4FAE-7DEC-11D0-A765-00A0C91E6BF6');
    expect(new Set([lower, upper, uuidFromBytes(uuidToBytes(lower))]).size).toBe(1);
  });

  it('two UUIDs are equal exactly where compareUuids answers 0', () => {
    for (const a of ASCENDING) {
      for (const b of ASCENDING) {
        expect(a === b).toBe(compareUuids(a, b) === 0);
      }
    }
  });
});
