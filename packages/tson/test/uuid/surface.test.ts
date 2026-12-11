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
        'uuidFromBytes',
        'uuidToBytes',
        // The value from its text, and a parser of some variants or versions.
        'isValidUuid',
        'parseUuid',
        'tryParseUuid',
        'uuidOptionViolations',
        'uuidParser',
        'uuidRefusal',
        // What the bits mean.
        'uuidEpochMilliseconds',
        'uuidTimestamp',
        'uuidTimestampField',
        'uuidVariant',
        'uuidVersion',
        // A refusal.
        'UuidConstraintError',
        'UuidSyntaxError',
      ].sort(),
    );
  });
});
