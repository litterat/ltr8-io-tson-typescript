/**
 * A text longer than the library reading its atom takes, or past one of the library's limits, is
 * refused under [TSON-DATA] §9.1 and never judged: another processor may read it. Each atom keeps
 * its library's default length, which no schema moves, and the reader that handed the atom its
 * token states where it was.
 */

import { describe, expect, it } from 'vitest';

import { createBinaryParser } from '../src/atom/numeric/binary.js';
import { createEmailParser } from '../src/atom/network/email.js';
import { createMediaTypeParser } from '../src/atom/network/mediaType.js';
import { createDurationParser } from '../src/atom/temporal/duration.js';
import { createPeriodParser } from '../src/atom/temporal/period.js';
import { createIdentifierParser } from '../src/atom/text/identifier.js';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonLimitRefusedError,
} from '../src/core/errors.js';
import { readTree } from '../src/facade/tree.js';
import { readIdentity } from '../src/link/identity.js';
import type { EmailType, IdentifierType } from '../src/schema/meta/atoms-text.js';

const encode = (text: string) => new TextEncoder().encode(text);
const token = (text: string) => ({ text, form: 'single-line' as const });

function refused(read: () => unknown, limit: string): TsonLimitRefusedError {
  try {
    read();
  } catch (error) {
    expect(error).toBeInstanceOf(TsonLimitRefusedError);
    const refusal = error as TsonLimitRefusedError;
    expect(refusal.limit).toBe(limit);
    return refusal;
  }
  return expect.unreachable('the text was read');
}

describe('a reference', () => {
  const uri = (length: number) => `https://e.x/${'a'.repeat(length - 'https://e.x/'.length)}`;

  it('is read to 8,192 code points, and refused past them where the token is', () => {
    expect(() => readTree(encode(`!uri "${uri(8192)}"`))).not.toThrow();
    const refusal = refused(
      () => readTree(encode(`!uri "${uri(8193)}"`)),
      'library:internet.MAX_LENGTH',
    );
    expect(refusal.message).toBe(
      // The reference's article rule, by the atom name's first letter.
      'an uri longer than this processor reads (8192 code points); the document is not being ' +
        'judged (§9.1) at 1:6',
    );
    expect(refusal.position).toMatchObject({ line: 1, column: 6 });
  });

  it('is refused past them as an identity, and as a directive argument, where it is', () => {
    expect(() => readIdentity(uri(8192))).not.toThrow();
    expect(refused(() => readIdentity(uri(8193)), 'library:internet.MAX_LENGTH').message).toBe(
      'an identity longer than this processor reads (8192 code points); the document is not ' +
        'being judged (§9.1)',
    );
    const directive = refused(
      () => readTree(encode(`!!id:"${uri(8193)}"\n1`)),
      'library:internet.MAX_LENGTH',
    );
    expect(directive.position).toMatchObject({ line: 1, column: 6 });
  });
});

describe('a media type', () => {
  it('is judged by its form to 1,024 code points, and refused past them', () => {
    const atom = createMediaTypeParser('media_type');
    expect(() => atom.read(token(`text/${'a'.repeat(1019)}`))).toThrow(TsonAtomParseError);
    expect(
      refused(() => atom.read(token(`text/${'a'.repeat(1020)}`)), 'library:http.MAX_LENGTH')
        .message,
    ).toBe(
      'a media_type longer than this processor reads (1024 code points); the document is not ' +
        'being judged (§9.1)',
    );
  });
});

describe('an email address', () => {
  const EMAIL: EmailType = {
    kind: 'email_type',
    spec: 'https://www.rfc-editor.org/rfc/rfc5322',
    normalization: 'NONE',
  };

  it('is read to 1,024 code points, and refused past them', () => {
    const atom = createEmailParser('email', EMAIL);
    const address = (length: number) => `a@${'b'.repeat(length - 2)}`;
    expect(atom.read(token(address(1024)))).toBe(address(1024));
    expect(
      refused(() => atom.read(token(address(1025))), 'library:internet.MAX_LENGTH').message,
    ).toBe(
      'an email longer than this processor reads (1024 code points); the document is not being ' +
        'judged (§9.1)',
    );
  });
});

describe('a span', () => {
  it('is read to 64 code points, and refused past them', () => {
    const duration = createDurationParser('duration', { kind: 'duration_type' });
    const seconds = (length: number) => `PT${'0'.repeat(length - 4)}1S`;
    expect(() => duration.read(token(seconds(64)))).not.toThrow();
    expect(
      refused(() => duration.read(token(seconds(65))), 'library:datetime.MAX_LENGTH').message,
    ).toBe(
      'a duration longer than this processor reads (64 code points); the document is not being ' +
        'judged (§9.1)',
    );
    const period = createPeriodParser('period', { kind: 'period_type' });
    refused(() => period.read(token(`P${'0'.repeat(63)}1M`)), 'library:datetime.MAX_LENGTH');
  });
});

describe('bytes', () => {
  // 5,592,406 groups of four characters decode to 16,777,218 octets.
  const past = 'AAAA'.repeat(5_592_406);

  it('are refused past 16 MiB where no facet bounds them, and judged by a facet that does', () => {
    const bytes = createBinaryParser('bytes', { kind: 'bytes_type', encoding: 'BASE64' });
    expect(refused(() => bytes.read(token(past)), 'library:bytes.MAX_LENGTH').message).toBe(
      'a bytes longer than this processor reads (16777216 bytes); the document is not being ' +
        'judged (§9.1)',
    );
    const bounded = createBinaryParser('bytes', {
      kind: 'bytes_type',
      encoding: 'BASE64',
      maxLength: 16_777_216n,
    });
    expect(() => bounded.read(token(past))).toThrow(TsonAtomValidationError);
  });
});

describe('an identifier', () => {
  const IDENTIFIER: IdentifierType = {
    kind: 'identifier_type',
    spec: 'https://www.unicode.org/reports/tr31/',
    normalization: 'NFC',
    start: 'XID',
    continue: 'XID',
    continueAdd: '-',
  };
  const atom = createIdentifierParser('slug', IDENTIFIER);

  it('is read to 30 marks in a row as written, and refused at 31', () => {
    expect(atom.read(token(`a${'́'.repeat(30)}`))).toBeDefined();
    expect(
      refused(
        () => atom.read(token(`a${'́'.repeat(31)}`)),
        'library:unicode-identifier.MARKS_IN_A_ROW',
      ).message,
    ).toBe(
      'an identifier past what this processor reads (at most 30 marks in a row); the document ' +
        'is not being judged (§9.1)',
    );
  });

  it('is refused past 8,192 code points as written, and past 2,048 once normalized', () => {
    refused(() => atom.read(token('a'.repeat(8193))), 'library:unicode-identifier.INPUT_LENGTH');
    expect(atom.read(token('a'.repeat(2048)))).toHaveLength(2048);
    expect(
      refused(() => atom.read(token('a'.repeat(2049))), 'library:unicode-identifier.MAX_LENGTH')
        .message,
    ).toBe(
      'an identifier longer than this processor reads (2048 code points once normalized); the ' +
        'document is not being judged (§9.1)',
    );
  });

  it('words a name outside the profile as before', () => {
    expect(() => atom.read(token('1a'))).toThrow(TsonAtomParseError);
  });
});
