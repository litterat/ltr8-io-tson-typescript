import { describe, expect, it } from 'vitest';
import {
  hostKind,
  hostNameAscii,
  HostSyntaxError,
  isIdnHostName,
  isValidHost,
  isValidHostName,
  parseHost,
  parseHostName,
  tryParseHost,
  tryParseHostName,
  type HostSyntaxReason,
  type IdnaRule,
} from '../../src/internet/index.js';

const BUCHER = 'bücher.example';
/** Arabic for "example". */
const ARABIC = 'مثال';
const ZWJ = '\u200D';

function refusal(parse: () => unknown): HostSyntaxError {
  try {
    parse();
  } catch (error) {
    if (error instanceof HostSyntaxError) return error;
    throw error;
  }
  throw new Error('accepted');
}

function refused(text: string): string {
  return refusal(() => parseHostName(text)).detail;
}

describe('a host name (RFC 1123 and IDNA2008)', () => {
  it('an LDH name is itself, in lower case', () => {
    const name = parseHostName('Api.Example.COM');
    expect(name).toBe('api.example.com');
    expect(hostNameAscii(name)).toBe('api.example.com');
    expect(isIdnHostName(name)).toBe(false);
    expect(parseHostName('api.example.com')).toBe(name);
  });

  it('a U-label and its A-label are one name', () => {
    const unicode = parseHostName(BUCHER);
    const ascii = parseHostName('xn--bcher-kva.example');
    expect(ascii).toBe(unicode);
    expect(ascii).toBe(BUCHER);
    expect(hostNameAscii(unicode)).toBe('xn--bcher-kva.example');
    expect(isIdnHostName(unicode)).toBe(true);
    expect(isIdnHostName(ascii)).toBe(true);
  });

  it('asks whether the tables assign each code point before asking the host for NFC', () => {
    // Not in NFC, and holding U+0378, which no version to the tables' assigns: the unassigned
    // code point is the refusal, whatever the host's own normalization makes of it.
    const error = refusal(() => parseHostName('e\u0301\u0378.example'));
    expect(error.reason).toBe('CHARACTER_NOT_PERMITTED');
    expect(error.index).toBe(2);
    expect(error.idnaViolation?.rule).toBe('UNASSIGNED_CHARACTER');
    expect(refusal(() => parseHostName('e\u0301.example')).reason).toBe('NOT_NFC');
  });

  it('an A-label folds ASCII case', () => {
    expect(parseHostName('XN--BCHER-KVA.Example')).toBe(BUCHER);
  });

  it('reads a Thai name, which is its own A-label form read back', () => {
    const thai = parseHostName('ตัวอย่าง.ไทย');
    expect(hostNameAscii(thai).startsWith('xn--')).toBe(true);
    expect(parseHostName(hostNameAscii(thai))).toBe(thai);
  });

  it('an Arabic name meets the Bidi rule', () => {
    expect(isIdnHostName(parseHostName(`${ARABIC}.example`))).toBe(true);
    expect(refused(`1abc.${ARABIC}`)).toContain('Bidi rule');
  });

  it('uppercase beyond ASCII is refused with its fix', () => {
    const detail = refused('BÜCHER.example');
    expect(detail).toContain('uppercase U+00DC');
    expect(detail).toContain(`write "${BUCHER}"`);
  });

  it('a fullwidth spelling is refused', () => {
    expect(refused('ｅxample.com')).toContain('U+FF45');
  });

  it('a decomposed U-label is refused with its composed form', () => {
    const detail = refused('bücher.example');
    expect(detail).toContain('Normalization Form C');
    expect(detail).toContain(`write "${BUCHER}"`);
  });

  it('refuses at each boundary an operator meets', () => {
    expect(refused('example.com.')).toContain('write "example.com"');
    expect(refused('b%C3%BCcher.example')).toContain('percent-encoded');
    expect(refused('192.0.2.1')).toContain('IPv4 address');
    expect(refused('_dmarc.example.com')).toContain("'_'");
    expect(refused('example-.com')).toContain('hyphen');
    expect(refused('ab--cd.example')).toContain('reserved for A-labels');
    expect(refused('a..b')).toContain('empty label');
    expect(refused('')).toContain('empty');
  });

  it('counts lengths in the A-label form', () => {
    expect(refused(`${'a'.repeat(64)}.example`)).toContain('at most 63');
    expect(isValidHostName(`${'a'.repeat(63)}.example`)).toBe(true);
    const long = `${`${'a'.repeat(63)}.`.repeat(3)}${'a'.repeat(61)}`;
    expect(hostNameAscii(parseHostName(long))).toHaveLength(253);
    expect(refused(`${long}a`)).toContain('at most 253');
  });

  it('refuses a fake A-label', () => {
    expect(refused('xn--abc.example')).toMatch(/not an A-label|U-label/u);
    expect(refused('xn--example-.example')).toContain('not an A-label');
  });

  it('contextual characters follow their rules', () => {
    expect(isValidHostName(`क्${ZWJ}ष.example`)).toBe(true);
    expect(refused(`a${ZWJ}b.example`)).toContain('contextual rule');
  });

  it('a digit may lead any label but the last', () => {
    expect(parseHostName('3com.example')).toBe('3com.example');
    expect(parseHostName('localhost')).toBe('localhost');
    expect(parseHostName('a.example')).not.toBe(parseHostName('b.example'));
  });

  it('the forms that do not throw agree with parse', () => {
    expect(tryParseHostName('Example.COM')).toBe('example.com');
    expect(tryParseHostName('example.com.')).toBeUndefined();
    expect(isValidHostName('example.com.')).toBe(false);
    expect(() => parseHostName(null as unknown as string)).toThrow(TypeError);
    expect(tryParseHostName(null as unknown as string)).toBeUndefined();
    expect(isValidHostName(undefined as unknown as string)).toBe(false);
  });
});

