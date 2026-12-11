import { describe, expect, it } from 'vitest';
import * as library from '../../src/jsonpointer/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The value.
        'EMPTY_JSON_POINTER',
        'jsonPointerChild',
        'jsonPointerFragment',
        'jsonPointerFromTokens',
        'jsonPointerParent',
        'jsonPointerTokens',
        // The value from its text and from a fragment.
        'isValidJsonPointer',
        'isValidJsonPointerFragment',
        'jsonPointerFragmentRefusal',
        'jsonPointerRefusal',
        'parseJsonPointer',
        'parseJsonPointerFragment',
        'tryParseJsonPointer',
        'tryParseJsonPointerFragment',
        // A token against an array.
        'isJsonPointerAfterLast',
        'isJsonPointerArrayIndex',
        'jsonPointerArrayIndex',
        // A refusal.
        'JsonPointerSyntaxError',
      ].sort(),
    );
  });
});
