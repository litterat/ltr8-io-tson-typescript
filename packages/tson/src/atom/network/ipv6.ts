/**
 * Parses and validates against `net.ipv6_type` constructor (§5.5's `!ipv6` atom, RFC 4291 §2.2's
 * text representation).
 *
 * **The grammar is the internet library's**: the 8-group preferred form, at most one `::`
 * run-of-zeros compression, and §2.2's alternative form for the last 32 bits,
 * `x:x:x:x:x:x:d.d.d.d`, whose dotted-quad tail is held to the strict `dec-octet` grammar `!ipv4`
 * is read by -- so the leniency `ipv4.ts` shuts out does not return through an embedded tail.
 *
 * **Unlike `ipv4.ts`'s decimal octets, a hex group's own leading zeros are fine.** RFC 4291
 * §2.2 defines a group as "one to four hexadecimal digits" -- a digit-*count* restriction, not a
 * leading-zero prohibition the way RFC 3986's decimal `dec-octet` has one -- so
 * `"0000:0000:0000:0000:0000:0000:0000:0001"` is exactly as valid as `"::1"`, just not the
 * canonical spelling: RFC 5952 governs canonical *output*, which is what `write` gives -- lower
 * case, no leading zero in a group, the longest run of two or more zero groups (the first, on a
 * tie) compressed to `::`, and an IPv4-mapped address with its dotted tail.
 *
 * **Zone identifiers (`%eth0`, RFC 4007) need no special-case rejection.** `%` is simply not in
 * this grammar's character set at all, so a zone suffix fails as an ordinary malformed group --
 * matching core.tn's own exclusion of them from the `!ipv6` contract.
 *
 * `within`/`excluding` are enforced the way `ipv4.ts`'s own TSDoc describes, against this
 * family's 128-bit address width.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import {
  ipv6AddressFromBytes,
  ipv6AddressToBytes,
  tryParseIpv6Address,
} from '../../internet/index.js';
import type { Ipv6Type } from '../../schema/meta/atoms-network.js';
import type { Ipv6Address } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { checkNetworkAdmitted, parseNetworkList } from './cidrParsing.js';
import { quote } from '../../unicode-units/index.js';

/**
 * RFC 4291 §2.2's full text representation. Returns the 16 address bytes, or `undefined` if
 * `text` is not that production.
 */
export function parseIpv6Bytes(text: string): Uint8Array | undefined {
  const address = tryParseIpv6Address(text);
  return address === undefined ? undefined : ipv6AddressToBytes(address);
}

/**
 * Builds the `AtomType` for one fully-parameterised `ipv6_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'ipv6'` for §5.5's unconstrained `ipv6 => !ipv6_type {}`.
 */
export function createIpv6Parser(typeRef: string, constraints: Ipv6Type): AtomType<Ipv6Address> {
  const within = parseNetworkList(constraints.within, 128);
  const excluding = parseNetworkList(constraints.excluding, 128);

  function read(token: AtomToken): Ipv6Address {
    const text = token.text;
    const address = tryParseIpv6Address(text);
    if (address === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid IPv6 address -- expected RFC 4291 §2.2's text representation (§5.5)`,
        'an IPv6 address',
      );
    }
    checkNetworkAdmitted(typeRef, text, address, within, excluding);
    return { kind: 'ipv6', octets: ipv6AddressToBytes(address) };
  }

  /** RFC 5952's form, as `!host` writes an IPv6 address: one text for each value. */
  function write(value: Ipv6Address): string {
    return ipv6AddressFromBytes(value.octets);
  }

  return { read, write };
}
