import { describe, expect, it } from 'vitest';
import { newlyAssignedRanges } from '../../src/unicode/version-tables.js';
import { detectUnicodeVersion, hostUnicodeVersion } from '../../src/unicode/host-version.js';
import {
  UNICODE_VERSIONS,
  unicodeLatest,
  unicodeOf,
  unicodeRuntime,
  type UnicodeVersion,
} from '../../src/unicode/version.js';

// A Unicode version is the two UTS #39 tables that change for characters that already existed.
// Each case below names a code point whose answer differs between two carried versions, read off
// the data files: a table that answered every version alike would pass none of them.

/** Character data that is exactly `version`: it assigns what that version and each before it newly assign. */
function dataOf(version: UnicodeVersion | 'older'): (codePoint: number) => boolean {
  const assigned = new Set<number>();
  for (const carried of UNICODE_VERSIONS) {
    if (version === 'older') break;
    const ranges = newlyAssignedRanges(carried);
    for (let i = 0; i + 1 < ranges.length; i += 2) {
      for (let cp = ranges[i] ?? 0; cp <= (ranges[i + 1] ?? 0); cp++) assigned.add(cp);
    }
    if (carried === version) break;
  }
  return (codePoint) => assigned.has(codePoint);
}

describe('the versions carried', () => {
  it('are 16.0, 17.0 and 18.0, oldest first', () => {
    expect(UNICODE_VERSIONS).toEqual(['16.0', '17.0', '18.0']);
  });

  it('gives one object a version, which states it', () => {
    for (const version of UNICODE_VERSIONS) {
      expect(unicodeOf(version)).toBe(unicodeOf(version));
      expect(unicodeOf(version).version).toBe(version);
    }
    expect(unicodeOf('16.0')).not.toBe(unicodeOf('17.0'));
  });

  it('takes the newest for the latest', () => {
    expect(unicodeLatest()).toBe(unicodeOf('18.0'));
  });
});

describe('Identifier_Status by version (UTS #39 §3.1)', () => {
  it('answers alike where the versions agree', () => {
    for (const version of UNICODE_VERSIONS) {
      const { isIdentifierAllowed } = unicodeOf(version);
      expect(isIdentifierAllowed(0x61), version).toBe(true); // a
      expect(isIdentifierAllowed(0x430), version).toBe(true); // Cyrillic a
      expect(isIdentifierAllowed(0x24), version).toBe(false); // $
      expect(isIdentifierAllowed(0x200c), version).toBe(false); // ZWNJ
      expect(isIdentifierAllowed(-1), version).toBe(false);
      expect(isIdentifierAllowed(0x110000), version).toBe(false);
    }
  });

  it('restricts U+0114 from 17.0', () => {
    expect(unicodeOf('16.0').isIdentifierAllowed(0x114)).toBe(true);
    expect(unicodeOf('17.0').isIdentifierAllowed(0x114)).toBe(false);
    expect(unicodeOf('18.0').isIdentifierAllowed(0x114)).toBe(false);
  });

  it('allows U+0181 from 17.0', () => {
    expect(unicodeOf('16.0').isIdentifierAllowed(0x181)).toBe(false);
    expect(unicodeOf('17.0').isIdentifierAllowed(0x181)).toBe(true);
    expect(unicodeOf('18.0').isIdentifierAllowed(0x181)).toBe(true);
  });

  it('allows U+11B0A at 18.0 alone', () => {
    expect(unicodeOf('16.0').isIdentifierAllowed(0x11b0a)).toBe(false);
    expect(unicodeOf('17.0').isIdentifierAllowed(0x11b0a)).toBe(false);
    expect(unicodeOf('18.0').isIdentifierAllowed(0x11b0a)).toBe(true);
  });
});

