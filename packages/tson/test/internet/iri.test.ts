import { describe, expect, it } from 'vitest';
import {
  iriComponents,
  IriSyntaxError,
  isRelativeIri,
  isUcschar,
  isValidIri,
  isValidUri,
  parseIri,
  parseUri,
  tryParseIri,
  tryParseUri,
  type IriGrammar,
  type IriSyntaxReason,
} from '../../src/internet/index.js';

function parts(text: string, grammar: IriGrammar = 'URI') {
  return iriComponents(grammar === 'URI' ? parseUri(text) : parseIri(text));
}

function refusal(text: string, grammar: IriGrammar = 'URI'): IriSyntaxError {
  try {
    if (grammar === 'URI') parseUri(text);
    else parseIri(text);
  } catch (error) {
    if (error instanceof IriSyntaxError) return error;
    throw error;
  }
  throw new Error(`accepted ${text}`);
}

describe('a URI reference (RFC 3986)', () => {
  it.each([
    'ftp://ftp.is.co.za/rfc/rfc1808.txt',
    'http://www.ietf.org/rfc/rfc2396.txt',
    'ldap://[2001:db8::7]/c=GB?objectClass?one',
    'mailto:John.Doe@example.com',
    'news:comp.infosystems.www.servers.unix',
    'tel:+1-816-555-1212',
    'telnet://192.0.2.16:80/',
    'urn:oasis:names:specification:docbook:dtd:xml:4.1.2',
    'foo://example.com:8042/over/there?name=ferret#nose',
  ])("RFC 3986's example %s is a reference, and is its text", (example) => {
    expect(parseUri(example)).toBe(example);
    expect(tryParseUri(example)).toBe(example);
    expect(isValidUri(example)).toBe(true);
    expect(parseIri(example)).toBe(example);
  });

  it('splits into its components', () => {
    expect(parts('foo://example.com:8042/over/there?name=ferret#nose')).toEqual({
      scheme: 'foo',
      authority: { host: { kind: 'REG_NAME', text: 'example.com' }, port: '8042' },
      path: '/over/there',
      query: 'name=ferret',
      fragment: 'nose',
    });
  });

  it('gives its components frozen', () => {
    const components = parts('ftp://user:pass@host/');
    expect(Object.isFrozen(components)).toBe(true);
    expect(Object.isFrozen(components.authority)).toBe(true);
    expect(Object.isFrozen(components.authority?.host)).toBe(true);
  });

  it('reads references RFC 2396 refused', () => {
    expect(parts('https://').authority?.host.text).toBe('');
    expect(parts('https://?q=1').query).toBe('q=1');
    expect(parts('a:').path).toBe('');
    expect(parts('http://[v7.abc]/').authority?.host).toEqual({
      kind: 'IP_FUTURE',
      text: 'v7.abc',
    });
    expect(parts('http://[V1.x:y]/').authority?.host.kind).toBe('IP_FUTURE');
    expect(parts('http://a:/').authority?.port).toBe('');
  });

  it('a port is digits only', () => {
    expect(refusal('http://a:b/').reason).toBe('PORT');
    expect(refusal('http://a:%41/').reason).toBe('PORT');
  });

  it('components absent and empty are two things', () => {
    const bare = parts('a:');
    expect('query' in bare).toBe(false);
    expect('fragment' in bare).toBe(false);
    expect('authority' in bare).toBe(false);
    const empty = parts('a:?#');
    expect(empty.query).toBe('');
    expect(empty.fragment).toBe('');
    expect('port' in (parts('http://a/').authority ?? {})).toBe(false);
    expect('userinfo' in (parts('http://a/').authority ?? {})).toBe(false);
  });

  it('reads relative references', () => {
    expect(isRelativeIri(parseUri('/local/orders.tn'))).toBe(true);
    expect(parts('/local/orders.tn').path).toBe('/local/orders.tn');
    expect(parts('//example.com/x').authority?.host.text).toBe('example.com');
    expect(parts('#frag').fragment).toBe('frag');
    expect(parts('').path).toBe('');
    expect(isRelativeIri(parseUri('https://example.com/'))).toBe(false);
    expect(isRelativeIri(parseUri('?a:b'))).toBe(true);
    expect(isRelativeIri(parseUri(''))).toBe(true);
  });

  it("a relative reference's first segment holds no colon", () => {
    expect(refusal('1a:b').reason).toBe('COLON_IN_FIRST_SEGMENT');
    expect(parts('./a:b').path).toBe('./a:b');
  });

  it('userinfo precedes the first at-sign', () => {
    const authority = parts('ftp://user:pass@host/').authority;
    expect(authority?.userinfo).toBe('user:pass');
    expect(authority?.host.text).toBe('host');
  });

  it.each([
    '1:2:3:4:5:6:7:8',
    '::',
    '::1',
    '1::',
    '1:2::7:8',
    '::ffff:192.0.2.1',
    '1:2:3:4:5:6:192.0.2.1',
    '1::192.0.2.1',
    '2001:db8::7',
  ])('[%s] is an IPv6 host', (address) => {
    expect(parts(`http://[${address}]/`).authority?.host).toEqual({ kind: 'IPV6', text: address });
  });

  it.each([
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1::2::3',
    ':1::',
    '1::2:',
    '12345::',
    '1:2:3:4:5:6:7:192.0.2.1',
    '::1.2.3',
    'g::',
  ])('[%s] is no host', (address) => {
    expect(isValidUri(`http://[${address}]/`)).toBe(false);
    expect(refusal(`http://[${address}]/`).reason).toBe('IPV6_ADDRESS');
  });

  it('tries an IP literal, then IPv4, then a registered name', () => {
    expect(parts('http://192.0.2.16/').authority?.host.kind).toBe('IPV4');
    expect(parts('http://192.0.2.256/').authority?.host.kind).toBe('REG_NAME');
    expect(parts('http://01.2.3.4/').authority?.host.kind).toBe('REG_NAME');
    expect(isValidUri('http://[::1/')).toBe(false);
    expect(isValidUri('http://[::1]x/')).toBe(false);
  });

  it('percent-encoding is a triplet', () => {
    expect(parts('http://h/%41%2F').path).toBe('/%41%2F');
    for (const bad of ['http://h/%4', 'http://h/%zz', 'http://h/%', 'http://h/%4?x']) {
      expect(refusal(bad).reason, bad).toBe('PERCENT_ENCODING');
    }
  });

  it.each(['http://h/a b', 'http://h/<x>', 'http://h/a#b#c', 'http://h/a\\b', 'http://h^/'])(
    '%s holds a character outside the grammar',
    (bad) => {
      expect(refusal(bad).reason).toBe('CHARACTER');
      expect(tryParseUri(bad)).toBeUndefined();
    },
  );

  it('two references are the same exactly when their texts are', () => {
    expect(parseIri('http://h/a')).toBe(parseUri('http://h/a'));
    expect(parseUri('HTTP://h/a')).not.toBe(parseUri('http://h/a'));
  });

  it('refuses what is not a string, and answers undefined and false for it', () => {
    expect(() => parseUri(null as unknown as string)).toThrow(TypeError);
    expect(() => parseIri(undefined as unknown as string)).toThrow(TypeError);
    expect(tryParseUri(null as unknown as string)).toBeUndefined();
    expect(tryParseIri(7 as unknown as string)).toBeUndefined();
    expect(isValidUri(undefined as unknown as string)).toBe(false);
    expect(isValidIri({} as unknown as string)).toBe(false);
  });
});

