import { describe, expect, it } from 'vitest';
import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import { createUuidParser } from '../src/atom/network/uuid.js';
import type { AtomToken, AtomType } from '../src/atom/contract.js';
import type { UuidType } from '../src/schema/meta/atoms-text.js';
import type { Uuid } from '../src/value/types.js';

// §5.5's `!uuid` atom (RFC 9562), requiring the canonical 8-4-4-4-12 grouping -- CONFORMANCE.md:
// `UUID.fromString` alone accepts unpadded groups and silently reinterprets group boundaries.

function token(text: string): AtomToken {
  return { text, form: 'unquoted' };
}

const UNCONSTRAINED: UuidType = { kind: 'uuid_type' };

function bytesOf(canonical: string): Uint8Array {
  const hex = canonical.replaceAll('-', '');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** What a read refused as a validation error says, or `undefined` where the read is admitted. */
function validationRefusal(
  parser: AtomType<Uuid>,
  text: string,
): { message: string; expected: string } | undefined {
  try {
    parser.read(token(text));
  } catch (e) {
    if (e instanceof TsonAtomValidationError) return { message: e.message, expected: e.expected };
    throw e;
  }
  return undefined;
}

describe('§5.5 !uuid -- accepted forms', () => {
  const parser = createUuidParser('uuid', UNCONSTRAINED);
  const canonical = '9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a09';

  it('accepts the canonical lowercase form', () => {
    expect(parser.read(token(canonical))).toEqual({ bytes: bytesOf(canonical) });
  });

  it('accepts uppercase hex digits, same value as the lowercase form', () => {
    expect(parser.read(token(canonical.toUpperCase()))).toEqual({ bytes: bytesOf(canonical) });
  });

  it('all zeros is valid', () => {
    const zero = '00000000-0000-0000-0000-000000000000';
    expect(parser.read(token(zero))).toEqual({ bytes: bytesOf(zero) });
  });
});

describe('§5.5 !uuid -- rejects what UUID.fromString would silently accept', () => {
  const parser = createUuidParser('uuid', UNCONSTRAINED);

  it('rejects unpadded groups', () => {
    expect(() => parser.read(token('1-2-3-4-5'))).toThrow(TsonAtomParseError);
  });

  it('rejects a group one hex digit short', () => {
    expect(() => parser.read(token('9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a0'))).toThrow(
      TsonAtomParseError,
    );
  });

  it('rejects no hyphens at all', () => {
    expect(() => parser.read(token('9f1c8e2a4b7d4e6f9a3b2c5d8e7f1a09'))).toThrow(
      TsonAtomParseError,
    );
  });

  it('rejects a non-hex character', () => {
    expect(() => parser.read(token('9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7fzz09'))).toThrow(
      TsonAtomParseError,
    );
  });

  it('rejects a non-UUID token entirely', () => {
    expect(() => parser.read(token('not-a-uuid'))).toThrow(TsonAtomParseError);
  });
});

describe('§5.5 !uuid -- a refusal says where the text stopped being a UUID', () => {
  const parser = createUuidParser('uuid', UNCONSTRAINED);

  function refusal(text: string): string {
    try {
      parser.read(token(text));
    } catch (e) {
      if (e instanceof TsonAtomParseError) return e.message;
      throw e;
    }
    return 'accepted';
  }

  it.each([
    ['9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7fzz09', 'a hexadecimal digit belongs at index 32'],
    ['9f1c8e2a4b7d4e6f9a3b2c5d8e7f1a09', 'a hyphen belongs at index 8'],
    ['9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a0', 'it is not 36 characters long'],
    ['{9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a09}', 'a hexadecimal digit belongs at index 0'],
  ])('%s: %s', (text, fault) => {
    expect(refusal(text)).toContain(`form (§5.5): ${fault}`);
  });
});

describe('§5.5 !uuid -- version constraint (no built-in instance sets it, but implemented)', () => {
  const v4 = '9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a09'; // version nibble ('4') is the 13th hex digit

  it('accepts a matching version', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 4n });
    expect(parser.read(token(v4))).toEqual({ bytes: bytesOf(v4) });
  });

  it('rejects a mismatched version as a validation error', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 1n });
    expect(() => parser.read(token(v4))).toThrow(TsonAtomValidationError);
  });

  it('says which version the UUID has and which was expected', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 1n });
    expect(validationRefusal(parser, v4)).toEqual({
      message: `'${v4}' is version 4, expected version 1`,
      expected: 'version 1',
    });
  });

  it('a malformed UUID is a parse error whatever the version', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 4n });
    expect(() => parser.read(token('1-2-3-4-5'))).toThrow(TsonAtomParseError);
  });

  it('both ends of the version field are admitted', () => {
    const lowest = '00000000-0000-0000-8000-000000000000';
    const highest = '00000000-0000-f000-8000-000000000000';
    expect([
      createUuidParser('uuid', { kind: 'uuid_type', version: 0n }).read(token(lowest)),
      createUuidParser('uuid', { kind: 'uuid_type', version: 15n }).read(token(highest)),
    ]).toEqual([{ bytes: bytesOf(lowest) }, { bytes: bytesOf(highest) }]);
  });
});

