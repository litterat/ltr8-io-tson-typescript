/**
 * A host and port as RFC 3986 sections 3.2.2 and 3.2.3 write them in an authority with no
 * userinfo: `example.com:8080`, `[::1]:443`, `192.0.2.1`. What a listener binds and an allowlist
 * names.
 *
 * **The host is a {@link Host}**, a DNS name or an address, not the authority's `reg-name`, which
 * admits any `unreserved`, `sub-delims` or percent-encoding, the empty name included, and holds
 * no address a name can be resolved against. Two spellings differ from a host's: an IPv6 address
 * must be bracketed, the port's colon being ambiguous after a bare one, and nothing is empty.
 *
 * **The port is 0 to 65535** (RFC 6335 section 6), digits alone, leading zeros read as the number
 * they write. `host:` is read as `host`: section 3.2.3 has a producer omit an empty port, and
 * section 6.2.3 holds the two equivalent.
 */

import type { OptionViolation } from './addressParser.js';
import {
  HostPortConstraintError,
  HostPortSyntaxError,
  type HostPortConstraint,
  type HostPortRefusal,
  type HostPortSyntaxReason,
  type HostPortSyntaxRefusal,
} from './errors.js';
import { hostKind, judgeHost, parseHost, type Host } from './host.js';
import { hostSyntaxError, hostSyntaxRefusal, isIdnHostName, isRefusal } from './hostName.js';
import type { HostFault, HostName } from './hostName.js';
import { requireString } from './quote.js';

declare const hostPortBrand: unique symbol;

/**
 * A host and port, its canonical text: the {@link Host}'s, an IPv6 address in brackets, then `:`
 * and the port in decimal without leading zeros where there is one. Two are the same exactly
 * when they are `===`: `[::1]:0443`, `[0:0:0:0:0:0:0:1]:443` and `[::1]:443` are one value, and
 * `example.com` and `example.com:` another. {@link hostPortHost} and {@link hostPortPort} read
 * its parts.
 */
export type HostPort = string & { readonly [hostPortBrand]: true };

/** The highest port, RFC 6335 section 6's. */
const MAX_PORT = 65535;

/** A host and port read: the host's canonical text, and the port where there is one. */
interface ReadHostPort {
  readonly host: Host;
  readonly port: number | undefined;
}

/** A refusal as the reading finds it, the host's own within it for `HOST`. */
interface HostPortFault {
  readonly reason: HostPortSyntaxReason;
  readonly index?: number;
  /** The host's own refusal, for `HOST` and `HOST_TOO_LONG`. */
  readonly host?: { readonly fault: HostFault; readonly text: string };
}

function isFault(read: ReadHostPort | Host | HostPortFault): read is HostPortFault {
  return typeof read !== 'string' && 'reason' in read;
}

/** The port `text` holds from `start`, or its refusal; `undefined` where nothing follows. */
function readPort(text: string, start: number): number | undefined | HostPortFault {
  if (start === text.length) return undefined;
  let value = 0;
  for (let i = start; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x30 || unit > 0x39) {
      return { reason: 'PORT', index: i };
    }
    // Held at the first value past the bound, so a long run of digits cannot lose precision.
    value = Math.min(value * 10 + (unit - 0x30), MAX_PORT + 1);
  }
  return value > MAX_PORT ? { reason: 'PORT_RANGE', index: start } : value;
}

/**
 * The host `hostText` names, standing at `start` in the text, or its refusal: `HOST` at the
 * host's index, or `HOST_TOO_LONG` where the host's refusal names no place.
 */
function readHost(hostText: string, start: number): Host | HostPortFault {
  const judged = judgeHost(hostText);
  if (!isRefusal(judged)) return judged;
  const host = { fault: judged, text: hostText };
  return judged.index === undefined
    ? { reason: 'HOST_TOO_LONG', host }
    : { reason: 'HOST', index: start + judged.index, host };
}

/**
 * The host and port `text` names, or the refusal of it: the delimiters first, then the host, then
 * the port's characters, then its value.
 */
