import { describe, expect, it } from 'vitest';
import {
  EMPTY_JSON_POINTER,
  type JsonPointer,
  jsonPointerChild,
  jsonPointerFromTokens,
  jsonPointerParent,
  jsonPointerTokens,
  parseJsonPointer,
  parseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';

/** The value: its tokens, when two are the same pointer, its parent and a child, and its text. */
describe('a pointer', () => {
  it('is the same pointer whatever it was read from or made of', () => {
    const pointer = jsonPointerFromTokens(['a/b', '~', '']);
    expect(pointer).toBe('/a~1b/~0/');
    expect(parseJsonPointer('/a~1b/~0/')).toBe(pointer);
    expect(parseJsonPointerFragment('/a~1b/%7E0/')).toBe(pointer);
    expect(jsonPointerFromTokens(['a'])).not.toBe(jsonPointerFromTokens(['a', '']));
    expect(jsonPointerFromTokens([''])).not.toBe(EMPTY_JSON_POINTER);
    expect(jsonPointerFromTokens([])).toBe(EMPTY_JSON_POINTER);
  });

  it('is a key of a Map and a member of a Set as it stands', () => {
    const held = new Map<JsonPointer, number>([[parseJsonPointer('/a/0'), 1]]);
    expect(held.get(jsonPointerFromTokens(['a', '0']))).toBe(1);
    expect(new Set([parseJsonPointer('/a'), parseJsonPointerFragment('/%61')]).size).toBe(1);
  });

  it('does not keep the tokens it is made of, and gives a new array of them each time', () => {
    const tokens = ['a', 'b'];
    const pointer = jsonPointerFromTokens(tokens);
    tokens[0] = 'x';
    expect(jsonPointerTokens(pointer)).toEqual(['a', 'b']);
    const read = jsonPointerTokens(pointer);
    read[0] = 'y';
    expect(jsonPointerTokens(pointer)).toEqual(['a', 'b']);
  });

  it('writes a tilde before a slash, so that neither escape makes the other', () => {
    expect(jsonPointerFromTokens(['~1'])).toBe('/~01');
    expect(jsonPointerFromTokens(['/0'])).toBe('/~10');
    expect(jsonPointerFromTokens(['~/'])).toBe('/~0~1');
    expect(jsonPointerFromTokens(['a/b', '', '~'])).toBe('/a~1b//~0');
    expect(jsonPointerTokens(jsonPointerFromTokens(['~1', '/0', '~0', '~~', '//']))).toEqual([
      '~1',
      '/0',
      '~0',
      '~~',
      '//',
    ]);
  });

  it('must be made of strings of code points', () => {
    expect(() => jsonPointerFromTokens(['a\ud800'])).toThrow(RangeError);
    expect(() => jsonPointerFromTokens(['\udc00'])).toThrow(
      'a token holds a lone surrogate at index 0',
    );
    expect(() => jsonPointerFromTokens(['a', '\u{1f600}\ude00'])).toThrow(
      'a token holds a lone surrogate at index 2',
    );
    expect(() => jsonPointerChild(EMPTY_JSON_POINTER, '\ud800')).toThrow(RangeError);
    expect(jsonPointerTokens(jsonPointerFromTokens(['\u{1f600}']))).toEqual(['\u{1f600}']);
  });

  it('is made of an array of strings and nothing else', () => {
    expect(() => jsonPointerFromTokens(['a', null as unknown as string])).toThrow(TypeError);
    expect(() => jsonPointerFromTokens(['a', 0 as unknown as string])).toThrow(TypeError);
    expect(() => jsonPointerFromTokens('/a' as unknown as string[])).toThrow(TypeError);
    expect(() => jsonPointerFromTokens(undefined as unknown as string[])).toThrow(TypeError);
    expect(() => jsonPointerChild(EMPTY_JSON_POINTER, 0 as unknown as string)).toThrow(TypeError);
  });

  it('has a parent without its last token, and the pointer of no token has none', () => {
    const pointer = parseJsonPointer('/a/b');
    expect(jsonPointerParent(pointer)).toBe(jsonPointerFromTokens(['a']));
    expect(jsonPointerParent(jsonPointerFromTokens(['a']))).toBe(EMPTY_JSON_POINTER);
    expect(jsonPointerParent(EMPTY_JSON_POINTER)).toBeUndefined();
    // The last token is all of it, an escaped slash and an empty token among them.
    expect(jsonPointerParent(parseJsonPointer('/a/b~1c'))).toBe('/a');
    expect(jsonPointerParent(parseJsonPointer('/a/'))).toBe('/a');
    expect(jsonPointerParent(parseJsonPointer('/'))).toBe(EMPTY_JSON_POINTER);
  });

  it('has a child with one more token, written escaped', () => {
    const pointer = parseJsonPointer('/a/b');
    expect(jsonPointerChild(pointer, 'c/d')).toBe(parseJsonPointer('/a/b/c~1d'));
    expect(pointer).toBe('/a/b');
    expect(jsonPointerChild(EMPTY_JSON_POINTER, '')).toBe(jsonPointerFromTokens(['']));
    expect(jsonPointerParent(jsonPointerChild(pointer, '~'))).toBe(pointer);
  });
});
