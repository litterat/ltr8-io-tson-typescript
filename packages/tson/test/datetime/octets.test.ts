import { describe, expect, it } from 'vitest';
import {
  dateParser,
  DateTimeSyntaxError,
  durationParser,
  isValidDate,
  isValidDateTime,
  isValidDuration,
  isValidPeriod,
  isValidTime,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  SpanSyntaxError,
  tryParseDate,
  tryParseDateTime,
  tryParseDuration,
  tryParsePeriod,
  tryParseTime,
} from '../../src/datetime/index.js';
import { isLogSafe } from './values.js';

function octets(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function refusal(read: () => unknown): { reason: string; index: number; message: string } {
  try {
    read();
  } catch (e) {
    if (e instanceof DateTimeSyntaxError || e instanceof SpanSyntaxError) {
      return { reason: e.reason, index: e.index, message: e.message };
    }
    throw e;
  }
  throw new Error('nothing was refused');
}

describe('a text given as its octets', () => {
  it('reads to the value its string reads to', () => {
    expect(parseDate(octets('2026-01-31'))).toEqual(parseDate('2026-01-31'));
    expect(parseTime(octets('10:15:30.25+05:30'))).toEqual(parseTime('10:15:30.25+05:30'));
    expect(parseDateTime(octets('2026-01-31t10:15:30-00:00'))).toEqual(
      parseDateTime('2026-01-31t10:15:30-00:00'),
    );
    expect(parseDuration(octets('-P1DT1H30M0.5S'))).toEqual(parseDuration('-P1DT1H30M0.5S'));
    expect(parsePeriod(octets('P1Y6M'))).toEqual(parsePeriod('P1Y6M'));
    expect(tryParseDate(octets('2026-01-31'))).toEqual(parseDate('2026-01-31'));
    expect(tryParseTime(octets('10:15:30Z'))).toEqual(parseTime('10:15:30Z'));
    expect(tryParseDateTime(octets('2026-01-31T10:15:30Z'))).toEqual(
      parseDateTime('2026-01-31T10:15:30Z'),
    );
    expect(tryParseDuration(octets('PT1S'))).toEqual(parseDuration('PT1S'));
    expect(tryParsePeriod(octets('P1M'))).toEqual(parsePeriod('P1M'));
    expect(isValidDate(octets('2026-01-31'))).toBe(true);
    expect(isValidTime(octets('10:15:30Z'))).toBe(true);
    expect(isValidDateTime(octets('2026-01-31T10:15:30Z'))).toBe(true);
    expect(isValidDuration(octets('PT1S'))).toBe(true);
    expect(isValidPeriod(octets('P1M'))).toBe(true);
  });

  it('is read over the view it is given, and not the buffer under it', () => {
    const buffer = octets('xyz2026-01-3100');
    expect(parseDate(buffer.subarray(3, 13))).toEqual(parseDate('2026-01-31'));
    expect(refusal(() => parseDate(buffer.subarray(3, 14)))).toMatchObject({
      reason: 'TRAILING',
      index: 10,
    });
  });

  it('is read by a parser with options, which judges the value as it does a string’s', () => {
    const dates = dateParser({ min: parseDate('2026-01-01') });
    expect(dates.parse(octets('2026-01-31'))).toEqual(parseDate('2026-01-31'));
    expect(dates.tryParse(octets('2025-12-31'))).toBeUndefined();
    expect(dates.isValid(octets('2025-12-31'))).toBe(false);
    const quarters = durationParser({ multipleOf: parseDuration('PT15M') });
    expect(quarters.isValid(octets('PT45M'))).toBe(true);
    expect(quarters.isValid(octets('PT50M'))).toBe(false);
  });

  it('refuses an octet past ASCII where it stands, the index counting octets', () => {
    // U+FF11, a fullwidth digit, is three octets of UTF-8: the first is refused.
    expect(refusal(() => parseDate(octets('2026-0１-01')))).toMatchObject({
      reason: 'DIGIT',
      index: 6,
    });
    // After two characters of two octets each, an index would count four; none is reached.
    expect(refusal(() => parseDuration(octets('PT1ééS')))).toMatchObject({
      reason: 'DESIGNATOR',
      index: 3,
    });
    // Octets that are no UTF-8 at all: a lone continuation, a lead with nothing after it, 0xFF.
    expect(refusal(() => parseDate(Uint8Array.of(0x80, ...octets('026-01-01'))))).toMatchObject({
      reason: 'DIGIT',
      index: 0,
    });
    expect(refusal(() => parseTime(Uint8Array.of(...octets('10:15:30'), 0xc3)))).toMatchObject({
      reason: 'OFFSET',
      index: 8,
    });
    expect(refusal(() => parsePeriod(Uint8Array.of(...octets('P1M'), 0xff)))).toMatchObject({
      reason: 'TRAILING',
      index: 3,
    });
    expect(tryParsePeriod(Uint8Array.of(...octets('P1M'), 0xff))).toBeUndefined();
    expect(isValidPeriod(Uint8Array.of(...octets('P1M'), 0xff))).toBe(false);
  });

  it('is quoted in a message as the characters of its octets, which a log holds as written', () => {
    const { message } = refusal(() => parseDate(Uint8Array.of(...octets('2026-01-01'), 0xff)));
    expect(message).toBe('"2026-01-01\u00ff" has U+00FF at index 10, after its form is complete');
    expect(isLogSafe(message)).toBe(true);
  });

  it('is read whatever its length', () => {
    const long = new Uint8Array(100_000).fill(0x39);
    long.set(octets('PT'), 0);
    long[long.length - 1] = 0x53;
    expect(refusal(() => parseDuration(long))).toMatchObject({ reason: 'MAGNITUDE', index: 2 });
    expect(refusal(() => parseDate(long))).toMatchObject({ reason: 'DIGIT', index: 0 });
    long.fill(0x30, 2, long.length - 1);
    long[long.length - 2] = 0x31;
    expect(parseDuration(long)).toEqual(parseDuration('PT1S'));
  });

  it('is read with no octet lost or moved, wherever it stands in a long array', () => {
    // The octets are made a string some thousands at a time, so the index asked for is on each side
    // of every power of two up to the array's length.
    for (let edge = 1024; edge <= 65_536; edge *= 2) {
      for (const index of [edge - 1, edge, edge + 1, edge + 3]) {
        const long = new Uint8Array(100_000).fill(0x30);
        long.set(octets('PT'), 0);
        long[index] = 0x78;
        expect(refusal(() => parseDuration(long))).toMatchObject({ reason: 'DESIGNATOR', index });
        expect(isValidDuration(long)).toBe(false);
      }
    }
  });

  it('is no text where the array is of another type', () => {
    expect(() => parseDate(new Uint16Array([0x32]) as unknown as Uint8Array)).toThrow(TypeError);
    expect(tryParseDate(new Uint16Array([0x32]) as unknown as Uint8Array)).toBeUndefined();
    expect(isValidDate([0x32] as unknown as Uint8Array)).toBe(false);
  });
});
