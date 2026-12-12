import { describe, expect, it } from 'vitest';
import {
  DateTimeSyntaxError,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  SpanSyntaxError,
} from '../../src/datetime/index.js';

/**
 * A refusal's message can be logged whatever the text: it quotes at most the first 40 code
 * points, and shows each control, format and separator character, a lone surrogate, and the quote
 * and backslash, as its escape.
 */
function messageOf(parse: (text: string) => unknown, text: string): string {
  try {
    parse(text);
  } catch (e) {
    if (e instanceof DateTimeSyntaxError || e instanceof SpanSyntaxError) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const dates: readonly (readonly [string, string])[] = [
    ['', '"" ends at index 0, where a digit belongs'],
    ['2026-02-30', '"2026-02-30" has day 30, outside 01 to 28 in 2026-02'],
    [
      `2026-01-01${'0'.repeat(1000)}`,
      '"2026-01-01000000000000000000000000000000..." has \'0\' at index 10, after its form is complete',
    ],
    ['x'.repeat(40), `"${'x'.repeat(40)}" has 'x' at index 0, where a digit belongs`],
    ['x'.repeat(41), `"${'x'.repeat(40)}..." has 'x' at index 0, where a digit belongs`],
    [
      '2026\n[INFO] forged',
      '"2026\\u000A[INFO] forged" has U+000A at index 4, where \'-\' belongs',
    ],
    ['\u202E2026', '"\\u202E2026" has U+202E at index 0, where a digit belongs'],
    ['"\\', '"\\u0022\\u005C" has \'"\' at index 0, where a digit belongs'],
    ['\u{1D7CF}', '"\u{1D7CF}" has U+1D7CF at index 0, where a digit belongs'],
    ['\uD835', '"\\uD835" has U+D835 at index 0, where a digit belongs'],
    ['\u007F', '"\\u007F" has U+007F at index 0, where a digit belongs'],
    ['\u0000', '"\\u0000" has U+0000 at index 0, where a digit belongs'],
    // The 40th code point is a pair, which the bound never cuts.
    [
      `${'x'.repeat(39)}\u{1D7CF}y`,
      `"${'x'.repeat(39)}\u{1D7CF}..." has 'x' at index 0, where a digit belongs`,
    ],
  ];

  it.each(dates)('for the date %j names the fault and quotes the text safely', (text, message) => {
    expect(messageOf(parseDate, text)).toBe(message);
  });

  it('is as safe for a time, a date-time, a duration and a period', () => {
    expect(messageOf(parseTime, '12:00:00\r\nZ')).toBe(
      "\"12:00:00\\u000D\\u000AZ\" has U+000D at index 8, where '.', 'Z', 'z', '+' or '-' belongs",
    );
    expect(messageOf(parseDateTime, '2026-01-01\u20282026')).toBe(
      "\"2026-01-01\\u20282026\" has U+2028 at index 10, where 'T' or 't' belongs",
    );
    expect(messageOf(parseDuration, 'PT1S\u001B[31m')).toBe(
      '"PT1S\\u001B[31m" has U+001B at index 4, after its form is complete',
    );
    expect(messageOf(parseDuration, `P${'9'.repeat(100)}D`)).toBe(
      `"P${'9'.repeat(39)}..." has a magnitude past 9223372036.854775807 seconds, 2^63 - 1 nanoseconds`,
    );
    expect(messageOf(parsePeriod, 'P1Y"\\')).toBe(
      '"P1Y\\u0022\\u005C" has \'"\' at index 3, where a digit belongs',
    );
    expect(messageOf(parsePeriod, 'P\uFEFF1Y')).toBe(
      '"P\\uFEFF1Y" has U+FEFF at index 1, where a digit belongs',
    );
  });
});