describe('the confusables map by version (UTS #39 §4)', () => {
  it('maps the Cyrillic homograph at every version', () => {
    for (const version of UNICODE_VERSIONS) {
      const unicode = unicodeOf(version);
      expect(unicode.confusable('admin', '\u0430dmin'), version).toBe(true);
      expect(unicode.confusable('admin', 'admin'), version).toBe(false);
      expect(unicode.confusable('admin', 'admit'), version).toBe(false);
    }
  });

  it('gains a mapping for U+0945 at 17.0', () => {
    expect(unicodeOf('16.0').skeleton('\u0945')).toBe('\u0945');
    expect(unicodeOf('17.0').skeleton('\u0945')).toBe('\u0306');
    expect(unicodeOf('18.0').skeleton('\u0945')).toBe('\u0306');
  });

  it('changes the mapping of U+0192 at 17.0, so that it reads as f from then', () => {
    expect(unicodeOf('16.0').skeleton('\u0192')).toBe('f\u0326');
    expect(unicodeOf('16.0').confusable('\u0192', 'f')).toBe(false);
    expect(unicodeOf('17.0').confusable('\u0192', 'f')).toBe(true);
    expect(unicodeOf('18.0').confusable('\u0192', 'f')).toBe(true);
  });

  it('changes the mapping of U+064B at 18.0', () => {
    expect(unicodeOf('16.0').skeleton('\u064b')).toBe('\u030b');
    expect(unicodeOf('17.0').skeleton('\u064b')).toBe('\u030b');
    expect(unicodeOf('18.0').skeleton('\u064b')).toBe('\u0301\u0301');
  });

  it('holds as many mappings as its data file', () => {
    // Read through the skeleton: a source maps to something other than itself.
    const count = (version: UnicodeVersion): number => {
      const { skeleton } = unicodeOf(version);
      let mapped = 0;
      for (const cp of [0x430, 0x945, 0x192, 0x64b, 0x30b, 0x7a6]) {
        const text = String.fromCodePoint(cp).normalize('NFD');
        if (skeleton(text) !== text) mapped++;
      }
      return mapped;
    };
    expect(count('16.0')).toBe(3); // U+0430, U+0192, U+064B
    expect(count('17.0')).toBe(4); // and U+0945
    expect(count('18.0')).toBe(6); // and U+030B, U+07A6
  });
});

describe('a scope of names', () => {
  it('reports the earlier name a new one reads alike with', () => {
    const scope = unicodeOf('16.0').confusableScope();
    expect(scope.add('payment')).toBeUndefined();
    expect(scope.add('order')).toBeUndefined();
    expect(scope.add('payrnent')).toEqual({ first: 'payment', second: 'payrnent' });
  });

  it('takes a repeat for a duplicate, which is no collision', () => {
    const scope = unicodeOf('16.0').confusableScope();
    expect(scope.add('total')).toBeUndefined();
    expect(scope.add('total')).toBeUndefined();
  });

  it('finds the first collision of a set, the earlier name first', () => {
    const { firstCollision } = unicodeOf('16.0');
    expect(firstCollision(['order', 'payment', 'payrnent'])).toEqual({
      first: 'payment',
      second: 'payrnent',
    });
    expect(firstCollision(['order', 'payment', 'order'])).toBeUndefined();
    expect(firstCollision([])).toBeUndefined();
  });

  it('judges by the version of the object asked', () => {
    expect(unicodeOf('16.0').firstCollision(['f', '\u0192'])).toBeUndefined();
    expect(unicodeOf('17.0').firstCollision(['f', '\u0192'])).toEqual({
      first: 'f',
      second: '\u0192',
    });
  });
});

describe('the version of character data, told by what each version newly assigns', () => {
  it('is the version whose newly assigned code points the data assigns', () => {
    for (const version of UNICODE_VERSIONS) {
      expect(detectUnicodeVersion(dataOf(version))).toEqual({ version, carried: true });
    }
  });

  it('is the oldest carried, and marked as not carried, for data older than every version', () => {
    expect(detectUnicodeVersion(dataOf('older'))).toEqual({ version: '16.0', carried: false });
  });

  it('is not moved by one character of a later version', () => {
    const data = dataOf('16.0');
    const later = newlyAssignedRanges('17.0')[0] ?? 0;
    expect(data(later)).toBe(false);
    expect(detectUnicodeVersion((cp) => cp === later || data(cp))).toEqual({
      version: '16.0',
      carried: true,
    });
  });

  it('is the newest carried for data that assigns more than every version', () => {
    expect(detectUnicodeVersion(() => true)).toEqual({ version: '18.0', carried: true });
  });

  it('newly assigns something at each version, and no code point twice', () => {
    const seen = new Set<number>();
    for (const version of UNICODE_VERSIONS) {
      const ranges = newlyAssignedRanges(version);
      expect(ranges.length).toBeGreaterThan(0);
      for (let i = 0; i + 1 < ranges.length; i += 2) {
        for (let cp = ranges[i] ?? 0; cp <= (ranges[i + 1] ?? 0); cp++) {
          expect(seen.has(cp), `U+${cp.toString(16)} at ${version}`).toBe(false);
          seen.add(cp);
        }
      }
    }
  });
});

describe('the host', () => {
  it('is detected once, and is the version Node states where Node carries one of them', () => {
    const detected = hostUnicodeVersion();
    expect(hostUnicodeVersion()).toBe(detected);
    expect(unicodeRuntime()).toBe(unicodeOf(detected.version));

    const stated = UNICODE_VERSIONS.find((version) => version === process.versions.unicode);
    if (stated !== undefined) expect(detected).toEqual({ version: stated, carried: true });
  });
});