describe('an IRI reference (RFC 3987)', () => {
  it('admits ucschar, and a URI does not', () => {
    const wide = 'https://\u4F8B\u3048.test/\u6CE8\u6587.tn?q=\u00E9#\u00E9';
    const thrown = refusal(wide);
    expect([thrown.reason, thrown.index]).toEqual(['NON_ASCII', 8]);
    const components = parts(wide, 'IRI');
    expect(components.authority?.host).toEqual({ kind: 'REG_NAME', text: '\u4F8B\u3048.test' });
    expect(components.path).toBe('/\u6CE8\u6587.tn');
    expect(isValidIri(wide)).toBe(true);
    expect(tryParseIri(wide)).toBe(wide);
  });

  it('admits private use only in the query', () => {
    expect(parts('http://h/?\uE000', 'IRI').query).toBe('\uE000');
    expect(refusal('http://h/\uE000', 'IRI').reason).toBe('PRIVATE_USE');
    expect(refusal('http://h/#\uE000', 'IRI').reason).toBe('PRIVATE_USE');
    expect(refusal('http://h/\uFFFE', 'IRI').reason).toBe('NOT_UCSCHAR');
    expect(parts('http://h/\uD83D\uDE00', 'IRI').path).toBe('/\uD83D\uDE00');
  });

  it('an IP literal stays US-ASCII', () => {
    expect(isValidIri('http://[v1.\u00E9]/')).toBe(false);
  });

  it('says which code points are ucschar', () => {
    for (const yes of [0xa0, 0xd7ff, 0xf900, 0xfdcf, 0xfdf0, 0xffef, 0x10000, 0x1fffd, 0xe1000]) {
      expect(isUcschar(yes), yes.toString(16)).toBe(true);
    }
    for (const no of [0x61, 0x9f, 0xd800, 0xe000, 0xfdd0, 0xfffe, 0x1fffe, 0xe0000, 0xf0000]) {
      expect(isUcschar(no), no.toString(16)).toBe(false);
    }
  });
});

