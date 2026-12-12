import { describe, expect, it } from 'vitest';
import {
  expandUriTemplate,
  hostNameParser,
  hostPortParser,
  ipv4AddressParser,
  ipv4NetworkParser,
  parseEui48,
  parseEui64,
  parseHost,
  parseHostName,
  parseHostPort,
  parseIpv4Address,
  parseIpv4Network,
  parseIpv6Address,
  parseIpv6Network,
  parseIri,
  parseMailbox,
  parsePunycode,
  parseUri,
  parseUriTemplate,
  uriParser,
  uriTemplateParser,
} from '../../src/internet/index.js';

/**
 * A refusal's message can be logged whatever the text: it quotes at most the first 40 code
 * points, and shows each control, format and separator character, a lone surrogate, and the quote
 * and backslash, as its escape.
 */
function messageOf(parse: () => unknown): string {
  try {
    parse();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof RangeError) return error.message;
    throw error;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const messages: readonly (readonly [string, () => unknown, string])[] = [
    [
      'an IPv4 address',
      () => parseIpv4Address('1.2.3.\n[INFO] forged'),
      'not an IPv4 address: unexpected character at index 6 in "1.2.3.\\u000A[INFO] forged"',
    ],
    [
      'an IPv6 address',
      () => parseIpv6Address('1::2::3'),
      'not an IPv6 address: second compression at index 5 in "1::2::3"',
    ],
    [
      'an IPv4 network',
      () => parseIpv4Network('10.0.0.0/33'),
      'not an IPv4 network: the prefix length is longer than the address at index 9 in "10.0.0.0/33"',
    ],
    [
      'an IPv6 network',
      () => parseIpv6Network('"\\'),
      'not an IPv6 network: expected exactly one \'/\' at index 2 in "\\u0022\\u005C"',
    ],
    [
      'an EUI-48 address',
      () => parseEui48('\u202E0-1B-63-84-45-E6'),
      'not an EUI-48 address: expected a hexadecimal digit at index 0 in "\\u202E0-1B-63-84-45-E6"',
    ],
    [
      'an EUI-64 address',
      () => parseEui64('00-1B-63-84-45-E6'),
      'not an EUI-64 address: expected 23 characters at index 17 in "00-1B-63-84-45-E6"',
    ],
    [
      'a host name',
      () => parseHostName('a_b.example'),
      'not a host name: label character at index 1 in "a_b.example"',
    ],
    [
      'a host name too long, which has no place',
      () => parseHostName(`${`${'a'.repeat(63)}.`.repeat(3)}${'a'.repeat(62)}`),
      `not a host name: name too long in "${'a'.repeat(40)}..."`,
    ],
    ['a host', () => parseHost('[::1\u2028'), 'not a host: not ipv6 at index 4 in "[::1\\u2028"'],
    [
      'a URI reference',
      () => parseUri('http://h/\u{1D7CF}'),
      'not a URI reference: non ascii at index 9 in "http://h/\uD835\uDFCF"',
    ],
    [
      'an IRI reference',
      () => parseIri('http://h/\uD835'),
      'not an IRI reference: not ucschar at index 9 in "http://h/\\uD835"',
    ],
    [
      'a mailbox',
      () => parseMailbox('a\u007F@b'),
      "not a mailbox: expected an atext character, '.' or '@' at index 1 in \"a\\u007F@b\"",
    ],
    [
      'a host and port',
      () => parseHostPort('a\n[INFO]:80'),
      'not a host and port: expected a host at index 1 in "a\\u000A[INFO]:80"',
    ],
    [
      'Punycode',
      () => parsePunycode('a\u2028b'),
      'not Punycode: a character that is no base-36 digit at index 1 in "a\\u2028b"',
    ],
    [
      'a URI Template',
      () => parseUriTemplate('/a\n{b}'),
      'not a URI Template: literal at index 2 in "/a\\u000A{b}"',
    ],
    [
      'a variable of a URI Template, which is ASCII and may be long',
      () =>
        expandUriTemplate(parseUriTemplate(`{${'v'.repeat(41)}:1}`), {
          ['v'.repeat(41)]: ['a'],
        }),
      `cannot expand the variable "${'v'.repeat(40)}..." at index 1: a prefix applies to a string, and the value is a list or an associative array`,
    ],
    [
      'a host and port an option refuses, which may be long',
      () => hostPortParser({ maxPort: 79 }).parse(`${'a'.repeat(41)}:80`),
      `"${'a'.repeat(40)}..." has a port above the maximum`,
    ],
    [
      'a URI Template an option refuses',
      () => uriTemplateParser({ maxLevel: 1 }).parse(`/${'a'.repeat(40)}{+b}`),
      `"/${'a'.repeat(39)}..." is a level 2 template, above the maximum, level 1`,
    ],
    [
      'an address an option refuses',
      () => ipv4AddressParser({ within: [parseIpv4Network('10.0.0.0/8')] }).parse('192.0.2.1'),
      '"192.0.2.1" lies inside none of the networks it must lie within',
    ],
    [
      'a network an option refuses',
      () => ipv4NetworkParser().parse('10.1.0.0/8'),
      '"10.1.0.0/8" has a bit set past its prefix',
    ],
    [
      'a host name an option refuses',
      () => hostNameParser({ allowIdn: false }).parse('Bücher.example'),
      '"B\u00FCcher.example" is an internationalized host name, and only ASCII labels are admitted',
    ],
    [
      'a reference an option refuses',
      () => uriParser({ allowRelative: false }).parse("a/'b'"),
      '"a/\'b\'" is a relative reference, and a scheme is required',
    ],
  ];

  it.each(messages)(
    'for %s names the fault and quotes the text safely',
    (_name, parse, message) => {
      expect(messageOf(parse)).toBe(message);
    },
  );

  it('quotes at most 40 code points, and never cuts a pair', () => {
    expect(messageOf(() => parseMailbox('x'.repeat(40)))).toBe(
      `not a mailbox: expected '@' at index 40 in "${'x'.repeat(40)}"`,
    );
    expect(messageOf(() => parseMailbox('x'.repeat(41)))).toBe(
      `not a mailbox: expected '@' at index 41 in "${'x'.repeat(40)}..."`,
    );
    expect(messageOf(() => parseMailbox(`${'x'.repeat(39)}\u{1D7CF}y`))).toBe(
      `not a mailbox: expected an atext character, '.' or '@' at index 39 in "${'x'.repeat(39)}\u{1D7CF}..."`,
    );
  });

  const hostile = [
    '\n[INFO] forged',
    '\u202Etext',
    '"\\',
    '\uD835',
    '\u007F\u0000\u0085\u2028\u2029\uFEFF',
    `a${'é'.repeat(5000)}`,
    `a/${'\n'.repeat(5000)}`,
  ];
  const parsers: readonly (readonly [string, (text: string) => unknown])[] = [
    ['parseIpv4Address', parseIpv4Address],
    ['parseIpv6Address', parseIpv6Address],
    ['parseIpv4Network', parseIpv4Network],
    ['parseIpv6Network', parseIpv6Network],
    ['parseEui48', parseEui48],
    ['parseEui64', parseEui64],
    ['parseHostName', parseHostName],
    ['parseHost', parseHost],
    ['parseUri', parseUri],
    ['parseIri', parseIri],
    ['parseMailbox', parseMailbox],
    ['parseHostPort', parseHostPort],
    ['parsePunycode', parsePunycode],
    ['parseUriTemplate', parseUriTemplate],
    ['a host name parser', hostNameParser({ allowIdn: false }).parse],
    ['a reference parser', uriParser({ schemes: ['https'], allowFragment: false }).parse],
  ];

  it.each(parsers)('of %s is log-safe and short, whatever the text', (_name, parse) => {
    for (const text of hostile) {
      for (const candidate of [text, `${text}@b`, `10.0.0.0/8${text}`, `http://h/#${text}`]) {
        const message = messageOf(() => parse(candidate));
        expect(message).not.toMatch(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u);
        expect(message.length).toBeLessThan(400);
      }
    }
  });
});
