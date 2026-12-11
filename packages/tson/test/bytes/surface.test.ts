import { describe, expect, it } from 'vitest';
import * as library from '../../src/bytes/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The encodings.
        'BYTES_ENCODINGS',
        // Octets from their text and to it.
        'bytesRefusal',
        'bytesText',
        'isValidBytes',
        'parseBytes',
        'tryParseBytes',
        // A parser that judges how many octets there are.
        'bytesOptionViolations',
        'bytesParser',
        // A refusal.
        'BytesConstraintError',
        'BytesSyntaxError',
      ].sort(),
    );
  });

  it('names the four encodings in the order RFC 4648 defines them', () => {
    expect(library.BYTES_ENCODINGS).toEqual(['BASE64', 'BASE64URL', 'BASE32', 'BASE16']);
    expect(Object.isFrozen(library.BYTES_ENCODINGS)).toBe(true);
  });
});
