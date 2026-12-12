import { describe, expect, it } from 'vitest';
import {
  hostKind,
  hostNameAscii,
  hostNameParser,
  hostNameRefusal,
  hostPortHost,
  hostPortRefusal,
  hostRefusal,
  isValidHost,
  isValidHostName,
  isValidHostPort,
  mailboxParser,
  parseHost,
  parseHostName,
  parseHostPort,
  tryParseHost,
  tryParseHostName,
  tryParseHostPort,
  type HostSyntaxReason,
} from '../../src/internet/index.js';

/**
 * RFC 5891 section 4.2.3.1 keeps `--` out of a U-label's third and fourth characters, and
 * U+20BB7 is one character in two UTF-16 units.
 */
const HAN = '\u{20BB7}';

/** A name refused, with its reason and the index in UTF-16 units. */
const REFUSED: readonly (readonly [string, HostSyntaxReason, number])[] = [
  [`${HAN}a--b.example`, 'RESERVED_HYPHENS', 3],
  ['xn--a--b-zy06c.example', 'RESERVED_HYPHENS', 0],
  [`${HAN}---`, 'RESERVED_HYPHENS', 3],
  [`${HAN}--`, 'LABEL_HYPHEN', 3],
  [`a${HAN}--b.example`, 'RESERVED_HYPHENS', 3],
  [`${HAN}${HAN}--a.example`, 'RESERVED_HYPHENS', 4],
  [`x.${HAN}a--b`, 'RESERVED_HYPHENS', 5],
  ['例a--b.example', 'RESERVED_HYPHENS', 2],
  ['例--', 'LABEL_HYPHEN', 2],
  ['ab--c.example', 'RESERVED_HYPHENS', 2],
];

/** A name read, with its A-label form. */
const READ: readonly (readonly [string, string])[] = [
  [`${HAN}--a.example`, 'xn----a-1m15b.example'],
  ['xn----a-1m15b.example', 'xn----a-1m15b.example'],
  ['例--a.example', 'xn----a-uc0e.example'],
  ['a--b.example', 'a--b.example'],
];

const MAILBOX = mailboxParser({ allowInternationalized: true });

describe("a label's hyphens for its third and fourth characters", () => {
  it.each(REFUSED)('are refused of a name and of a host, %j: %s at %i', (text, reason, index) => {
    expect(hostNameRefusal(text)).toMatchObject({ reason, index });
    expect(hostNameParser().refusal(text)).toMatchObject({ reason, index });
    expect(hostRefusal(text)).toMatchObject({ reason, index });
    expect(() => parseHostName(text)).toThrow(expect.objectContaining({ reason, index }) as Error);
    expect(() => parseHost(text)).toThrow(expect.objectContaining({ reason, index }) as Error);
    expect(tryParseHostName(text)).toBeUndefined();
    expect(tryParseHost(text)).toBeUndefined();
    expect(isValidHostName(text)).toBe(false);
    expect(isValidHost(text)).toBe(false);
  });

  it.each(REFUSED)('are refused beside a port and in a mailbox, %j', (text, reason, index) => {
    const cause = { reason, index };
    expect(hostPortRefusal(`${text}:80`)).toMatchObject({ reason: 'HOST', index, cause });
    expect(tryParseHostPort(`${text}:80`)).toBeUndefined();
    expect(isValidHostPort(`${text}:80`)).toBe(false);
    expect(MAILBOX.refusal(`a@${text}`)).toMatchObject({
      reason: 'DOMAIN',
      index: index + 2,
      cause,
    });
    expect(MAILBOX.isValid(`a@${text}`)).toBe(false);
  });

  it.each(READ)('are no others, so %j is read by every format', (text, ascii) => {
    const name = parseHostName(text);
    expect(hostNameAscii(name)).toBe(ascii);
    expect(parseHostName(ascii)).toBe(name);
    expect(parseHost(text)).toBe(name);
    expect(hostKind(parseHost(text))).toBe('HOST_NAME');
    expect(hostPortHost(parseHostPort(`${text}:80`))).toBe(name);
    expect(MAILBOX.parse(`a@${text}`)).toBe(`a@${text}`);
  });
});
