import { describe, expect, it } from 'vitest';
import {
  hostPort,
  HostPortConstraintError,
  hostPortHost,
  hostPortOptionViolations,
  hostPortParser,
  hostPortPort,
  hostPortRefusal,
  HostPortSyntaxError,
  HostSyntaxError,
  isValidHostPort,
  parseHost,
  parseHostPort,
  tryParseHostPort,
  type HostPortSyntaxReason,
} from '../../src/internet/index.js';

function refused(text: string): { reason: HostPortSyntaxReason; index?: number } {
  try {
    parseHostPort(text);
  } catch (error) {
    if (!(error instanceof HostPortSyntaxError)) throw error;
    expect(hostPortRefusal(text)).toMatchObject({ reason: error.reason });
    return 'index' in error
      ? { reason: error.reason, index: error.index }
      : { reason: error.reason };
  }
  throw new Error(`accepted: ${text}`);
}

describe('a host and port (RFC 3986 sections 3.2.2 and 3.2.3)', () => {
  it('reads a host name, an IPv4 address and a bracketed IPv6 address, each with a port or none', () => {
    expect(parseHostPort('Example.COM:8080')).toBe('example.com:8080');
    expect(parseHostPort('192.0.2.1')).toBe('192.0.2.1');
    expect(parseHostPort('192.0.2.1:80')).toBe('192.0.2.1:80');
    expect(parseHostPort('[::1]:443')).toBe('[::1]:443');
    expect(parseHostPort('[0:0:0:0:0:0:0:1]')).toBe('[::1]');
    expect(parseHostPort('bücher.example:1')).toBe('bücher.example:1');
    expect(parseHostPort('xn--bcher-kva.example:1')).toBe('bücher.example:1');
  });

  it('is its canonical text, so one value is one string', () => {
    expect(parseHostPort('[::1]:0443')).toBe(parseHostPort('[0::1]:443'));
    expect(parseHostPort('example.com:')).toBe(parseHostPort('example.com'));
    expect(parseHostPort('[::1]:')).toBe('[::1]');
    expect(parseHostPort('h:00000')).toBe('h:0');
    expect(parseHostPort('h:65535')).toBe('h:65535');
  });

  it('gives its host, an IPv6 address unbracketed, and its port', () => {
    const v6 = parseHostPort('[2001:DB8::1]:8443');
    expect(hostPortHost(v6)).toBe('2001:db8::1');
    expect(hostPortPort(v6)).toBe(8443);
    expect(hostPortHost(parseHostPort('example.com'))).toBe('example.com');
    expect(hostPortPort(parseHostPort('example.com:'))).toBeUndefined();
    expect(hostPortPort(parseHostPort('example.com:0'))).toBe(0);
  });

  it('is made from a host and a port', () => {
    expect(hostPort(parseHost('::1'), 443)).toBe('[::1]:443');
    expect(hostPort(parseHost('example.com'))).toBe('example.com');
    expect(() => hostPort(parseHost('example.com'), 65536)).toThrow(RangeError);
    expect(() => hostPort(parseHost('example.com'), 1.5)).toThrow(RangeError);
  });

  it('refuses a second colon outside brackets as an IPv6 address unbracketed, at that colon', () => {
    expect(refused('::1')).toEqual({ reason: 'UNBRACKETED_IPV6', index: 1 });
    expect(refused('2001:db8::1:443')).toEqual({ reason: 'UNBRACKETED_IPV6', index: 8 });
    expect(refused('example.com:80:90')).toEqual({ reason: 'UNBRACKETED_IPV6', index: 14 });
  });

  it('refuses a bracket left open, and anything but a port after one closed', () => {
    expect(refused('[::1')).toEqual({ reason: 'UNCLOSED_IP_LITERAL', index: 0 });
    expect(refused('[::1]x')).toEqual({ reason: 'AFTER_IP_LITERAL', index: 5 });
    expect(refused('[::1]]')).toEqual({ reason: 'AFTER_IP_LITERAL', index: 5 });
  });

  it('judges the delimiters before the host', () => {
    expect(refused('[[::1]]:80')).toEqual({ reason: 'AFTER_IP_LITERAL', index: 6 });
    expect(refused('-bad::80')).toEqual({ reason: 'UNBRACKETED_IPV6', index: 5 });
  });

  it('refuses a host name over 253 octets with no index, its NAME_TOO_LONG the cause', () => {
    const long = `${'a'.repeat(63)}.`.repeat(4).slice(0, 254);
    const refusal = hostPortRefusal(`${long}:80`);
    expect(refusal).toMatchObject({ reason: 'HOST_TOO_LONG', cause: { reason: 'NAME_TOO_LONG' } });
    expect(refusal !== undefined && 'index' in refusal).toBe(false);
    expect(refused(`${long}:80`)).toEqual({ reason: 'HOST_TOO_LONG' });
  });

  it('refuses a host as a host is refused, at its index, the host refusal its cause', () => {
    expect(refused(':8080')).toEqual({ reason: 'HOST', index: 0 });
    expect(refused('-bad.example:80')).toEqual({ reason: 'HOST', index: 0 });
    expect(refused('[v1.x]:80')).toEqual({ reason: 'HOST', index: 1 });
    expect(refused('[fe80::1%25eth0]')).toEqual({ reason: 'HOST', index: 8 });
    try {
      parseHostPort('a..b:1');
    } catch (error) {
      expect(error).toBeInstanceOf(HostPortSyntaxError);
      expect((error as HostPortSyntaxError).cause).toBeInstanceOf(HostSyntaxError);
      expect((error as HostPortSyntaxError).cause?.reason).toBe('EMPTY_LABEL');
    }
    expect(hostPortRefusal('a..b:1')).toMatchObject({
      reason: 'HOST',
      index: 2,
      cause: { reason: 'EMPTY_LABEL', index: 2, text: 'a..b' },
    });
  });

  it('judges the host before the port', () => {
    expect(refused('-bad:x')).toEqual({ reason: 'HOST', index: 0 });
  });

  it('refuses a port of other than digits, or above 65535', () => {
    expect(refused('h:8o')).toEqual({ reason: 'PORT', index: 3 });
    expect(refused('h:+80')).toEqual({ reason: 'PORT', index: 2 });
    expect(refused('h:65536')).toEqual({ reason: 'PORT_RANGE', index: 2 });
    expect(refused('h:000065536')).toEqual({ reason: 'PORT_RANGE', index: 2 });
    expect(refused('h:99999999999999999999999')).toEqual({ reason: 'PORT_RANGE', index: 2 });
  });

  it('answers undefined and false, and throws nothing, for a text refused or a non-string', () => {
    expect(tryParseHostPort('::1')).toBeUndefined();
    expect(isValidHostPort('::1')).toBe(false);
    expect(tryParseHostPort(42 as unknown as string)).toBeUndefined();
    expect(isValidHostPort(42 as unknown as string)).toBe(false);
    expect(hostPortRefusal('example.com:80')).toBeUndefined();
    expect(Object.isFrozen(hostPortRefusal('::1'))).toBe(true);
  });
});

