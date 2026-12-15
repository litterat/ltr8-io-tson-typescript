/**
 * Parses and validates against meta.tn's `cidr6_type` constructor (§5.5's `!cidr6` atom, RFC
 * 4291 §2.3) -- `cidr4.ts`'s exact IPv6 counterpart. Same shape, same host value and the
 * reasoning behind it, same treatment of `minPrefix`/`maxPrefix` and of `within`/`excluding`; see
 * `cidr4.ts`'s own TSDoc for all of it. The prefix range is 0-128 rather than 0-32.
 *
 * The address half is the internet library's RFC 4291 §2.2 grammar, the one `!ipv6` is read by,
 * so a zone identifier (`fe80::1%eth0`) is excluded here for the reason it is excluded there, and
 * the IPv4-mapped tail form (`::ffff:192.0.2.0/120`) is admitted on the same terms.
 *
 * `write` gives the address in RFC 5952's form, as `!ipv6` and `!host` write one: RFC 4291 §2.2
 * admits several spellings of one network address, and a value has one written form, so
 * `2001:0db8:0000:0000:0000:0000:0000:0000/32` is written `2001:db8::/32`.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import type { Cidr6Type } from '../../schema/meta/atoms-network.js';
import type { Cidr } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import {
  ipv6AddressFromBytes,
  ipv6AddressToBytes,
  networkPrefix,
  networkPrefixLength,
} from '../../internet/index.js';
import {
  checkNetworkAdmitted,
  parseNetworkList,
  readNetworkText,
  validateNetwork,
} from './cidrParsing.js';
import { quote } from '../../unicode-units/index.js';

function malformed(typeRef: string, text: string): TsonAtomParseError {
  return new TsonAtomParseError(
    typeRef,
    `${quote(text)} is not a valid IPv6 network -- expected RFC 4291 §2.3's CIDR notation, an RFC 4291 ` +
      `§2.2 address followed by '/' and a decimal prefix length (§5.5)`,
    'an IPv6 network in CIDR notation',
  );
}

/**
 * Builds the `AtomType` for one fully-parameterised `cidr6_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'cidr6'` for §5.5's unconstrained `cidr6 => !cidr6_type {}`.
 */
export function createCidr6Parser(typeRef: string, constraints: Cidr6Type): AtomType<Cidr> {
  const within = parseNetworkList(constraints.within, 128);
  const excluding = parseNetworkList(constraints.excluding, 128);

  function read(token: AtomToken): Cidr {
    const text = token.text;
    const network = readNetworkText(typeRef, text, 128, malformed);
    validateNetwork(
      typeRef,
      text,
      network,
      constraints.minPrefix === undefined ? undefined : Number(constraints.minPrefix),
      constraints.maxPrefix === undefined ? undefined : Number(constraints.maxPrefix),
    );
    checkNetworkAdmitted(typeRef, text, network, within, excluding);
    return {
      kind: 'cidr6',
      address: ipv6AddressToBytes(networkPrefix(network)),
      prefixLength: networkPrefixLength(network),
    };
  }

  function write(value: Cidr): string {
    return `${ipv6AddressFromBytes(value.address)}/${String(value.prefixLength)}`;
  }

  return { read, write };
}
