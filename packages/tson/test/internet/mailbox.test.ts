import { describe, expect, it } from 'vitest';
import {
  isValidHostName,
  isValidMailbox,
  mailboxDomain,
  mailboxLocalPart,
  MailboxSyntaxError,
  parseMailbox,
  tryParseMailbox,
  type MailboxSyntaxReason,
} from '../../src/internet/index.js';

type Refusal = readonly [string, MailboxSyntaxReason, number];

function refusal(text: string): MailboxSyntaxError {
  try {
    parseMailbox(text);
  } catch (error) {
    if (error instanceof MailboxSyntaxError) return error;
    throw error;
  }
  throw new Error(`accepted ${text}`);
}

describe('a mailbox (RFC 5322 addr-spec as dot-atom-text)', () => {
  const refused: readonly Refusal[] = [
    ['', 'MISSING_AT', 0],
    ['ada', 'MISSING_AT', 3],
    ['ada.', 'MISSING_AT', 4],
    ['a.b.c', 'MISSING_AT', 5],
    ['a@b@c', 'SECOND_AT', 3],
    ['a@@b', 'SECOND_AT', 2],
    ['a@b@', 'SECOND_AT', 3],
    ['@', 'EMPTY_LOCAL_PART', 0],
    ['@example.com', 'EMPTY_LOCAL_PART', 0],
    ['@@', 'EMPTY_LOCAL_PART', 0],
    ['a@', 'EMPTY_DOMAIN', 2],
    ['a.b@', 'EMPTY_DOMAIN', 4],
    ['.', 'EMPTY_ATOM', 0],
    ['.a@b', 'EMPTY_ATOM', 0],
    ['a..b@c', 'EMPTY_ATOM', 2],
    ['a.@b', 'EMPTY_ATOM', 2],
    ['a@.b', 'EMPTY_ATOM', 2],
    ['a@b..c', 'EMPTY_ATOM', 4],
    ['a@b.', 'EMPTY_ATOM', 4],
    ['a@b.c.', 'EMPTY_ATOM', 6],
    ['a b@c', 'CHARACTER', 1],
    ['"a b"@example.com', 'CHARACTER', 0],
    ['a@[192.0.2.1]', 'CHARACTER', 2],
    ['a(note)@b', 'CHARACTER', 1],
    ['a@b\n', 'CHARACTER', 3],
    ['jörg@example.com', 'CHARACTER', 1],
    ['a😀@b', 'CHARACTER', 1],
    ['a@b\uDE00', 'CHARACTER', 3],
    // A fullwidth commercial at is no at-sign.
    ['a＠b', 'CHARACTER', 1],
    // The first fault from the left is the one reported.
    ['.a@@b', 'EMPTY_ATOM', 0],
    ['a b@@', 'CHARACTER', 1],
    ['a@b@.c ', 'SECOND_AT', 3],
    ['a.@', 'EMPTY_ATOM', 2],
    ['a@b. ', 'CHARACTER', 4],
  ];

  it.each(refused)('%j is refused as %s at %i', (text, reason, index) => {
    const thrown = refusal(text);
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(isValidMailbox(text)).toBe(false);
    expect(tryParseMailbox(text)).toBeUndefined();
  });

  it.each([
    'ada@example.com',
    'x@y',
    "a!#$%&'*+/=?^_`{|}~-@a!#$%&'*+/=?^_`{|}~-",
    'a.b.c@d.e.f',
    'UPPER@EXAMPLE.COM',
  ])('the three forms agree on %s', (text) => {
    expect(parseMailbox(text)).toBe(text);
    expect(tryParseMailbox(text)).toBe(text);
    expect(isValidMailbox(text)).toBe(true);
    expect(isValidMailbox(` ${text} `)).toBe(false);
  });

  it('is its text as written', () => {
    const mailbox = parseMailbox('Ada.Lovelace+notes@Example.COM');
    expect(mailbox).toBe('Ada.Lovelace+notes@Example.COM');
    expect(mailboxLocalPart(mailbox)).toBe('Ada.Lovelace+notes');
    expect(mailboxDomain(mailbox)).toBe('Example.COM');
  });

  it('two are the same exactly when their texts are', () => {
    const mailbox = parseMailbox('ada@example.com');
    expect(parseMailbox('ada@example.com')).toBe(mailbox);
    expect(parseMailbox('Ada@example.com')).not.toBe(mailbox);
    expect(parseMailbox('ada@Example.com')).not.toBe(mailbox);
    expect(parseMailbox('ada@example.com.au')).not.toBe(mailbox);
  });

  it('refuses what is not a string, and answers undefined and false for it', () => {
    expect(() => parseMailbox(null as unknown as string)).toThrow(TypeError);
    expect(tryParseMailbox(null as unknown as string)).toBeUndefined();
    expect(isValidMailbox(undefined as unknown as string)).toBe(false);
  });

  it('a refusal names the fault, the index and the text', () => {
    expect(refusal('a..b@c').message).toBe(
      'not a mailbox: expected an atom at index 2 in "a..b@c"',
    );
  });

  it('reads a domain that is no host name, and applies no length', () => {
    for (const read of [
      'a@-example.com',
      'a@example-.com',
      'a@_dmarc.example.com',
      'a@ex!ample.com',
      'a@#.com',
      `${'a'.repeat(65)}@example.com`,
      `a@${'b'.repeat(253)}.cd`,
      `${'a'.repeat(64)}@${'b'.repeat(186)}.com`,
      'a@localhost',
      'a@192.0.2.1',
      `a@${'b'.repeat(64)}.com`,
    ]) {
      expect(isValidMailbox(read), read).toBe(true);
    }
    for (const domain of [
      '-example.com',
      'example-.com',
      '_dmarc.example.com',
      'ex!ample.com',
      '#.com',
      '192.0.2.1',
      `${'b'.repeat(64)}.com`,
    ]) {
      expect(isValidHostName(domain), domain).toBe(false);
    }
  });

  it.each([
    'a@[192.0.2.1]',
    'a@[IPv6:2001:db8::1]',
    '"a b"@example.com',
    '"a\\"b"@example.com',
    'a(note)@example.com',
    'a@example.com (note)',
    'a@example.com ',
    'a. b@example.com',
    '"a".b@example.com',
    'a@example .com',
    'jörg@example.com',
    '用户@example.com',
    'a@bücher.example',
  ])('%s is a form it does not read', (text) => {
    expect(isValidMailbox(text)).toBe(false);
  });
});