function judgeHostPort(text: string): ReadHostPort | HostPortFault {
  let host: Host | HostPortFault;
  let portStart: number;
  if (text.startsWith('[')) {
    const close = text.indexOf(']');
    if (close < 0) {
      return { reason: 'UNCLOSED_IP_LITERAL', index: 0 };
    }
    if (close + 1 < text.length && text.charCodeAt(close + 1) !== 0x3a) {
      return { reason: 'AFTER_IP_LITERAL', index: close + 1 };
    }
    host = readHost(text.slice(0, close + 1), 0);
    if (isFault(host)) return host;
    portStart = close + 2;
  } else {
    const colon = text.indexOf(':');
    const second = colon < 0 ? -1 : text.indexOf(':', colon + 1);
    if (second >= 0) {
      return { reason: 'UNBRACKETED_IPV6', index: second };
    }
    host = readHost(colon < 0 ? text : text.slice(0, colon), 0);
    if (isFault(host)) return host;
    portStart = colon < 0 ? text.length : colon + 1;
  }
  const port = readPort(text, Math.min(portStart, text.length));
  if (typeof port === 'object') return port;
  return { host, port };
}

/** A value's canonical text, from its parts. */
function text(host: Host, port: number | undefined): HostPort {
  const written = hostKind(host) === 'IPV6' ? `[${host}]` : host;
  return (port === undefined ? written : `${written}:${String(port)}`) as HostPort;
}

/** A reading's refusal of `input` as it is answered to a caller and as the error states it. */
function syntaxRefusal(fault: HostPortFault): HostPortSyntaxRefusal {
  return Object.freeze({
    reason: fault.reason,
    ...(fault.index === undefined ? {} : { index: fault.index }),
    ...(fault.host === undefined
      ? {}
      : { cause: hostSyntaxRefusal(fault.host.fault, fault.host.text) }),
  });
}

/** The error a refusal of `input` is thrown as: every field of it the refusal's. */
function syntaxError(refused: HostPortSyntaxRefusal, input: string): HostPortSyntaxError {
  return new HostPortSyntaxError(
    refused.reason,
    refused.index,
    input,
    refused.cause === undefined ? undefined : hostSyntaxError('a host', refused.cause),
  );
}

/**
 * Reads a host and port from its text: a host as `parseHost` reads one, an IPv6 address in
 * brackets, then, where there is a `:`, a port of 0 to 65535 in decimal digits, which may be
 * empty.
 *
 * @returns the value's canonical text
 * @throws HostPortSyntaxError if the text is not a host and port
 * @throws TypeError if `text` is not a string
 */
export function parseHostPort(text: string): HostPort {
  requireString(text);
  const read = judgeHostPort(text);
  if (isFault(read)) {
    throw syntaxError(syntaxRefusal(read), text);
  }
  return hostPortOf(read);
}

function hostPortOf(read: ReadHostPort): HostPort {
  return text(read.host, read.port);
}

/**
 * The value `text` names as {@link parseHostPort} reads it, or `undefined`; throws nothing on a
 * supported runtime.
 */
export function tryParseHostPort(text: string): HostPort | undefined {
  if (typeof text !== 'string') return undefined;
  const read = judgeHostPort(text);
  return isFault(read) ? undefined : hostPortOf(read);
}

/** Whether {@link parseHostPort} would return a value; throws nothing on a supported runtime. */
export function isValidHostPort(text: string): boolean {
  return typeof text === 'string' && !isFault(judgeHostPort(text));
}

/**
 * Why and where {@link parseHostPort} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a value. The answer is frozen, and is what the
 * `HostPortSyntaxError` of {@link parseHostPort} states: the same reason, the same index or none,
 * and, where the host is refused, the host's own refusal.
 *
 * @throws TypeError if `text` is not a string
 */
export function hostPortRefusal(text: string): HostPortSyntaxRefusal | undefined {
  requireString(text);
  const read = judgeHostPort(text);
  return isFault(read) ? syntaxRefusal(read) : undefined;
}