describe('a host and port parser', () => {
  it('reads every host and port with no option set', () => {
    const parser = hostPortParser();
    expect(parser.parse('bücher.example')).toBe('bücher.example');
    expect(parser.options).toEqual({ allowIdn: true, allowNoPort: true });
  });

  it('refuses an internationalized host name under allowIdn false, however written', () => {
    const parser = hostPortParser({ allowIdn: false });
    expect(parser.refusal('xn--bcher-kva.example:80')).toEqual({
      constraint: 'ALLOW_IDN',
      hostPort: 'bücher.example:80',
    });
    expect(parser.isValid('example.com:80')).toBe(true);
    expect(parser.isValid('[::1]:80')).toBe(true);
    expect(() => parser.parse('bücher.example')).toThrow(HostPortConstraintError);
  });

  it('refuses no port, an empty one included, under allowNoPort false', () => {
    const parser = hostPortParser({ allowNoPort: false });
    expect(parser.refusal('example.com')).toMatchObject({ constraint: 'ALLOW_NO_PORT' });
    expect(parser.refusal('example.com:')).toMatchObject({ constraint: 'ALLOW_NO_PORT' });
    expect(parser.isValid('example.com:0')).toBe(true);
  });

  it('holds a port to its bounds, and a value with no port to none of them', () => {
    const parser = hostPortParser({ minPort: 1024, maxPort: 49151 });
    expect(parser.refusal('h:80')).toMatchObject({ constraint: 'MIN_PORT' });
    expect(parser.refusal('h:50000')).toMatchObject({ constraint: 'MAX_PORT' });
    expect(parser.isValid('h:8080')).toBe(true);
    expect(parser.isValid('h')).toBe(true);
    expect(parser.violation(parseHostPort('h:80'))).toBe('MIN_PORT');
    expect(parser.options).toEqual({
      allowIdn: true,
      allowNoPort: true,
      minPort: 1024,
      maxPort: 49151,
    });
  });

  it('answers a syntax refusal before a constraint', () => {
    expect(hostPortParser({ allowNoPort: false }).refusal('::1')).toEqual({
      reason: 'UNBRACKETED_IPV6',
      index: 1,
    });
  });

  it('makes no parser of bounds outside the ports, or crossed', () => {
    expect(hostPortOptionViolations({ minPort: -1, maxPort: 65536 })).toEqual([
      expect.objectContaining({ rule: 'OUT_OF_RANGE', option: 'minPort' }),
      expect.objectContaining({ rule: 'OUT_OF_RANGE', option: 'maxPort' }),
    ]);
    expect(hostPortOptionViolations({ minPort: 2, maxPort: 1 })).toEqual([
      expect.objectContaining({ rule: 'CONFLICT', option: 'minPort', other: 'maxPort' }),
    ]);
    expect(hostPortOptionViolations({ minPort: 0, maxPort: 65535 })).toEqual([]);
    expect(() => hostPortParser({ minPort: 2, maxPort: 1 })).toThrow(RangeError);
    expect(() => hostPortParser({ allowIdn: 'no' as unknown as boolean })).toThrow(TypeError);
  });
});
