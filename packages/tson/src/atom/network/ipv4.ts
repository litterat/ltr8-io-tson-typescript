/**
 * Parses and validates against `net.ipv4_type` constructor (§5.5's `!ipv4` atom, RFC 3986's
 * `IPv4address` production).
 *
 * **The grammar is the internet library's, and it is strict on purpose.** RFC 3986's `dec-octet`
 * has one spelling of each value: no leading zero (`"0177.0.0.1"`), no legacy short form
 * (`"1.2.3"`), no bare 32-bit integer (`"3232235521"`). Those leniencies are the class behind
 * SSRF-filter bypasses -- a validator and the network stack disagreeing about which address a
 * string denotes -- so the token is judged by that grammar and the host value built from the four
 * decoded octets, the text never handed to a lenient host parser.
 *
 * **`within`/`excluding` (meta.tn's `ipv4_type`) are enforced against the value as a
 * single-address block** ([TSON-SCHEMA] §5.5): inside at least one `within` network when the
 * field is present, and inside none of `excluding`. `cidrParsing.ts` owns the shared bit
 * arithmetic and the schema-load question of whether the declared pair admits any value at all;
 * this module only parses the two lists once, at construction, and asks the per-value question of
 * each decoded address.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import {
  ipv4AddressFromBytes,
  ipv4AddressToBytes,
  tryParseIpv4Address,
} from '../../internet/index.js';
import type { Ipv4Type } from '../../schema/meta/atoms-network.js';
import type { Ipv4Address } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { addressBlock, checkNetworkAdmitted, isSubnetOf, parseNetworkList } from './cidrParsing.js';

/**
 * `IPv4address = dec-octet "." dec-octet "." dec-octet "." dec-octet` (RFC 3986 §3.2.2). Returns
 * the four octets, or `undefined` if `text` is not that production: no leading zeros, no short
 * form, no bare integer literal.
 */
export function parseIpv4Octets(text: string): Uint8Array | undefined {
  const address = tryParseIpv4Address(text);
  return address === undefined ? undefined : ipv4AddressToBytes(address);
}

/** `read`'s inverse: plain decimal octets joined by `.`, the canonical dotted-quad spelling. */
export function formatIpv4(octets: Uint8Array): string {
  return ipv4AddressFromBytes(octets);
}

/**
 * Builds the `AtomType` for one fully-parameterised `ipv4_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'ipv4'` for §5.5's unconstrained `ipv4 => !ipv4_type {}`.
 */
export function createIpv4Parser(typeRef: string, constraints: Ipv4Type): AtomType<Ipv4Address> {
  const within = parseNetworkList(constraints.within, parseIpv4Octets);
  const excluding = parseNetworkList(constraints.excluding, parseIpv4Octets);

  function read(token: AtomToken): Ipv4Address {
    const text = token.text;
    const octets = parseIpv4Octets(text);
    if (octets === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `'${text}' is not a valid IPv4 address -- expected RFC 3986's dotted-quad IPv4address ` +
          `production, no leading zeros or non-canonical forms (§5.5)`,
        'an IPv4 address',
      );
    }
    checkNetworkAdmitted(typeRef, text, addressBlock(octets), within, excluding, 32, isSubnetOf);
    return { kind: 'ipv4', octets };
  }

  function write(value: Ipv4Address): string {
    return formatIpv4(value.octets);
  }

  return { read, write };
}
