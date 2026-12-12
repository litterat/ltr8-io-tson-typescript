import { describe, expect, it } from 'vitest';
import {
  BytesConstraintError,
  bytesParser,
  BytesSyntaxError,
  parseBytes,
  type BytesEncoding,
} from '../../src/bytes/index.js';

/**
 * A refusal's message names the encoding and what was wrong, and can be logged whatever the text:
 * it quotes at most the first 40 code points, and shows each control, format and separator
 * character, a lone surrogate, and the quote and backslash, as its escape.
 */
function messageOf(text: string, encoding: BytesEncoding): string {
  try {
    parseBytes(text, encoding);
  } catch (e) {
    if (e instanceof BytesSyntaxError) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const messages: readonly (readonly [BytesEncoding, string, string])[] = [
    ['BASE64', 'TW\n=', 'expected a base64 character at index 2 in "TW\\u000A="'],
    [
      'BASE64',
      `${'A'.repeat(44)}$AAA`,
      `expected a base64 character at index 44 in "${'A'.repeat(40)}..."`,
    ],
    ['BASE32', 'MY=', 'expected base32 in a multiple of 8 characters, found 3 in "MY="'],
    ['BASE32', 'MZXW6Y==', 'padding that cannot end base32 at index 6 in "MZXW6Y=="'],
    [
      'BASE64URL',
      '-_==-_-_',
      'expected the end of the base64url after its padding, found more at index 4 in "-_==-_-_"',
    ],
    ['BASE64', 'TWE', 'expected base64 in a multiple of 4 characters, found 3 in "TWE"'],
    ['BASE64URL', 'T===', 'padding that cannot end base64url at index 1 in "T==="'],
    ['BASE16', 'abc', 'expected base16 in a multiple of 2 characters, found 3 in "abc"'],
    ['BASE16', 'zz', 'expected a base16 character at index 0 in "zz"'],
    ['BASE32', 'my======', 'expected a base32 character at index 0 in "my======"'],
    ['BASE16', 'x'.repeat(40), `expected a base16 character at index 0 in "${'x'.repeat(40)}"`],
    ['BASE16', 'x'.repeat(42), `expected a base16 character at index 0 in "${'x'.repeat(40)}..."`],
    [
      'BASE16',
      'x'.repeat(1001),
      `expected base16 in a multiple of 2 characters, found 1001 in "${'x'.repeat(40)}..."`,
    ],
    [
      'BASE64',
      'TWFu\n[INFO] forged',
      'expected base64 in a multiple of 4 characters, found 18 in "TWFu\\u000A[INFO] forged"',
    ],
    // RIGHT-TO-LEFT OVERRIDE, which would reorder the line it is written to.
    ['BASE16', '\u202eab\u202e', 'expected a base16 character at index 0 in "\\u202Eab\\u202E"'],
    ['BASE16', '"\\', 'expected a base16 character at index 0 in "\\u0022\\u005C"'],
    // GRINNING FACE, two UTF-16 units and one character, written as it is.
    [
      'BASE16',
      '\u{1f600}',
      'expected base16 in a multiple of 2 characters, found 1 in "\u{1f600}"',
    ],
    ['BASE16', '\u{1f600}a', 'expected a base16 character at index 0 in "\u{1f600}a"'],
    ['BASE16', '\ud83dA', 'expected a base16 character at index 0 in "\\uD83DA"'],
    ['BASE16', '\u007fA', 'expected a base16 character at index 0 in "\\u007FA"'],
    // The 40th code point is a pair, which the bound never cuts.
    [
      'BASE16',
      `${'a'.repeat(39)}\u{1f600}bc`,
      `expected a base16 character at index 39 in "${'a'.repeat(39)}\u{1f600}..."`,
    ],
  ];

  it.each(messages)('in %s, for %j it is %j', (encoding, text, message) => {
    expect(messageOf(text, encoding)).toBe(message);
  });

  it('a refused number of octets says how many there are and what refused them', () => {
    const messages: string[] = [];
    for (const read of [
      () => bytesParser('BASE32', { minLength: 2 }).parse('MY======'),
      () => bytesParser('BASE16', { maxLength: 4 }).parse('aabbccddee'),
      () => bytesParser('BASE64', { length: 32 }).parse('TWFu'),
    ]) {
      try {
        read();
      } catch (e) {
        if (!(e instanceof BytesConstraintError)) {
          throw e;
        }
        messages.push(e.message);
      }
    }
    expect(messages).toEqual([
      '1 octets are fewer than minLength 2',
      '5 octets are more than maxLength 4',
      '3 octets are not length 32',
    ]);
  });
});
