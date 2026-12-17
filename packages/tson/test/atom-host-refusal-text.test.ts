/**
 * Each refusal of the host name and host atoms by its error class and its message, one per
 * sentence TSON words from the internet library's reason and index (`atom/network/hostDiagnostic.ts`)
 * and one per facet: the table of the reference's `HostUriMacRefusalTextTest`. Characters beyond
 * ASCII are escapes.
 */

import { idnaUnicodeVersion } from '@ltr8/internet';
import { describe, expect, it } from 'vitest';

import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import { parseHost, parseHostname } from '../src/atom/network/index.js';

type Read = (text: string) => unknown;

const HOSTNAME: Read = (text) => parseHostname(text);
const ASCII_HOSTNAME: Read = (text) => parseHostname(text, { allowIdn: false });
const HOST: Read = (text) => parseHost(text);

const LONG_LABEL = 'a'.repeat(64);
const LONG_NAME = `${'a'.repeat(63)}.`.repeat(3) + 'a'.repeat(62);

const REFUSALS: readonly (readonly [
  Read,
  string,
  typeof TsonAtomParseError | typeof TsonAtomValidationError,
  string,
])[] = [
  [
    HOSTNAME,
    '',
    TsonAtomParseError,
    '"" is not a host name: it is empty, and a host name has at least one label',
  ],
  [
    HOSTNAME,
    'b%C3%BCcher.example',
    TsonAtomParseError,
    '"b%C3%BCcher.example" is not a host name: it is percent-encoded, which is URI syntax rather than a host name -- write the characters themselves',
  ],
  [
    HOSTNAME,
    'example.com.',
    TsonAtomParseError,
    '"example.com." is not a host name: it ends with a dot, and a host name carries no trailing dot -- write "example.com"',
  ],
  [
    HOSTNAME,
    'a..b',
    TsonAtomParseError,
    '"a..b" is not a host name: it has an empty label -- two dots together, or a leading dot',
  ],
  [
    HOSTNAME,
    '.a',
    TsonAtomParseError,
    '".a" is not a host name: it has an empty label -- two dots together, or a leading dot',
  ],
  [
    HOSTNAME,
    'xn--abc.example',
    TsonAtomParseError,
    '"xn--abc.example" is not a host name: it has the A-label "xn--abc", whose U-label "\\u0082\\u0081\\u0080" holds U+0082, which IDNA2008 does not permit in a host name (RFC 5892)',
  ],
  [
    HOSTNAME,
    'xn--example-.example',
    TsonAtomParseError,
    '"xn--example-.example" is not a host name: it has the label "xn--example-", which begins \'xn--\' and is not an A-label: its rest does not decode to an internationalized label',
  ],
  [
    HOSTNAME,
    'xn--wca.example',
    TsonAtomParseError,
    '"xn--wca.example" is not a host name: it has the A-label "xn--wca", whose U-label "\u00dc" holds the uppercase U+00DC, and a host name has no uppercase beyond ASCII',
  ],
  [
    HOSTNAME,
    '_dmarc.example.com',
    TsonAtomParseError,
    '"_dmarc.example.com" is not a host name: it has the label "_dmarc", which holds \'_\', a DNS name character and not a host name one: a label is letters, digits and hyphens',
  ],
  [
    HOSTNAME,
    'a b.example',
    TsonAtomParseError,
    '"a b.example" is not a host name: it has the label "a b", which holds " ", and a label is letters, digits and hyphens',
  ],
  [
    HOSTNAME,
    '-a.example',
    TsonAtomParseError,
    '"-a.example" is not a host name: it has the label "-a", which begins or ends with a hyphen',
  ],
  [
    HOSTNAME,
    'a-.example',
    TsonAtomParseError,
    '"a-.example" is not a host name: it has the label "a-", which begins or ends with a hyphen',
  ],
  [
    HOSTNAME,
    'ab--cd.example',
    TsonAtomParseError,
    '"ab--cd.example" is not a host name: it has the label "ab--cd", which has hyphens in its third and fourth places, which are reserved for A-labels (RFC 5890 \u00a72.3.1)',
  ],
  [
    HOSTNAME,
    'bu\u0308cher.example',
    TsonAtomParseError,
    '"bu\u0308cher.example" is not a host name: it has the label "bu\u0308cher", which is not in Normalization Form C -- write "b\u00fccher.example"',
  ],
  [
    HOSTNAME,
    'ab--\u00e9.example',
    TsonAtomParseError,
    '"ab--\u00e9.example" is not a host name: it has the label "ab--\u00e9", which has hyphens in its third and fourth places (RFC 5891 \u00a74.2.3.1)',
  ],
  [
    HOSTNAME,
    '\u00e9-.example',
    TsonAtomParseError,
    '"\u00e9-.example" is not a host name: it has the label "\u00e9-", which begins or ends with a hyphen',
  ],
  [
    HOSTNAME,
    '\u0308a.example',
    TsonAtomParseError,
    '"\u0308a.example" is not a host name: it has the label "\u0308a", which begins with a combining mark (RFC 5891 \u00a74.2.3.2)',
  ],
  [
    HOSTNAME,
    'a\u200db.example',
    TsonAtomParseError,
    '"a\\u200Db.example" is not a host name: it has the label "a\\u200Db", which holds U+200D where RFC 5892\'s contextual rule for it does not hold',
  ],
  [
    HOSTNAME,
    'a\u0378.example',
    TsonAtomParseError,
    `"a\u0378.example" is not a host name: it has the label "a\u0378", which holds U+0378, which is not assigned in Unicode ${idnaUnicodeVersion()}, this processor's version`,
  ],
  [
    HOSTNAME,
    'B\u00dcCHER.example',
    TsonAtomParseError,
    '"B\u00dcCHER.example" is not a host name: it has the label "B\u00dcCHER", which holds the uppercase U+00DC, and a host name has no uppercase beyond ASCII -- write "b\u00fccher.example"',
  ],
  [
    HOSTNAME,
    '\uff45xample.com',
    TsonAtomParseError,
    '"\uff45xample.com" is not a host name: it has the label "\uff45xample", which holds U+FF45, which IDNA2008 does not permit in a host name (RFC 5892)',
  ],
  [
    HOSTNAME,
    `${LONG_LABEL}.example`,
    TsonAtomParseError,
    '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..." is not a host name: it has the label "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa...", which is 64 octets as an A-label, and a label is at most 63',
  ],
  [
    HOSTNAME,
    '192.0.2.1',
    TsonAtomParseError,
    '"192.0.2.1" is not a host name: it ends in a label beginning with a digit, and a host name\'s last label begins with a letter -- a dotted-quad is an IPv4 address, not a host name',
  ],
  [
    HOSTNAME,
    '1abc.\u0645\u062b\u0627\u0644',
    TsonAtomParseError,
    '"1abc.\u0645\u062b\u0627\u0644" is not a host name: it holds right-to-left text, and its label "1abc" breaks the Bidi rule: its first character is neither left-to-right nor right-to-left, which a label of a name holding right-to-left text must begin with (RFC 5893 \u00a72 rule 1)',
  ],
  [
    HOSTNAME,
    LONG_NAME,
    TsonAtomParseError,
    '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..." is not a host name: it is 254 octets as A-labels, and a host name is at most 253',
  ],
  [
    ASCII_HOSTNAME,
    'b\u00fccher.example',
    TsonAtomValidationError,
    '"b\u00fccher.example" is an internationalized host name, and this type admits only names of ASCII labels (allow_idn: false)',
  ],
  [
    ASCII_HOSTNAME,
    'xn--bcher-kva.example',
    TsonAtomValidationError,
    '"xn--bcher-kva.example" is an internationalized host name, and this type admits only names of ASCII labels (allow_idn: false)',
  ],
  [
    HOST,
    'fe80::1%eth0',
    TsonAtomParseError,
    '"fe80::1%eth0" is not a host: it carries a zone identifier, which is local to one machine and not part of a host',
  ],
  [
    HOST,
    '[fe80::1%25eth0]',
    TsonAtomParseError,
    '"[fe80::1%25eth0]" is not a host: it carries a zone identifier, which is local to one machine and not part of a host',
  ],
  [
    HOST,
    '[::1',
    TsonAtomParseError,
    "\"[::1\" is not a host: it is not an IPv6 address, and a host holding ':' or '[' must be one",
  ],
  [
    HOST,
    '[::1]x',
    TsonAtomParseError,
    "\"[::1]x\" is not a host: it is not an IPv6 address, and a host holding ':' or '[' must be one",
  ],
  [
    HOST,
    '1::2::3',
    TsonAtomParseError,
    "\"1::2::3\" is not a host: it is not an IPv6 address, and a host holding ':' or '[' must be one",
  ],
  [
    HOST,
    '256.0.0.1',
    TsonAtomParseError,
    '"256.0.0.1" is not a host: it is not an IPv4 address, and a host name\'s last label begins with a letter',
  ],
  [
    HOST,
    '1.2.3',
    TsonAtomParseError,
    '"1.2.3" is not a host: it is not an IPv4 address, and a host name\'s last label begins with a letter',
  ],
  [
    HOST,
    '_bad.example',
    TsonAtomParseError,
    '"_bad.example" is not a host: it has the label "_bad", which holds \'_\', a DNS name character and not a host name one: a label is letters, digits and hyphens',
  ],
  [
    HOST,
    '',
    TsonAtomParseError,
    '"" is not a host: it is empty, and a host name has at least one label',
  ],
  [
    HOST,
    'example.com.',
    TsonAtomParseError,
    '"example.com." is not a host: it ends with a dot, and a host name carries no trailing dot -- write "example.com"',
  ],
  [
    HOST,
    '::1]',
    TsonAtomParseError,
    "\"::1]\" is not a host: it is not an IPv6 address, and a host holding ':' or '[' must be one",
  ],
];

describe('the words of a host name or host refused', () => {
  it.each(REFUSALS.map((row, index) => [index, ...row] as const))(
    '%i: %j',
    (_, read, text, kind, message) => {
      try {
        read(text);
        expect.unreachable(`${text} was read`);
      } catch (error) {
        expect(error).toBeInstanceOf(kind);
        expect((error as Error).message).toBe(message);
      }
    },
  );
});
