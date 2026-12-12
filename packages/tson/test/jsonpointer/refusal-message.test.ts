import { describe, expect, it } from 'vitest';
import {
  JsonPointerSyntaxError,
  parseJsonPointer,
  parseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';

/**
 * A refusal's message can be logged whatever the text: it quotes at most the first 40 code
 * points, and shows each control, format and separator character, a lone surrogate, and the quote
 * and backslash, as its escape.
 */
function messageOf(read: () => unknown): string {
  try {
    read();
  } catch (e) {
    if (e instanceof JsonPointerSyntaxError) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const texts: readonly (readonly [string, string])[] = [
    ['a', 'expected \'/\' at index 0 in "a"'],
    ['/a~\n', "expected '0' or '1' after '~' at index 2 in \"/a~\\u000A\""],
    ['/\ud800', 'expected a Unicode character at index 1 in "/\\uD800"'],
    ['/~\n[INFO] forged', "expected '0' or '1' after '~' at index 1 in \"/~\\u000A[INFO] forged\""],
    ['\u202e/a', 'expected \'/\' at index 0 in "\\u202E/a"'],
    ['"\\', 'expected \'/\' at index 0 in "\\u0022\\u005C"'],
    ['\u{1d7cf}', 'expected \'/\' at index 0 in "\u{1d7cf}"'],
    ['\u{e0001}', 'expected \'/\' at index 0 in "\\u{E0001}"'],
    // Each end of printable ASCII is quoted as it is, and its neighbour outside it escaped.
    ['\u001f', 'expected \'/\' at index 0 in "\\u001F"'],
    [' ', 'expected \'/\' at index 0 in " "'],
    ['~', 'expected \'/\' at index 0 in "~"'],
    ['\u007f', 'expected \'/\' at index 0 in "\\u007F"'],
    ['x'.repeat(40), `expected '/' at index 0 in "${'x'.repeat(40)}"`],
    ['x'.repeat(41), `expected '/' at index 0 in "${'x'.repeat(40)}..."`],
    // The 40th code point is a pair, which the bound never cuts.
    [`${'x'.repeat(39)}\u{1d7cf}y`, `expected '/' at index 0 in "${'x'.repeat(39)}\u{1d7cf}..."`],
    // Past the 40 code points quoted, the index alone says where.
    [
      `/${'a'.repeat(1000)}~`,
      `expected '0' or '1' after '~' at index 1001 in "/${'a'.repeat(39)}..."`,
    ],
  ];

  it.each(texts)('for the text %j names the fault and quotes it safely', (text, message) => {
    expect(messageOf(() => parseJsonPointer(text))).toBe(message);
  });

  const fragments: readonly (readonly [string, string])[] = [
    ['#/a', 'expected a character of a URI fragment at index 0 in "#/a"'],
    ['/a b', 'expected a character of a URI fragment at index 2 in "/a b"'],
    ['/\u00e9', 'expected a character of a URI fragment at index 1 in "/\u00e9"'],
    ['/%4', 'expected two hexadecimal digits after \'%\' at index 1 in "/%4"'],
    ['/%C3', 'expected a Unicode character at index 1 in "/%C3"'],
    ['%41', 'expected \'/\' at index 0 in "%41"'],
    ['/%7E2', "expected '0' or '1' after '~' at index 1 in \"/%7E2\""],
  ];

  it.each(fragments)('for the fragment %j names the fault and quotes it', (text, message) => {
    expect(messageOf(() => parseJsonPointerFragment(text))).toBe(message);
  });

  it('quotes each octet as the character of its value', () => {
    expect(messageOf(() => parseJsonPointer(Uint8Array.of(0x2f, 0x61, 0xc3, 0x28)))).toBe(
      'expected a Unicode character at index 2 in "/a\u00c3("',
    );
    expect(messageOf(() => parseJsonPointerFragment(Uint8Array.of(0x2f, 0xc3, 0xa9)))).toBe(
      'expected a character of a URI fragment at index 1 in "/\u00c3\u00a9"',
    );
    expect(messageOf(() => parseJsonPointer(new Uint8Array(41).fill(0x78)))).toBe(
      `expected '/' at index 0 in "${'x'.repeat(40)}..."`,
    );
  });

  it('is of an error that is a SyntaxError, named for the library', () => {
    try {
      parseJsonPointer('/~');
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(JsonPointerSyntaxError);
      expect(e).toBeInstanceOf(SyntaxError);
      expect((e as JsonPointerSyntaxError).name).toBe('JsonPointerSyntaxError');
      expect((e as JsonPointerSyntaxError).reason).toBe('ESCAPE');
      expect((e as JsonPointerSyntaxError).index).toBe(1);
    }
  });
});
