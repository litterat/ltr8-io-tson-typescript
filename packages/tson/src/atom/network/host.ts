/**
 * A host as RFC 3987's `ihost` names one, profiled to DNS ([TSON-DATA] §5.5's `!host`): a host
 * name ({@link HostnameValue}), an IPv4 address or an IPv6 address -- what a listener binds, what
 * an allow-list names and what an identifying URI's authority holds (§2.2.1). One value, never
 * both: a name never equals an address.
 *
 * **The grammar is the internet library's.** Which of the three a text is, its canonical text and
 * why a text is none of them are `internet/`'s; what is here is the atom: the value's shape and
 * the error a refusal is reported as.
 *
 * **Each member keeps its own equality.** A name compares by name, an address by its octets, so
 * `::1` and `0:0:0:0:0:0:0:1` are one value; the two address families never equal each other, so
 * `127.0.0.1` and its IPv4-mapped `::ffff:127.0.0.1` are two. {@link HostValue.text} is the
 * member's canonical text -- the name's U-labels, a dotted-quad, RFC 5952 text for IPv6 -- and two
 * hosts are one value exactly when their canonical texts are equal.
 *
 * **Brackets are a second spelling of an IPv6 address.** A URI brackets one so that it can find
 * the port after it, and operators copy `[::1]` out of URLs; the address is the value, so `[::1]`
 * and `::1` are one, written back unbracketed. A zone identifier (`fe80::1%eth0`), IPvFuture and
 * any percent-encoding are refused. (`ipv6` itself still refuses brackets.)
 */

import { TsonAtomParseError, TsonInternalError } from '../../core/errors.js';
import {
  hostKind,
  hostRefusal,
  ipv4AddressToBytes,
  ipv6AddressFromBytes,
  ipv6AddressToBytes,
  tryParseHost as tryParseHostOrAddress,
  type HostName,
  type Ipv4Address,
  type Ipv6Address,
} from '@ltr8/internet';
import type { AtomToken, AtomType } from '../contract.js';
import { hostDetail } from './hostDiagnostic.js';
import {
  hostnameValue,
  syntaxFailure,
  syntaxSuccess,
  type HostnameValue,
  type Syntax,
} from './hostName.js';
import { quote } from '@ltr8/unicode-units';

/** An IPv4 or IPv6 address as a host, compared by its family and octets. */
export interface HostAddressValue {
  readonly kind: 'ipv4' | 'ipv6';
  /** Four octets for `ipv4`, sixteen for `ipv6`. */
  readonly octets: Uint8Array;
  /** The canonical text: a dotted-quad, or RFC 5952 text without brackets. */
  readonly text: string;
}

/** A host: a host name or an address. */
export type HostValue = HostnameValue | HostAddressValue;

/**
 * RFC 5952 text for sixteen IPv6 octets: lowercase hexadecimal, no leading zeros in a group, the
 * longest run of two or more zero groups (the first, on a tie) compressed to `::`. An IPv4-mapped
 * address keeps its dotted tail (RFC 5952 §5), which is the spelling it was written in and the one
 * a reader of it expects back.
 */
export function formatIpv6Rfc5952(octets: Uint8Array): string {
  return ipv6AddressFromBytes(octets);
}

/**
 * The host `text` names: a bracketed or bare IPv6 address, a dotted-quad, or a host name.
 * Failing, the reason is worded to follow `it `.
 */
export function parseHostText(text: string): Syntax<HostValue> {
  const host = tryParseHostOrAddress(text);
  if (host === undefined) {
    // The library is asked why only once it has refused, and makes no error of its own.
    const refused = hostRefusal(text);
    if (refused === undefined) {
      throw new TsonInternalError('a text refused as a host has no refusal');
    }
    return syntaxFailure(hostDetail(text, refused));
  }
  switch (hostKind(host)) {
    case 'IPV4':
      return syntaxSuccess({
        kind: 'ipv4',
        octets: ipv4AddressToBytes(host as Ipv4Address),
        text: host,
      });
    case 'IPV6':
      return syntaxSuccess({
        kind: 'ipv6',
        octets: ipv6AddressToBytes(host as Ipv6Address),
        text: host,
      });
    case 'HOST_NAME':
      return syntaxSuccess(hostnameValue(host as HostName));
  }
}

/**
 * Reads a `!host` token against `host_type` ([TSON-SCHEMA] §5.5) and returns the host with its
 * canonical text. A pure format check, with nothing to configure.
 *
 * @param text the token's decoded text, in any spelling of the host
 * @param typeRef the type's name, for error reporting
 * @throws {@link TsonAtomParseError} when `text` is not a host; `expected` is
 *   `a host name, an IPv4 address or an IPv6 address`
 */
export function parseHost(text: string, typeRef = 'host'): HostValue {
  const parsed = parseHostText(text);
  if (!parsed.ok) {
    throw new TsonAtomParseError(
      typeRef,
      `${quote(text)} is not a host: it ${parsed.reason}`,
      'a host name, an IPv4 address or an IPv6 address',
    );
  }
  return parsed.value;
}

/**
 * The `AtomType` for one `host_type` instance, whose host value is the canonical text of the
 * member: two hosts are one value exactly when their canonical texts are equal, an IPv4 address
 * never equal to an IPv6 one.
 */
export function createHostParser(typeRef: string): AtomType<string> {
  return {
    read: (token: AtomToken): string => parseHost(token.text, typeRef).text,
    write: (value: string): string => value,
  };
}