describe('a reference refused', () => {
  const refusals: readonly (readonly [IriGrammar, string, IriSyntaxReason, number])[] = [
    ['URI', 'a b\u00E9', 'NON_ASCII', 3],
    ['URI', 'a\u00E9:x', 'NON_ASCII', 1],
    ['URI', 'http://[::1/\u00E9', 'NON_ASCII', 12],
    ['URI', 'http://h^/', 'CHARACTER', 8],
    ['IRI', 'a:b#f#', 'CHARACTER', 5],
    ['URI', 'a:b/%4', 'PERCENT_ENCODING', 4],
    ['IRI', 'http://h/\uE000', 'PRIVATE_USE', 9],
    ['IRI', 'http://h/\uFDD0', 'NOT_UCSCHAR', 9],
    ['IRI', 'http://h/\uD800', 'NOT_UCSCHAR', 9],
    ['URI', 'http://[::1/', 'UNCLOSED_IP_LITERAL', 7],
    ['URI', 'http://[::1]x/', 'AFTER_IP_LITERAL', 12],
    ['URI', 'http://[1::2::3]/', 'IPV6_ADDRESS', 8],
    ['IRI', 'http://[v1]/', 'IP_FUTURE', 8],
    ['URI', 'http://a:b/', 'PORT', 9],
    ['URI', '1a:b', 'COLON_IN_FIRST_SEGMENT', 2],
  ];

  it.each(refusals)('under %s, %j is refused as %s at %i', (grammar, text, reason, index) => {
    const thrown = refusal(text, grammar);
    expect([thrown.reason, thrown.index]).toEqual([reason, index]);
    expect(thrown.text).toBe(text);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(grammar === 'URI' ? isValidUri(text) : isValidIri(text)).toBe(false);
  });

  it('every reason is reached', () => {
    const all: readonly IriSyntaxReason[] = [
      'NON_ASCII',
      'CHARACTER',
      'PERCENT_ENCODING',
      'PRIVATE_USE',
      'NOT_UCSCHAR',
      'UNCLOSED_IP_LITERAL',
      'AFTER_IP_LITERAL',
      'IPV6_ADDRESS',
      'IP_FUTURE',
      'PORT',
      'COLON_IN_FIRST_SEGMENT',
    ];
    expect([...new Set(refusals.map((entry) => entry[2]))].sort()).toEqual([...all].sort());
  });

  it('a URI says its first character beyond US-ASCII first', () => {
    const thrown = refusal('http://[::1]x/\u00E9\u00E8');
    expect([thrown.reason, thrown.index]).toEqual(['NON_ASCII', 14]);
    expect(refusal('http://[::1]x/\u00E9\u00E8', 'IRI').reason).toBe('AFTER_IP_LITERAL');
  });

  it('carries a sentence for a person', () => {
    expect(refusal('http://a:b/').detail).toBe(
      "has 'b' at index 9 in the port, which is digits only",
    );
    expect(refusal('http://[1::2::3]/').detail).toBe(
      "has '[1::2::3]', which is not an IPv6 address (RFC 3986 \u00A73.2.2)",
    );
    expect(refusal('http://h^/').detail).toBe(
      "has '^' at index 8, which a URI may not hold in the host",
    );
  });

  it('an index counts UTF-16 units', () => {
    // The space follows a supplementary character: unit 11, code point 10.
    const thrown = refusal('http://h/\u{1F600} ', 'IRI');
    expect([thrown.reason, thrown.index]).toEqual(['CHARACTER', 11]);
  });
});