describe('a host', () => {
  it('is one of three members', () => {
    expect(hostKind(parseHost('localhost'))).toBe('HOST_NAME');
    expect(parseHost('127.0.0.1')).toBe('127.0.0.1');
    expect(hostKind(parseHost('127.0.0.1'))).toBe('IPV4');
    expect(parseHost('::1')).toBe('::1');
    expect(hostKind(parseHost('::1'))).toBe('IPV6');
  });

  it('an IPv6 address compares by its octets', () => {
    expect(parseHost('0:0:0:0:0:0:0:1')).toBe(parseHost('::1'));
    expect(parseHost('0:0:0:0:0:0:0:1')).toBe('::1');
  });

  it('brackets are a second spelling, written back bare', () => {
    expect(parseHost('[::1]')).toBe(parseHost('::1'));
    expect(parseHost('[::1]')).toBe('::1');
  });

  it('the families never meet', () => {
    expect(parseHost('::ffff:127.0.0.1')).not.toBe(parseHost('127.0.0.1'));
    expect(parseHost('127.0.0.1')).not.toBe(parseHost('localhost'));
  });

  it('a name compares by name', () => {
    expect(parseHost(BUCHER)).toBe(parseHost('xn--bcher-kva.example'));
  });

  it('says why a text is none of the three', () => {
    const detail = (text: string): string => refusal(() => parseHost(text)).detail;
    expect(detail('fe80::1%eth0')).toContain('zone identifier');
    expect(detail('[fe80::1%25eth0]')).toContain('zone identifier');
    expect(detail('[::1')).toContain('IPv6');
    expect(detail('1::2::3')).toContain('IPv6');
    expect(detail('256.0.0.1')).toContain('IPv4');
    expect(detail('_bad.example')).toContain("'_'");
  });

  it('the forms that do not throw agree with parse', () => {
    expect(tryParseHost('[::1]')).toBe('::1');
    expect(tryParseHost('[::1')).toBeUndefined();
    expect(isValidHost('256.0.0.1')).toBe(false);
    expect(isValidHost('Example.COM')).toBe(true);
    expect(() => parseHost(7 as unknown as string)).toThrow(TypeError);
    expect(tryParseHost(7 as unknown as string)).toBeUndefined();
    expect(isValidHost(null as unknown as string)).toBe(false);
  });
});

