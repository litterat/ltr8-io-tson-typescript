import { describe, expect, it } from 'vitest';
import {
  jsonPointerFragment,
  jsonPointerFromTokens,
  jsonPointerTokens,
  parseJsonPointer,
  parseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';
import { ascii, utf8 } from './support.js';

/**
 * Every row of RFC 6901 section 5's and section 6's tables, as the tokens each pointer names:
 * what a document holds at them is evaluation, which the library does not do. Section 5's
 * strings are written here as strings of this language, whose escaping stands in for JSON's,
 * and section 6's rows without the `#`, which is no part of the fragment.
 */
const ROWS: readonly (readonly [text: string, fragment: string, tokens: readonly string[]])[] = [
  ['', '', []],
  ['/foo', '/foo', ['foo']],
  ['/foo/0', '/foo/0', ['foo', '0']],
  ['/', '/', ['']],
  ['/a~1b', '/a~1b', ['a/b']],
  ['/c%d', '/c%25d', ['c%d']],
  ['/e^f', '/e%5Ef', ['e^f']],
  ['/g|h', '/g%7Ch', ['g|h']],
  ['/i\\j', '/i%5Cj', ['i\\j']],
  ['/k"l', '/k%22l', ['k"l']],
  ['/ ', '/%20', [' ']],
  ['/m~0n', '/m~0n', ['m~n']],
];

describe("RFC 6901's examples", () => {
  it.each(ROWS)('the text %j reads to its tokens and is written back', (text, _, tokens) => {
    const pointer = parseJsonPointer(text);
    expect(jsonPointerTokens(pointer)).toEqual(tokens);
    expect(jsonPointerFromTokens(tokens)).toBe(text);
    expect(parseJsonPointer(utf8(text))).toBe(pointer);
  });

  it.each(ROWS)('the fragment of %j is %j, read and written', (text, fragment, tokens) => {
    const pointer = parseJsonPointerFragment(fragment);
    expect(pointer).toBe(text);
    expect(jsonPointerTokens(pointer)).toEqual(tokens);
    expect(jsonPointerFragment(jsonPointerFromTokens(tokens))).toBe(fragment);
    expect(parseJsonPointerFragment(ascii(fragment))).toBe(pointer);
  });

  it("reads section 4's ~01 as the token ~1, and never as a slash", () => {
    expect(jsonPointerTokens(parseJsonPointer('/~01'))).toEqual(['~1']);
    expect(jsonPointerTokens(parseJsonPointerFragment('/~01'))).toEqual(['~1']);
  });
});
