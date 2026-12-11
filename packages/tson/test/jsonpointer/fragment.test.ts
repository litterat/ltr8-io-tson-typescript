import { describe, expect, it } from 'vitest';
import {
  EMPTY_JSON_POINTER,
  isValidJsonPointerFragment,
  jsonPointerFragment,
  jsonPointerFromTokens,
  type JsonPointerSyntaxReason,
  jsonPointerTokens,
  parseJsonPointerFragment,
  tryParseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';
import { ascii, NOT_TEXTS, refusal } from './support.js';

/**
 * The URI fragment identifier form, RFC 6901 section 6: RFC 3986's `fragment`, then UTF-8, then
 * the pointer's text, as a string and as its ASCII octets.
 */

/** A fragment, and the tokens it reads to. */
const ACCEPTED: readonly (readonly [string, readonly string[]])[] = [
  ['', []],
  ['/', ['']],
  // Every character the fragment admits is read as itself.
  ["/azAZ09-._!$&'()*+,;=:@?", ["azAZ09-._!$&'()*+,;=:@?"]],
  // Percent-encoding is read in either case, and any octet may be encoded.
  ['/%5e', ['^']],
  ['/%5E', ['^']],
  ['%2F%61b%63', ['abc']],
  // An encoded slash is a separator.
  ['/a%2Fb', ['a', 'b']],
  ['%2fa/b', ['a', 'b']],
  ['%2F%2F', ['', '']],
  // Escapes are read after decoding.
  ['/%7E0', ['~']],
  ['/~%31', ['/']],
  ['/%7e%30%31', ['~1']],
  ['/a~1b/%7E0/', ['a/b', '~', '']],
  // UTF-8 is decoded from the percent-encoded octets.
  ['/%C3%A9%E2%82%AC%F0%9F%98%80', ['é€\u{1f600}']],
  ['/a%20b/~0', ['a b', '~']],
];

/** A fragment refused, the reason, and the index, which is the same in every unit. */
const REFUSED: readonly (readonly [string, JsonPointerSyntaxReason, number])[] = [
  // The hash is no part of the fragment.
  ['#/foo', 'CHARACTER', 0],
  ['#', 'CHARACTER', 0],
  ['https://example.com/doc#/a', 'CHARACTER', 23],
  // A character the fragment does not admit, at itself.
  ['/ ', 'CHARACTER', 1],
  ['/a"', 'CHARACTER', 2],
  ['/a#b', 'CHARACTER', 2],
  ['/a[', 'CHARACTER', 2],
  ['/é', 'CHARACTER', 1],
  ['/\ud800', 'CHARACTER', 1],
  ['/^', 'CHARACTER', 1],
  // A percent not followed by two hexadecimal digits, at the percent.
  ['/%', 'PERCENT', 1],
  ['/%2', 'PERCENT', 1],
  ['/%G0', 'PERCENT', 1],
  ['/%0G', 'PERCENT', 1],
  ['/a%%41', 'PERCENT', 2],
  // Octets that are not UTF-8, at the character that writes the first of the sequence.
  ['/%80', 'ENCODING', 1],
  ['/a%C3', 'ENCODING', 2],
  ['/%C3a', 'ENCODING', 1],
  ['/%E2%82%2F', 'ENCODING', 1],
  ['/%ED%A0%80', 'ENCODING', 1],
  ['/%C0%AF', 'ENCODING', 1],
  ['/%F4%90%80%80', 'ENCODING', 1],
  // The pointer's refusals, at the character that writes the tilde.
  ['/%7E2', 'ESCAPE', 1],
  ['/a%7E', 'ESCAPE', 2],
  ['/~%32', 'ESCAPE', 1],
  ['/~%C3%A9', 'ESCAPE', 1],
  // The fragment's grammar is judged first, then UTF-8, then the pointer.
  ['a%80 ', 'CHARACTER', 4],
  ['a%80%', 'PERCENT', 4],
  ['a~2%80', 'ENCODING', 3],
  ['a~2', 'START', 0],
  ['%41', 'START', 0],
  ['%C3%A9', 'START', 0],
];

describe('parseJsonPointerFragment', () => {
  it.each(ACCEPTED)('reads %j to its tokens', (text, tokens) => {
    const pointer = parseJsonPointerFragment(text);
    expect(jsonPointerTokens(pointer)).toEqual(tokens);
    expect(pointer).toBe(jsonPointerFromTokens(tokens));
    expect(tryParseJsonPointerFragment(text)).toBe(pointer);
    expect(isValidJsonPointerFragment(text)).toBe(true);
  });

  it.each(ACCEPTED)('reads the ASCII octets of %j to the same pointer', (text) => {
    const pointer = parseJsonPointerFragment(text);
    const octets = ascii(text);
    expect(parseJsonPointerFragment(octets)).toBe(pointer);
    expect(tryParseJsonPointerFragment(octets)).toBe(pointer);
    expect(isValidJsonPointerFragment(octets)).toBe(true);
  });

  it('reads the empty fragment to the pointer of no token', () => {
    expect(parseJsonPointerFragment('')).toBe(EMPTY_JSON_POINTER);
    expect(parseJsonPointerFragment(new Uint8Array(0))).toBe(EMPTY_JSON_POINTER);
    expect(jsonPointerFragment(EMPTY_JSON_POINTER)).toBe('');
  });

  it.each(REFUSED)('refuses %j as %s at %i', (text, reason, index) => {
    expect(refusal(() => parseJsonPointerFragment(text))).toBe(`${reason} ${String(index)}`);
    expect(tryParseJsonPointerFragment(text)).toBeUndefined();
    expect(isValidJsonPointerFragment(text)).toBe(false);
  });

  it('refuses an octet beyond ASCII as a character, as it refuses a character beyond it', () => {
    const beyond = Uint8Array.of(0x2f, 0xc3, 0xa9);
    expect(refusal(() => parseJsonPointerFragment(beyond))).toBe('CHARACTER 1');
    expect(tryParseJsonPointerFragment(beyond)).toBeUndefined();
    expect(isValidJsonPointerFragment(beyond)).toBe(false);
  });

  it('reads the part of a URI after its hash, as a slice and as a view of its octets', () => {
    const uri = 'https://example.com/doc#/a%20b/~0';
    const hash = uri.indexOf('#');
    expect(jsonPointerTokens(parseJsonPointerFragment(uri.slice(hash + 1)))).toEqual(['a b', '~']);
    expect(jsonPointerTokens(parseJsonPointerFragment(ascii(uri).subarray(hash + 1)))).toEqual([
      'a b',
      '~',
    ]);
    expect(refusal(() => parseJsonPointerFragment(uri.slice(hash)))).toBe('CHARACTER 0');
    // The octets past the view complete no percent-encoding in it.
    expect(refusal(() => parseJsonPointerFragment(ascii('/%2F').subarray(0, 3)))).toBe('PERCENT 1');
  });

  it.each(NOT_TEXTS)('throws a TypeError for %j, which the other reads answer', (value) => {
    const text = value as string;
    expect(() => parseJsonPointerFragment(text)).toThrow(TypeError);
    expect(tryParseJsonPointerFragment(text)).toBeUndefined();
    expect(isValidJsonPointerFragment(text)).toBe(false);
  });
});

describe('jsonPointerFragment', () => {
  /** Tokens, and the fragment they are written as. */
  const WRITTEN: readonly (readonly [readonly string[], string])[] = [
    [[], ''],
    [[''], '/'],
    // The fewest encodings, in upper case.
    [['a/b', '%', 'é', '\u{1f600}', '~', '?:@!'], '/a~1b/%25/%C3%A9/%F0%9F%98%80/~0/?:@!'],
    [['a b', 'é', '~/'], '/a%20b/%C3%A9/~0~1'],
    [['^', '|', '\\', '"', ' ', '#', '[', ']'], '/%5E/%7C/%5C/%22/%20/%23/%5B/%5D'],
    [
      ['\u0000', '\u007f', '\u0080', '߿', 'ࠀ', '￿', '\u{10000}', '\u{10ffff}'],
      '/%00/%7F/%C2%80/%DF%BF/%E0%A0%80/%EF%BF%BF/%F0%90%80%80/%F4%8F%BF%BF',
    ],
  ];

  it.each(WRITTEN)('writes the tokens %j as %j', (tokens, fragment) => {
    const pointer = jsonPointerFromTokens(tokens);
    expect(jsonPointerFragment(pointer)).toBe(fragment);
    expect(parseJsonPointerFragment(fragment)).toBe(pointer);
  });

  it('writes another spelling than the one read, of the same tokens', () => {
    expect(jsonPointerFragment(parseJsonPointerFragment('/%61'))).toBe('/a');
    expect(jsonPointerFragment(parseJsonPointerFragment('%2f%7e0'))).toBe('/~0');
  });
});
