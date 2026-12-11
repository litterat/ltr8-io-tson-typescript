import { describe, expect, it } from 'vitest';
import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import { createTimeParser } from '../src/atom/temporal/time.js';
import type { AtomToken } from '../src/atom/contract.js';
import type { TimeType } from '../src/schema/meta/atoms-temporal.js';

// §5.4's `!time` atom, RFC 3339 `full-time`.

function token(text: string): AtomToken {
  return { text, form: 'single-line' };
}

const UNCONSTRAINED: TimeType = { kind: 'time_type' };

describe('§5.4 !time -- valid forms', () => {
  it('accepts a UTC full-time (MUST be quoted -- it contains colons)', () => {
    expect(createTimeParser('time', UNCONSTRAINED).read(token('10:15:30Z'))).toEqual({
      hour: 10,
      minute: 15,
      second: 30,
      nanosecond: 0,
      offset: { totalMinutes: 0 },
    });
  });

  it('accepts a signed numeric offset', () => {
    expect(createTimeParser('time', UNCONSTRAINED).read(token('10:15:30+05:30'))).toEqual({
      hour: 10,
      minute: 15,
      second: 30,
      nanosecond: 0,
      offset: { totalMinutes: 330 },
    });
  });

  it('RFC 3339 allows lowercase z as an alternative to Z', () => {
    expect(createTimeParser('time', UNCONSTRAINED).read(token('10:15:30z'))).toEqual({
      hour: 10,
      minute: 15,
      second: 30,
      nanosecond: 0,
      offset: { totalMinutes: 0 },
    });
  });

  it('accepts a fractional second', () => {
    expect(createTimeParser('time', UNCONSTRAINED).read(token('10:15:30.5Z'))).toEqual({
      hour: 10,
      minute: 15,
      second: 30,
      nanosecond: 500_000_000,
      offset: { totalMinutes: 0 },
    });
  });
});

describe('§5.4 !time -- full-time = partial-time time-offset, offset mandatory', () => {
  it('rejects a bare local time with no offset at all', () => {
    expect(() => createTimeParser('time', UNCONSTRAINED).read(token('10:15:30'))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('§5.4 !time -- a leap second is refused', () => {
  it('rejects second 60, which is neither a time of day nor a UTC instant', () => {
    expect(() => createTimeParser('time', UNCONSTRAINED).read(token('23:59:60Z'))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('§5.4 !time -- the offset is RFC 3339 time-numoffset, to ±23:59', () => {
  it('reads an offset beyond ±18:00 as written', () => {
    expect(createTimeParser('time', UNCONSTRAINED).read(token('10:15:30+19:00')).offset).toEqual({
      totalMinutes: 1140,
    });
  });

  it('rejects an offset of a day', () => {
    expect(() => createTimeParser('time', UNCONSTRAINED).read(token('10:15:30+24:00'))).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('§5.4 !time -- time_type min/max, instant-normalised', () => {
  it('a bound written in one offset compares correctly against a value in another', () => {
    const bounded: TimeType = {
      kind: 'time_type',
      min: { time: { hour: 9, minute: 0, second: 0, nanosecond: 0 }, offsetSeconds: 0 },
    };
    // 10:00+05:30 is 04:30Z, which is before the 09:00Z minimum.
    expect(() => createTimeParser('time', bounded).read(token('10:00:00+05:30'))).toThrow(
      TsonAtomValidationError,
    );
    // 15:00+05:30 is 09:30Z, which is after the 09:00Z minimum.
    expect(() => createTimeParser('time', bounded).read(token('15:00:00+05:30'))).not.toThrow();
  });
});

describe('§5.5 !time -- fraction_digits', () => {
  it('accepts a token at exactly the bound', () => {
    const parser = createTimeParser('time', { kind: 'time_type', fractionDigits: 3n });
    expect(parser.read(token('10:15:30.100Z')).nanosecond).toBe(100000000);
  });

  it('accepts a token under the bound', () => {
    const parser = createTimeParser('time', { kind: 'time_type', fractionDigits: 3n });
    expect(parser.read(token('10:15:30Z')).nanosecond).toBe(0);
  });

  it('admits a value spelled with more digits than the bound, when trailing zeros make it exact on the grid (§5.5)', () => {
    const parser = createTimeParser('time', { kind: 'time_type', fractionDigits: 3n });
    // Four written digits, but the same nanosecond count `.100` denotes -- fraction_digits constrains
    // the value, not the spelling, so this is admitted rather than refused for its digit count.
    expect(parser.read(token('10:15:30.1000Z')).nanosecond).toBe(100000000);
  });

  it('rejects a value that is not a whole number of 10^-N seconds, however few digits it is spelled with', () => {
    const parser = createTimeParser('time', { kind: 'time_type', fractionDigits: 1n });
    // 0.51s is not a whole number of tenths -- off the grid, whatever the spelling.
    expect(() => parser.read(token('10:15:30.51Z'))).toThrow(TsonAtomValidationError);
  });

  it('fraction_digits: 0 admits no fractional part at all', () => {
    const parser = createTimeParser('time', { kind: 'time_type', fractionDigits: 0n });
    expect(parser.read(token('10:15:30Z')).nanosecond).toBe(0);
    expect(() => parser.read(token('10:15:30.1Z'))).toThrow(TsonAtomValidationError);
  });
});

describe('§5.4 !time -- write', () => {
  it('round-trips, normalising a lowercase z to canonical uppercase Z', () => {
    const parser = createTimeParser('time', UNCONSTRAINED);
    expect(parser.write(parser.read(token('10:15:30z')))).toBe('10:15:30Z');
  });

  it('trims trailing zero fraction digits', () => {
    const parser = createTimeParser('time', UNCONSTRAINED);
    expect(parser.write(parser.read(token('10:15:30.500Z')))).toBe('10:15:30.5Z');
  });
});
