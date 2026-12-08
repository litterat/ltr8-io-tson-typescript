import { describe, expect, it } from 'vitest';
import { refusal } from './regex-helpers.js';

function escapeOf(codePoint: number): string {
  return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * A refusal's `message` and `description` can be logged whatever the pattern: what they quote of
 * it cannot break a line or reorder one, and the message is of bounded length, while `pattern` is
 * the pattern whole.
 */
describe('what an I-Regexp refusal says', () => {
  const messages: readonly (readonly [pattern: string, message: string])[] = [
    [
      'ok\n[INFO] forged log line\n\\d',
      "'\\d' is not a valid I-Regexp escape (at position 26 in" +
        ' "ok\\u000A[INFO] forged log line\\u000A\\d")',
    ],
    // RFC 9485's character ranges exclude the surrogates, so a lone one is no character of a pattern.
    ['\uD800', 'unexpected \'\\uD800\' where an atom was expected (at position 0 in "\\uD800")'],
    ['a\uDC00', 'unexpected \'\\uDC00\' where an atom was expected (at position 1 in "a\\uDC00")'],
    [
      '[\uD800]',
      '\'\\uD800\' is not valid inside a character class (at position 1 in "[\\uD800]")',
    ],
    ['\\\u2028', '\'\\\\u2028\' is not a valid I-Regexp escape (at position 0 in "\\\\u2028")'],
    [
      '[\\t-\u0001]',
      'character range \'\\u0009-\\u0001\' is out of order (at position 1 in "[\\t-\\u0001]")',
    ],
    [
      '\\p{L\r}',
      '\'\\p{L\\u000D}\' is not a valid I-Regexp Unicode category (at position 0 in "\\p{L\\u000D}")',
    ],
    [
      `\\p{${'X'.repeat(1000)}}`,
      `'\\p{${'X'.repeat(16)}...}' is not a valid I-Regexp Unicode category (at position 0 in` +
        ` "\\p{${'X'.repeat(61)}...")`,
    ],
    // A right-to-left override would display what follows it backwards, the rest of the message included.
    ['\u202E\\d', '\'\\d\' is not a valid I-Regexp escape (at position 1 in "\\u202E\\d")'],
    // Printable characters outside ASCII are shown as they are.
    [
      '\u00E9\u00A0\u{1F600}\\d',
      '\'\\d\' is not a valid I-Regexp escape (at position 3 in "\u00E9\u00A0\u{1F600}\\d")',
    ],
  ];

  it.each(messages)('quotes the pattern shown safely: %j', (pattern, message) => {
    const e = refusal(pattern);
    expect(e.message).toBe(message);
    expect(e.pattern).toBe(pattern);
  });

  /** Each code point that can end or forge a line of a log, in a pattern and in a description. */
  it.each([0x00, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1b, 0x1f, 0x7f, 0x80, 0x85, 0x9f, 0x2028, 0x2029])(
    'shows U+%s, which can break a line, as its escape',
    (codePoint) => {
      const c = String.fromCodePoint(codePoint);
      const shown = escapeOf(codePoint);
      const e = refusal(`${c}\\${c}`);
      expect(e.description).toBe(`'\\${shown}' is not a valid I-Regexp escape`);
      expect(e.message).toBe(`${e.description} (at position 1 in "${shown}\\${shown}")`);
      expect(e.message.includes(c)).toBe(false);
    },
  );

  /** Each code point with Unicode's Bidi_Control property, which changes the order the text about it is shown in. */
  it.each([
    0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
  ])('shows the bidirectional control U+%s as its escape', (codePoint) => {
    const c = String.fromCodePoint(codePoint);
    const shown = escapeOf(codePoint);
    const e = refusal(`${c}\\${c}`);
    expect(e.description).toBe(`'\\${shown}' is not a valid I-Regexp escape`);
    expect(e.message).toBe(`${e.description} (at position 1 in "${shown}\\${shown}")`);
    expect(e.message.includes(c)).toBe(false);
  });

  /** The code points on either side of the bidirectional controls, none of which reorders text. */
  it.each([0x061b, 0x061d, 0x200d, 0x2010, 0x202f, 0x2065, 0x206a])(
    'shows U+%s, beside a bidirectional control, as it is',
    (codePoint) => {
      const c = String.fromCodePoint(codePoint);
      const e = refusal(`${c}\\${c}`);
      expect(e.description).toBe(`'\\${c}' is not a valid I-Regexp escape`);
      expect(e.message).toBe(`${e.description} (at position 1 in "${c}\\${c}")`);
    },
  );

  const smile = '\u{1F600}';
  const longPatterns: readonly (readonly [pattern: string, position: number, shown: string])[] = [
    [`${'a'.repeat(62)}\\d`, 62, `${'a'.repeat(62)}\\d`],
    [`${'a'.repeat(63)}\\d`, 63, `...${'a'.repeat(62)}\\d`],
    [`\\d${'b'.repeat(100)}`, 0, `\\d${'b'.repeat(62)}...`],
    [`${'a'.repeat(100)}\\d${'b'.repeat(100)}`, 100, `...${'a'.repeat(32)}\\d${'b'.repeat(30)}...`],
    [`${smile.repeat(100)}\\d`, 100, `...${smile.repeat(62)}\\d`],
    [`${'a'.repeat(1_000_000)}\\d`, 1_000_000, `...${'a'.repeat(62)}\\d`],
  ];

  /** A pattern longer than 64 code points is shown as 64 about the position, a cut end marked. */
  it.each(longPatterns.map((row, index) => [index, ...row] as const))(
    'shows long pattern %i about the position',
    (_index, pattern, position, shown) => {
      const e = refusal(pattern);
      expect(e.position).toBe(position);
      expect(e.message).toBe(
        `'\\d' is not a valid I-Regexp escape (at position ${String(position)} in "${shown}")`,
      );
      expect(e.pattern).toBe(pattern);
    },
  );

  it('shows the end of a long pattern refused for its length', () => {
    const e = refusal(`${'x'.repeat(70)}a{200000}`);
    expect(e.message).toBe(
      `pattern expands to too many states to compile (at position 71 in "...${'x'.repeat(55)}a{200000}")`,
    );
  });
});
