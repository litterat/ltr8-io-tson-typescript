import { describe, expect, it } from 'vitest';
import * as library from '../../src/uuid/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The value.
        'MAX_UUID',
        'NIL_UUID',
        'compareUuids',
        'parseUuid',
        'uuidFromBytes',
        'uuidToBytes',
        // What the bits mean.
        'uuidTimestamp',
        'uuidVariant',
        'uuidVersion',
        // A refusal.
        'UuidSyntaxError',
      ].sort(),
    );
  });
});
