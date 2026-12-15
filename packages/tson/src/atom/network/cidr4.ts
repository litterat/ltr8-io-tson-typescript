/**
 * Parses and validates against meta.tn's `cidr4_type` constructor (§5.5's `!cidr4` atom, RFC
 * 4632): an IPv4 address, `/`, and a prefix length of 0-32. The text is read by the internet
 * library, whose address half is RFC 3986's strict `dec-octet` grammar: a network's address is an
 * address.
 *
 * **Host value is a decoded network, not retained text** -- see `value/types.ts`'s {@link Cidr}.
 * `within`/`excluding` and the prefix facets all judge the one network read rather than each
 * re-parsing the token's text, and `write` gives the address's one dotted-quad text, so a value
 * is written as it was read.
 *
 * `minPrefix`/`maxPrefix` narrow the prefix length; `within`/`excluding` are enforced against the
 * value as a network block -- a subnet of at least one `within` entry when the field is present,
 * overlapping none of `excluding` ([TSON-SCHEMA] §5.5: "overlap, not containment"). Whether the
 * declared bounds and lists between them admit any value at all is a schema-load coherence
 * question (`../../compiler/atomChecks.ts`), not this module's.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import type { Cidr4Type } from '../../schema/meta/atoms-network.js';
import type { Cidr } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import {
  ipv4AddressFromBytes,
  ipv4AddressToBytes,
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
    `${quote(text)} is not a valid IPv4 network -- expected RFC 4632's CIDR notation, a dotted-quad ` +
      `address followed by '/' and a decimal prefix length (§5.5)`,
    'an IPv4 network in CIDR notation',
  );
}

/**
 * Builds the `AtomType` for one fully-parameterised `cidr4_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'cidr4'` for §5.5's unconstrained `cidr4 => !cidr4_type {}`.
 */
export function createCidr4Parser(typeRef: string, constraints: Cidr4Type): AtomType<Cidr> {
  const within = parseNetworkList(constraints.within, 32);
  const excluding = parseNetworkList(constraints.excluding, 32);

  function read(token: AtomToken): Cidr {
    const text = token.text;
    const network = readNetworkText(typeRef, text, 32, malformed);
    validateNetwork(
      typeRef,
      text,
      network,
      constraints.minPrefix === undefined ? undefined : Number(constraints.minPrefix),
      constraints.maxPrefix === undefined ? undefined : Number(constraints.maxPrefix),
    );
    checkNetworkAdmitted(typeRef, text, network, within, excluding);
    return {
      kind: 'cidr4',
      address: ipv4AddressToBytes(networkPrefix(network)),
      prefixLength: networkPrefixLength(network),
    };
  }

  function write(value: Cidr): string {
    return `${ipv4AddressFromBytes(value.address)}/${String(value.prefixLength)}`;
  }

  return { read, write };
}