/**
 * The host and port of a host and a port, or of a host alone.
 *
 * @param host - a host as `parseHost` reads one, in any of its spellings
 * @param port - a port of 0 to 65535, or `undefined` for none
 * @throws HostSyntaxError if `host` is not a host
 * @throws RangeError if `port` is given and is not an integer of 0 to 65535
 * @throws TypeError if `host` is not a string
 */
export function hostPort(host: Host, port?: number): HostPort {
  const read = parseHost(host);
  if (port !== undefined && !(Number.isInteger(port) && port >= 0 && port <= MAX_PORT)) {
    throw new RangeError(`port ${String(port)} is not an integer of 0 to 65535`);
  }
  return text(read, port);
}

/** The end of the host in a value's text: after the `]` of an IPv6 address, or at the `:`. */
function hostEnd(value: string): number {
  if (value.startsWith('[')) return value.indexOf(']') + 1;
  const colon = value.indexOf(':');
  return colon < 0 ? value.length : colon;
}

/** The host of a host and port, its canonical text: an IPv6 address without brackets. */
export function hostPortHost(value: HostPort): Host {
  requireString(value, 'value');
  const end = hostEnd(value);
  return (value.startsWith('[') ? value.slice(1, end - 1) : value.slice(0, end)) as Host;
}

/** The port of a host and port, or `undefined` where it has none. */
export function hostPortPort(value: HostPort): number | undefined {
  requireString(value, 'value');
  const end = hostEnd(value);
  return end < value.length ? Number(value.slice(end + 1)) : undefined;
}

/** The options of a host and port parser, each at its default until given. */
export interface HostPortParserOptions {
  /**
   * Whether the host may be an internationalized host name, written with a U-label or an A-label
   * alike; true, the default, admits one.
   */
  readonly allowIdn?: boolean;
  /** Whether a value may have no port, `host` and `host:` alike; true by default. */
  readonly allowNoPort?: boolean;
  /** The lowest port admitted, 0 to 65535; unset, 0. */
  readonly minPort?: number;
  /** The highest port admitted, 0 to 65535; unset, 65535. */
  readonly maxPort?: number;
}

/** A host and port parser's options as resolved: the flags stated, the bounds as given. */
export interface ResolvedHostPortParserOptions {
  readonly allowIdn: boolean;
  readonly allowNoPort: boolean;
  readonly minPort?: number;
  readonly maxPort?: number;
}

/**
 * Reads a host and port and judges it against the options, in this order: an internationalized
 * host name where `allowIdn` is false, no port where `allowNoPort` is false, then the port's
 * bounds, which a value with no port is not held to. Frozen, and safe to share.
 */
export interface HostPortParser {
  /**
   * The host and port `text` names, if the options admit it.
   *
   * @throws HostPortSyntaxError if the text is not a host and port
   * @throws HostPortConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => HostPort;
  /** The host and port `text` names, or `undefined` where it is not one or an option refuses it. */
  readonly tryParse: (text: string) => HostPort | undefined;
  /** Whether {@link parse} would return a value. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return a value: where the text is not a host and port, what a
   * `HostPortSyntaxError` states, and where it is and an option refuses it, the constraint and
   * the value a `HostPortConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => HostPortRefusal | undefined;
  /** The first option `value` breaks, or `undefined` where every one admits it. */
  readonly violation: (value: HostPort) => HostPortConstraint | undefined;
  /** The options as resolved. */
  readonly options: ResolvedHostPortParserOptions;
}

type HostPortOption = 'minPort' | 'maxPort';

function flag(value: unknown, option: string): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'boolean') {
    throw new TypeError(`${option} must be a boolean`);
  }
  return value;
}

function bound(value: unknown, option: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number') {
    throw new TypeError(`${option} must be a number`);
  }
  return value;
}

