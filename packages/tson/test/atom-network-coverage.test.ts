import { describe, expect, it } from 'vitest';
import { admitsSomeValue, parseNetwork, whyNoValue } from '../src/atom/network/cidrParsing.js';

function b(text: string) {
  const block = parseNetwork(text, 32);
  if (block === undefined) throw new Error(`not a block: ${text}`);
  return block;
}

describe('§5.5 within/excluding admits a value', () => {
  it('a disjoint exclusion does not empty a single-address within', () => {
    expect(admitsSomeValue([b('203.0.113.5/32')], [b('203.0.113.6/32')], 32, 32, 32)).toBe(true);
  });
  it('an exclusion equal to the only within block empties it', () => {
    expect(admitsSomeValue([b('10.0.0.0/8')], [b('10.0.0.0/8')], 0, 32, 32)).toBe(false);
  });
  it('a tiling pair of exclusions covers the within block -- the case a pairwise check misses', () => {
    expect(
      admitsSomeValue([b('10.0.0.0/8')], [b('10.0.0.0/9'), b('10.128.0.0/9')], 0, 32, 32),
    ).toBe(false);
  });
  it('a hole inside a within block still leaves the other half', () => {
    expect(admitsSomeValue([b('10.0.0.0/8')], [b('10.0.0.0/9')], 0, 32, 32)).toBe(true);
  });
  it('max_prefix caps a block whose only uncovered part is narrower', () => {
    expect(admitsSomeValue([b('10.0.0.0/24')], [b('10.0.0.5/32')], 0, 24, 32)).toBe(false);
    expect(whyNoValue([b('10.0.0.0/24')], [b('10.0.0.5/32')], 0, 24, 32)).toBe('prefix-bounds');
  });
  it('an absent within is the whole family, and an empty one admits nothing', () => {
    expect(admitsSomeValue(undefined, [b('10.0.0.0/8')], 32, 32, 32)).toBe(true);
    expect(admitsSomeValue(undefined, [b('0.0.0.0/1'), b('128.0.0.0/1')], 32, 32, 32)).toBe(false);
    expect(admitsSomeValue([], [], 0, 32, 32)).toBe(false);
  });
  it('an entry with host bits set is no network of the list', () => {
    expect(parseNetwork('10.0.0.1/8', 32)).toBeUndefined();
    expect(parseNetwork('2001:db8::/32', 32)).toBeUndefined();
    expect(parseNetwork('2001:db8::/32', 128)).toBe('2001:db8::/32');
  });
});
