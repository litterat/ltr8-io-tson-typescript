import { describe, expect, it } from 'vitest';
import { parseUuid, UuidSyntaxError } from '../../src/uuid/index.js';

/**
 * A refusal's message can be logged whatever the text: it quotes at most the first 40 code
 * points, and shows each control, format and separator character, a lone surrogate, and the quote
 * and backslash, as its escape.
 */
function messageOf(text: string): string {
  try {
    parseUuid(text);
  } catch (e) {
    if (e instanceof UuidSyntaxError) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const messages: readonly (readonly [string, string])[] = [
    [
      'f81d4fae7dec-11d0-a765-00a0c91e6bf6',
      'expected \'-\' at index 8 in "f81d4fae7dec-11d0-a765-00a0c91e6bf6"',
    ],
    [
      '{f81d4fae-7dec-11d0-a765-00a0c91e6bf6}',
      'expected a hexadecimal digit at index 0 in "{f81d4fae-7dec-11d0-a765-00a0c91e6bf6}"',
    ],
    ['f81d4fae', 'expected 36 characters, found 8 in "f81d4fae"'],
    ['', 'expected 36 characters, found 0 in ""'],
    [
      `f81d4fae-7dec-11d0-a765-00a0c91e6bf6${'0'.repeat(1000)}`,
      'expected 36 characters, found 1036 in "f81d4fae-7dec-11d0-a765-00a0c91e6bf60000..."',
    ],
    ['x'.repeat(40), `expected a hexadecimal digit at index 0 in "${'x'.repeat(40)}"`],
    ['x'.repeat(41), `expected a hexadecimal digit at index 0 in "${'x'.repeat(40)}..."`],
    ['f81d4fae\n[INFO] forged', 'expected \'-\' at index 8 in "f81d4fae\\u000A[INFO] forged"'],
    ['‮f81d4fae', 'expected a hexadecimal digit at index 0 in "\\u202Ef81d4fae"'],
    ['"\\', 'expected a hexadecimal digit at index 0 in "\\u0022\\u005C"'],
    ['𝟏', 'expected a hexadecimal digit at index 0 in "𝟏"'],
    ['\u{e0001}', 'expected a hexadecimal digit at index 0 in "\\u{E0001}"'],
    ['\ud835', 'expected a hexadecimal digit at index 0 in "\\uD835"'],
    // Each end of printable ASCII is quoted as it is, and its neighbour outside it escaped.
    ['\u001f', 'expected a hexadecimal digit at index 0 in "\\u001F"'],
    [' ', 'expected a hexadecimal digit at index 0 in " "'],
    ['~', 'expected a hexadecimal digit at index 0 in "~"'],
    ['\u007f', 'expected a hexadecimal digit at index 0 in "\\u007F"'],
    // The 40th code point is a pair, which the bound never cuts.
    [`${'x'.repeat(39)}𝟏y`, `expected a hexadecimal digit at index 0 in "${'x'.repeat(39)}𝟏..."`],
    // The length found counts characters: a pair is one, and so is a surrogate alone.
    [
      'f81d4fae-7dec-11d0-a765-00a0c91e6bf6𝟏',
      'expected 36 characters, found 37 in "f81d4fae-7dec-11d0-a765-00a0c91e6bf6𝟏"',
    ],
    [
      'f81d4fae-7dec-11d0-a765-00a0c91e6bf6\ud835',
      'expected 36 characters, found 37 in "f81d4fae-7dec-11d0-a765-00a0c91e6bf6\\uD835"',
    ],
  ];

  it.each(messages)('for %j names the fault and quotes the text safely', (text, message) => {
    expect(messageOf(text)).toBe(message);
  });
});
