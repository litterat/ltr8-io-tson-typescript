import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Library from '../../src/internet/index.js';

/**
 * A runtime whose Unicode data is older than the tables. The identifier library is what answers
 * the runtime's version, and answers an older one as its least, not carried, so it is stood in for, and the library is loaded afresh on it.
 */
let library: typeof Library;

beforeEach(async () => {
  vi.resetModules();
  vi.doMock(import('@ltr8/unicode-identifier'), async (original) => ({
    ...(await original()),
    hostUnicodeVersion: () => ({ version: '16.0', carried: false }),
  }));
  library = await import('../../src/internet/index.js');
});

afterEach(() => {
  vi.doUnmock('@ltr8/unicode-identifier');
  vi.resetModules();
});

const OLDER = /^this host's Unicode data is older than Unicode 16\.0/u;
const NAMES = ['bücher.example', 'xn--bcher-kva.example', 'a.例'];

describe('a runtime older than the tables', () => {
  it.each(NAMES)('judges no label beyond ASCII, and throws from every read of %s', (name) => {
    const reads: readonly (readonly [string, (text: string) => unknown])[] = [
      [name, library.parseHostName],
      [name, library.tryParseHostName],
      [name, library.isValidHostName],
      [name, library.hostNameRefusal],
      [name, library.parseHost],
      [name, library.tryParseHost],
      [name, library.isValidHost],
      [name, library.hostRefusal],
      [`${name}:80`, library.parseHostPort],
      [`${name}:80`, library.tryParseHostPort],
      [`${name}:80`, library.isValidHostPort],
      [`${name}:80`, library.hostPortRefusal],
      ...(['parse', 'tryParse', 'isValid', 'refusal'] as const).flatMap((read) => [
        [name, library.hostNameParser()[read]] as const,
        [`${name}:80`, library.hostPortParser()[read]] as const,
        [`a@${name}`, library.mailboxParser({ allowInternationalized: true })[read]] as const,
      ]),
    ];
    for (const [text, read] of reads) {
      expect(() => read(text)).toThrow(OLDER);
    }
  });

  it('reads an ASCII name as any runtime does', () => {
    expect(library.parseHostName('a.Example')).toBe('a.example');
    expect(library.parseHostPort('a.example:80')).toBe('a.example:80');
    expect(library.hostNameRefusal('a..b')).toMatchObject({ reason: 'EMPTY_LABEL', index: 2 });
  });
});
