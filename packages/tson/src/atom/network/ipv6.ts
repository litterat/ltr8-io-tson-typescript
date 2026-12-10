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
 * canonical spelling (RFC 5952 governs canonical *output*, not input acceptance).
 *
 * **Zone identifiers (`%eth0`, RFC 4007) need no special-case rejection.** `%` is simply not in
 * this grammar's character set at all, so a zone suffix fails as an ordinary malformed group --
 * matching core.tn's own exclusion of them from the `!ipv6` contract.
 *
 * `within`/`excluding` are enforced the way `ipv4.ts`'s own TSDoc describes, against this
 * family's 128-bit address width.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import { ipv6AddressToBytes, tryParseIpv6Address } from '../../internet/index.js';
import type { Ipv6Type } from '../../schema/meta/atoms-network.js';
import type { Ipv6Address } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { addressBlock, checkNetworkAdmitted, isSubnetOf, parseNetworkList } from './cidrParsing.js';

const GROUP_COUNT = 8;

/**
 * RFC 4291 §2.2's full text representation. Returns the 16 address bytes, or `undefined` if
 * `text` is not that production.
 */
export function parseIpv6Bytes(text: string): Uint8Array | undefined {
  const address = tryParseIpv6Address(text);
  return address === undefined ? undefined : ipv6AddressToBytes(address);
}

/**
 * `read`'s inverse: the uncompressed, full 8-group form, each group's leading zeros stripped, so
 * `"2001:db8::1"` writes back as `"2001:db8:0:0:0:0:0:1"`. It is this atom's own spelling and not
 * the library's, which writes RFC 5952's: still valid per {@link parseIpv6Bytes}'s grammar, just
 * not the shortest legal spelling, and a value reads back to the same sixteen octets either way.
 */
export function formatIpv6(bytes: Uint8Array): string {
  const groups: string[] = [];
  for (let i = 0; i < GROUP_COUNT; i += 1) {
    const pair = bytes.subarray(i * 2, i * 2 + 2);
    const value = pair.reduce((accumulator, byte) => (accumulator << 8) | byte, 0);
    groups.push(value.toString(16));
  }
  return groups.join(':');
}

/**
 * Builds the `AtomType` for one fully-parameterised `ipv6_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'ipv6'` for §5.5's unconstrained `ipv6 => !ipv6_type {}`.
 */
export function createIpv6Parser(typeRef: string, constraints: Ipv6Type): AtomType<Ipv6Address> {
  const within = parseNetworkList(constraints.within, parseIpv6Bytes);
  const excluding = parseNetworkList(constraints.excluding, parseIpv6Bytes);

  function read(token: AtomToken): Ipv6Address {
    const text = token.text;
    const octets = parseIpv6Bytes(text);
    if (octets === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `'${text}' is not a valid IPv6 address -- expected RFC 4291 §2.2's text representation (§5.5)`,
        'an IPv6 address',
      );
    }
    checkNetworkAdmitted(typeRef, text, addressBlock(octets), within, excluding, 128, isSubnetOf);
    return { kind: 'ipv6', octets };
  }

  function write(value: Ipv6Address): string {
    return formatIpv6(value.octets);
  }

  return { read, write };
}