/** What is wrong with the options, in the order found, beside the bounds as given. */
function judgeOptions(options: HostPortParserOptions): {
  readonly violations: OptionViolation<HostPortOption>[];
  readonly minPort: number | undefined;
  readonly maxPort: number | undefined;
} {
  flag(options.allowIdn, 'allowIdn');
  flag(options.allowNoPort, 'allowNoPort');
  const minPort = bound(options.minPort, 'minPort');
  const maxPort = bound(options.maxPort, 'maxPort');
  const violations: OptionViolation<HostPortOption>[] = [];
  for (const [option, value] of [
    ['minPort', minPort],
    ['maxPort', maxPort],
  ] as const) {
    if (value !== undefined && !(Number.isInteger(value) && value >= 0 && value <= MAX_PORT)) {
      violations.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option,
          message: `${option} ${String(value)} is outside 0-65535, the ports`,
        }),
      );
    }
  }
  if (minPort !== undefined && maxPort !== undefined && minPort > maxPort) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'minPort',
        other: 'maxPort',
        message: `minPort ${String(minPort)} is above maxPort ${String(maxPort)}`,
      }),
    );
  }
  return { violations, minPort, maxPort };
}

/**
 * Every reason `options` makes no host and port parser, in the order they are found: `minPort`
 * outside 0 to 65535 or not an integer, `maxPort` likewise, then `minPort` above `maxPort`.
 * Empty where a parser can be made.
 *
 * @throws TypeError if a flag is not a boolean or a bound not a number
 */
export function hostPortOptionViolations(
  options: HostPortParserOptions = {},
): readonly OptionViolation<HostPortOption>[] {
  return Object.freeze(judgeOptions(options).violations);
}

/**
 * A parser of hosts and ports that may refuse an internationalized host name, a value with no
 * port, or a port outside bounds. With no option set it reads every host and port, as
 * {@link parseHostPort} does.
 *
 * @throws RangeError at the first of {@link hostPortOptionViolations}
 * @throws TypeError if a flag is not a boolean or a bound not a number
 */
export function hostPortParser(options: HostPortParserOptions = {}): HostPortParser {
  const { violations, minPort, maxPort } = judgeOptions(options);
  const first = violations[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const allowIdn = flag(options.allowIdn, 'allowIdn');
  const allowNoPort = flag(options.allowNoPort, 'allowNoPort');

  function judge(read: ReadHostPort): HostPortConstraint | undefined {
    if (!allowIdn && hostKind(read.host) === 'HOST_NAME' && isIdnHostName(read.host as HostName)) {
      return 'ALLOW_IDN';
    }
    if (read.port === undefined) {
      return allowNoPort ? undefined : 'ALLOW_NO_PORT';
    }
    if (minPort !== undefined && read.port < minPort) return 'MIN_PORT';
    if (maxPort !== undefined && read.port > maxPort) return 'MAX_PORT';
    return undefined;
  }

  return Object.freeze({
    parse(input: string): HostPort {
      requireString(input);
      const read = judgeHostPort(input);
      if (isFault(read)) {
        throw syntaxError(syntaxRefusal(read), input);
      }
      const broken = judge(read);
      if (broken !== undefined) {
        throw new HostPortConstraintError(broken, hostPortOf(read), input);
      }
      return hostPortOf(read);
    },
    tryParse(input: string): HostPort | undefined {
      if (typeof input !== 'string') return undefined;
      const read = judgeHostPort(input);
      return isFault(read) || judge(read) !== undefined ? undefined : hostPortOf(read);
    },
    isValid(input: string): boolean {
      if (typeof input !== 'string') return false;
      const read = judgeHostPort(input);
      return !isFault(read) && judge(read) === undefined;
    },
    refusal(input: string): HostPortRefusal | undefined {
      requireString(input);
      const read = judgeHostPort(input);
      if (isFault(read)) {
        return syntaxRefusal(read);
      }
      const broken = judge(read);
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, hostPort: hostPortOf(read) });
    },
    violation(value: HostPort): HostPortConstraint | undefined {
      return judge({ host: hostPortHost(value), port: hostPortPort(value) });
    },
    options: Object.freeze({
      allowIdn,
      allowNoPort,
      ...(minPort === undefined ? {} : { minPort }),
      ...(maxPort === undefined ? {} : { maxPort }),
    }),
  });
}