describe('a host refusal', () => {
  type Refusal = readonly [
    form: 'name' | 'host',
    text: string,
    reason: HostSyntaxReason,
    index: number | undefined,
    rule?: IdnaRule,
  ];

  const refusals: readonly Refusal[] = [
    ['name', '', 'EMPTY', 0],
    ['name', 'a%41.b', 'PERCENT_ENCODED', 1],
    ['name', 'example.com.', 'TRAILING_DOT', 11],
    ['name', 'a..b', 'EMPTY_LABEL', 2],
    ['name', '.a', 'EMPTY_LABEL', 0],
    ['name', 'a.xn--example-.b', 'NOT_AN_A_LABEL', 2],
    ['name', 'ok.a_b', 'LABEL_CHARACTER', 4],
    ['name', 'ok.a b', 'LABEL_CHARACTER', 4],
    ['name', 'x.-a', 'LABEL_HYPHEN', 2],
    ['name', 'x.a-', 'LABEL_HYPHEN', 3],
    ['name', 'x.é-', 'LABEL_HYPHEN', 3],
    ['name', 'x.xn----9fa', 'LABEL_HYPHEN', 2],
    ['name', 'x.ab--cd', 'RESERVED_HYPHENS', 4],
    ['name', 'x.ab--é', 'RESERVED_HYPHENS', 4],
    ['name', 'x.bücher', 'NOT_NFC', 2],
    ['name', 'x.̈a', 'LEADING_COMBINING_MARK', 2],
    ['name', 'x.abÜ', 'CHARACTER_NOT_PERMITTED', 4, 'DISALLOWED_CHARACTER'],
    ['name', 'x.xn--wca', 'CHARACTER_NOT_PERMITTED', 2, 'DISALLOWED_CHARACTER'],
    ['name', `a${ZWJ}b.example`, 'CHARACTER_NOT_PERMITTED', 1, 'CHARACTER_OUT_OF_CONTEXT'],
    ['name', 'a͸.example', 'CHARACTER_NOT_PERMITTED', 1, 'UNASSIGNED_CHARACTER'],
    ['name', `x.${'a'.repeat(64)}`, 'LABEL_TOO_LONG', 2],
    ['name', 'a.1b', 'LAST_LABEL_DIGIT', 2],
    ['name', '192.0.2.1', 'LAST_LABEL_DIGIT', 8],
    ['name', `x.1abc.${ARABIC}`, 'BIDI_RULE', 2, 'BIDI_RULE_1'],
    ['name', `${`${'a'.repeat(63)}.`.repeat(3)}${'a'.repeat(62)}`, 'NAME_TOO_LONG', undefined],
    ['host', 'fe80::1%eth0', 'ZONE_IDENTIFIER', 7],
    ['host', '[fe80::1%25eth0]', 'ZONE_IDENTIFIER', 8],
    ['host', '1::2::3', 'NOT_IPV6', 5],
    ['host', '[1::2::3]', 'NOT_IPV6', 6],
    ['host', '[::1', 'NOT_IPV6', 4],
    ['host', '[::1]x', 'NOT_IPV6', 5],
    ['host', '::1]', 'NOT_IPV6', 3],
    ['host', '256.0.0.1', 'NOT_IPV4', 2],
    ['host', '1.2.3', 'NOT_IPV4', 5],
    ['host', '_bad.example', 'LABEL_CHARACTER', 0],
  ];

  const cases = refusals.map(([form, text, reason, index, rule]) => ({
    form,
    text,
    reason,
    index,
    rule,
  }));

  it.each(cases)('as a $form, $text is refused as $reason at $index', (refused) => {
    const { form, text, reason, index, rule } = refused;
    const thrown = refusal(() => (form === 'host' ? parseHost(text) : parseHostName(text)));
    expect([thrown.reason, thrown.index, thrown.idnaViolation?.rule]).toEqual([
      reason,
      index,
      rule,
    ]);
    // A refusal that names no place has no index, and never one of -1.
    expect('index' in thrown).toBe(index !== undefined);
    expect('idnaViolation' in thrown).toBe(rule !== undefined);
    expect(thrown.text).toBe(text);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(form === 'host' ? isValidHost(text) : isValidHostName(text)).toBe(false);
    expect(form === 'host' ? tryParseHost(text) : tryParseHostName(text)).toBeUndefined();
  });

  it('every reason is reached', () => {
    const all: readonly HostSyntaxReason[] = [
      'EMPTY',
      'PERCENT_ENCODED',
      'TRAILING_DOT',
      'EMPTY_LABEL',
      'NOT_AN_A_LABEL',
      'LABEL_CHARACTER',
      'LABEL_HYPHEN',
      'RESERVED_HYPHENS',
      'NOT_NFC',
      'LEADING_COMBINING_MARK',
      'CHARACTER_NOT_PERMITTED',
      'LABEL_TOO_LONG',
      'LAST_LABEL_DIGIT',
      'BIDI_RULE',
      'NAME_TOO_LONG',
      'ZONE_IDENTIFIER',
      'NOT_IPV6',
      'NOT_IPV4',
    ];
    expect([...new Set(refusals.map((entry) => entry[2]))].sort()).toEqual([...all].sort());
  });

  it('a host refuses as a host name does', () => {
    for (const [form, text, reason] of refusals) {
      if (form === 'name' && !text.includes(':') && !/^[0-9.]+$/u.test(text)) {
        expect(refusal(() => parseHost(text)).reason, text).toBe(reason);
      }
    }
  });

  it('the IDNA violation indexes the U-label', () => {
    const violation = refusal(() => parseHostName('x.xn--wca')).idnaViolation;
    expect(violation?.index).toBe(0);
    expect(violation?.codePoint).toBe(0xdc);
  });

  it('an index counts UTF-16 units', () => {
    // The label after a supplementary character begins at unit 3, code point 2.
    const thrown = refusal(() => parseHostName('\u{1F600}.a_b'));
    expect([thrown.reason, thrown.index]).toEqual(['CHARACTER_NOT_PERMITTED', 0]);
    const later = refusal(() => parseHostName('\u{20000}.a_b'));
    expect([later.reason, later.index]).toEqual(['LABEL_CHARACTER', 4]);
  });
});