describe('§5.5 !uuid -- version admits only the variant in which a UUID has a version', () => {
  // The fourth group's first digit is 1: the variant is not RFC 9562's, though the digit where a
  // version is held reads 4.
  const ncs = '9f1c8e2a-4b7d-4e6f-1a3b-2c5d8e7f1a09';

  it('a UUID of another variant has no version and is refused in those words', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 4n });
    expect(validationRefusal(parser, ncs)).toEqual({
      message: `'${ncs}' is not of RFC 9562's variant and has no version, expected version 4`,
      expected: 'version 4',
    });
  });

  it('admits every variant digit of RFC 9562 and no other', () => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: 4n });
    const admitted = Array.from('0123456789abcdef').filter((variant) => {
      const text = `9f1c8e2a-4b7d-4e6f-${variant}a3b-2c5d8e7f1a09`;
      return validationRefusal(parser, text) === undefined;
    });
    expect(admitted).toEqual(['8', '9', 'a', 'b']);
  });

  it('the nil and max UUIDs have no version under any facet', () => {
    const nil = '00000000-0000-0000-0000-000000000000';
    const max = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
    expect([
      validationRefusal(createUuidParser('uuid', { kind: 'uuid_type', version: 0n }), nil)?.message,
      validationRefusal(createUuidParser('uuid', { kind: 'uuid_type', version: 15n }), max)
        ?.message,
    ]).toEqual([
      `'${nil}' is not of RFC 9562's variant and has no version, expected version 0`,
      `'${max}' is not of RFC 9562's variant and has no version, expected version 15`,
    ]);
  });

  it('with no version every variant is admitted, the nil and max UUIDs among them', () => {
    const parser = createUuidParser('uuid', UNCONSTRAINED);
    const texts = [
      ncs,
      '00000000-0000-0000-0000-000000000000',
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      '9f1c8e2a-4b7d-4e6f-ca3b-2c5d8e7f1a09',
    ];
    expect(texts.map((text) => parser.read(token(text)))).toEqual(
      texts.map((text) => ({ bytes: bytesOf(text) })),
    );
  });
});

describe('§5.5 !uuid -- a version no UUID can have admits no value', () => {
  // The field is four bits. Such an instance is built, and refuses every UUID it reads.
  const versions = [16n, 99n, 2n ** 64n];

  it.each(versions)('version %d refuses a UUID of the RFC variant by its own version', (wrong) => {
    const v4 = '9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a09';
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: wrong });
    expect(validationRefusal(parser, v4)).toEqual({
      message: `'${v4}' is version 4, expected version ${wrong.toString()}`,
      expected: `version ${wrong.toString()}`,
    });
  });

  it.each(versions)('version %d refuses a UUID of another variant as having none', (wrong) => {
    const nil = '00000000-0000-0000-0000-000000000000';
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: wrong });
    expect(validationRefusal(parser, nil)).toEqual({
      message: `'${nil}' is not of RFC 9562's variant and has no version, expected version ${wrong.toString()}`,
      expected: `version ${wrong.toString()}`,
    });
  });

  it.each(versions)('version %d still refuses a malformed UUID as a parse error', (wrong) => {
    const parser = createUuidParser('uuid', { kind: 'uuid_type', version: wrong });
    expect(() => parser.read(token('not-a-uuid'))).toThrow(TsonAtomParseError);
  });
});

describe('§5.5 !uuid -- write', () => {
  it('round trips through read, always in canonical lowercase form', () => {
    const parser = createUuidParser('uuid', UNCONSTRAINED);
    const canonical = '9f1c8e2a-4b7d-4e6f-9a3b-2c5d8e7f1a09';
    expect(parser.write(parser.read(token(canonical.toUpperCase())))).toBe(canonical);
  });

  it('refuses a host value whose bytes are not 16', () => {
    const parser = createUuidParser('uuid', UNCONSTRAINED);
    expect(() => parser.write({ bytes: new Uint8Array(15) })).toThrow(
      new RangeError('expected 16 octets, found 15'),
    );
  });
});
