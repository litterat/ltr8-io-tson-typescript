import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Library from '../../src/internet/index.js';

/**
 * A runtime whose Unicode data is older than the tables. The identifier library is what answers
 * the runtime's version, and answers an older one as its least, not carried, so it is stood in
 * for, as `normalize` is, and the library is loaded afresh on each.
 */
beforeEach(() => {
  vi.resetModules();
});

/** The character properties a regular expression reads are the older ones. */
async function olderProperties(): Promise<typeof Library> {
  vi.doMock(import('@ltr8/unicode-identifier'), async (original) => ({
    ...(await original()),
    hostUnicodeVersion: () => ({ version: '16.0', carried: false }),
  }));
  return import('../../src/internet/index.js');
}

/** `normalize` alone is the older one, and leaves Unicode 16.0's new letters as they are. */
async function olderNormalize(): Promise<typeof Library> {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its string below
  const host = String.prototype.normalize;
  vi.spyOn(String.prototype, 'normalize').mockImplementation(function (this: string, form) {
    return this.includes('\u{105D2}') ? this : host.call(this, form);
  });
  return import('../../src/internet/index.js');
}

const OLDER_HOSTS = [
  ['properties', olderProperties],
  ['normalize', olderNormalize],
] as const;

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('@ltr8/unicode-identifier');
  vi.resetModules();
});

const OLDER = /^this host's Unicode data is older than Unicode 16\.0/u;
const NAMES = [
  'b\u00FCcher.example',
  'xn--bcher-kva.example',
  'a.\u4F8B',
  // Not in Normalization Form C, which an older `normalize` does not see.
  '\u{105D2}\u0307.example',
];

describe.each(OLDER_HOSTS)('a runtime older than the tables by its %s', (_, load) => {
  it.each(NAMES)('judges no label beyond ASCII, and throws from every read of %s', async (name) => {
    const library = await load();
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

  it('reads an ASCII name as any runtime does', async () => {
    const library = await load();
    expect(library.parseHostName('a.Example')).toBe('a.example');
    expect(library.parseHostPort('a.example:80')).toBe('a.example:80');
    expect(library.hostNameRefusal('a..b')).toMatchObject({ reason: 'EMPTY_LABEL', index: 2 });
  });
});
