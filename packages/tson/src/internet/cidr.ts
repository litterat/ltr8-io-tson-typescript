/**
 * CIDR networks (RFC 4632 for IPv4, RFC 4291 section 2.3 for IPv6): a prefix and how many of its
 * leading bits are fixed.
 *
 * **Containment needs no interval arithmetic.** CIDR blocks are nodes of a prefix tree, so two
 * are nested or disjoint and never partially overlapping, which is why {@link networkOverlaps} is
 * exactly "one contains the other".
 *
 * **Host bits are a separate question** ({@link networkHostBitsAreZero}). `10.1.0.0/8` parses: it
 * is well-formed text naming an address and a prefix length. It is not a network in the strict
 * sense, whose every bit past the prefix is zero. Keeping the two apart is what lets a caller
 * report text that is not of the form and a value that breaks a constraint differently.
 */

import {
  addressOctets,
  addressText,
  type InternetAddress,
  type Ipv4Address,
  type Ipv6Address,
} from './address.js';
import { familyOctets, scanCidr } from './addressGrammar.js';
import {
  CidrSyntaxError,
  InternetAddressSyntaxError,
  type AddressFamily,
  type CidrSyntaxRefusal,
} from './errors.js';
import { requireString } from './quote.js';

declare const ipv4NetworkBrand: unique symbol;
declare const ipv6NetworkBrand: unique symbol;

/**
 * An IPv4 CIDR network: four prefix octets and a prefix length of 0 to 32, held as its text, the
 * prefix as an {@link Ipv4Address}, a `/` and the prefix length in decimal with no leading zero,
 * as in `192.0.2.0/24`.
 *
 * It is a string, so it is immutable, and two are the same network exactly when they are `===`:
 * each pair of prefix octets and prefix length has one such text. The prefix is kept as written,
 * host bits included, so `10.1.0.0/8` and `10.0.0.0/8` are two values. Only
 * {@link parseIpv4Network}, {@link tryParseIpv4Network}, {@link ipv4Network},
 * {@link networkHalves} and a configured parser make one.
 */
export type Ipv4Network = string & { readonly [ipv4NetworkBrand]: true };

/**
 * An IPv6 CIDR network: sixteen prefix octets and a prefix length of 0 to 128, held as its text,
 * the prefix as an {@link Ipv6Address}, a `/` and the prefix length, as in `2001:db8::/32`.
 *
 * It is a string, immutable, and two are the same network exactly when they are `===`: every
 * spelling of a network reads to one value, since the prefix is written in RFC 5952's form. The
 * prefix is kept with its host bits. Only {@link parseIpv6Network}, {@link tryParseIpv6Network},
 * {@link ipv6Network}, {@link networkHalves} and a configured parser make one.
 */
export type Ipv6Network = string & { readonly [ipv6NetworkBrand]: true };

/** A network of either family. Two of different families are never the same network. */
export type CidrNetwork = Ipv4Network | Ipv6Network;

/** The whole of IPv4: a zero prefix of length zero. */
export const ALL_IPV4_NETWORK = '0.0.0.0/0' as Ipv4Network;

/** The whole of IPv6: a zero prefix of length zero. */
export const ALL_IPV6_NETWORK = '::/0' as Ipv6Network;

/** A network as its octets and prefix length, which every question about one is asked of. */
export interface NetworkBits {
  readonly family: AddressFamily;
  readonly prefix: Uint8Array;
  readonly prefixLength: number;
}

function networkText(family: AddressFamily, prefix: Uint8Array, prefixLength: number): CidrNetwork {
  return `${addressText(family, prefix)}/${String(prefixLength)}` as CidrNetwork;
}

/** The family of a network or an address value: only IPv6 text holds a colon. */
export function familyOf(value: string): AddressFamily {
  return value.includes(':') ? 'IPV6' : 'IPV4';
}

/** The network `text` names in `family`, or the refusal. */
export function readNetwork(family: AddressFamily, text: string): NetworkBits | CidrSyntaxRefusal {
  requireString(text);
  const prefix = new Uint8Array(familyOctets(family));
  const scanned = scanCidr(family, text, 0, text.length, prefix);
  return typeof scanned === 'number' ? { family, prefix, prefixLength: scanned } : scanned;
}

function isBits(read: NetworkBits | CidrSyntaxRefusal): read is NetworkBits {
  return 'prefix' in read;
}

/** The octets and prefix length of a network value, whose text is one by construction. */
export function networkBits(network: CidrNetwork): NetworkBits {
  requireString(network, 'network');
  const read = readNetwork(familyOf(network), network);
  if (!isBits(read)) {
    throw new TypeError('not a CidrNetwork');
  }
  return read;
}

/** The error for a refusal of `text` as a network of `family`. */
export function cidrSyntaxError(
  family: AddressFamily,
  refused: CidrSyntaxRefusal,
  text: string,
): CidrSyntaxError {
  const cause =
    refused.cause === undefined
      ? undefined
      : new InternetAddressSyntaxError(
          family,
          refused.cause.reason,
          refused.cause.index,
          text.slice(0, text.indexOf('/')),
        );
  return new CidrSyntaxError(family, refused.reason, refused.index, text, cause);
}

/** A scan's refusal as it is answered to a caller: frozen, and the address's own within it. */
export function frozenCidrRefusal(refused: CidrSyntaxRefusal): CidrSyntaxRefusal {
  if (refused.cause !== undefined) Object.freeze(refused.cause);
  return Object.freeze(refused);
}

function parse(family: AddressFamily, text: string): CidrNetwork {
  const read = readNetwork(family, text);
  if (!isBits(read)) {
    throw cidrSyntaxError(family, read, text);
  }
  return networkText(family, read.prefix, read.prefixLength);
}

function tryParse(family: AddressFamily, text: string): CidrNetwork | undefined {
  if (typeof text !== 'string') return undefined;
  const read = readNetwork(family, text);
  return isBits(read) ? networkText(family, read.prefix, read.prefixLength) : undefined;
}

function isValid(family: AddressFamily, text: string): boolean {
  return (
    typeof text === 'string' &&
    typeof scanCidr(family, text, 0, text.length, undefined) === 'number'
  );
}

/** The scan's refusal of `text` as a network of `family`, frozen, with no octets written. */
function refusal(family: AddressFamily, text: string): CidrSyntaxRefusal | undefined {
  requireString(text);
  const scanned = scanCidr(family, text, 0, text.length, undefined);
  return typeof scanned === 'number' ? undefined : frozenCidrRefusal(scanned);
}

function make(family: AddressFamily, prefix: string, prefixLength: number): CidrNetwork {
  requireString(prefix, 'prefix');
  const bits = familyOctets(family) * 8;
  if (!Number.isInteger(prefixLength) || prefixLength < 0 || prefixLength > bits) {
    throw new RangeError(`prefix length ${String(prefixLength)} is outside 0-${String(bits)}`);
  }
  return networkText(family, addressOctets(family, prefix), prefixLength);
}

/**
 * Reads an IPv4 network from its text: an IPv4 address as `parseIpv4Address` reads one, a `/`,
 * and a prefix length of 0 to 32 in one to three decimal digits with no leading zero. Its host
 * bits are not judged: {@link networkHostBitsAreZero} is that question, and a configured parser
 * asks it.
 *
 * @throws CidrSyntaxError if the text is not in that form
 * @throws TypeError if `text` is not a string
 */
export function parseIpv4Network(text: string): Ipv4Network {
  return parse('IPV4', text) as Ipv4Network;
}

/** The network `text` names as {@link parseIpv4Network} reads it, or `undefined`; throws nothing. */
export function tryParseIpv4Network(text: string): Ipv4Network | undefined {
  return tryParse('IPV4', text) as Ipv4Network | undefined;
}

/** Whether {@link parseIpv4Network} would return a network; throws nothing. */
export function isValidIpv4Network(text: string): boolean {
  return isValid('IPV4', text);
}

/**
 * Why and where {@link parseIpv4Network} would refuse `text`, as data and without an error made,
 * or `undefined` where it would return a network. The answer is frozen, and is what the
 * `CidrSyntaxError` of {@link parseIpv4Network} states: the same reason and index, and, where
 * the reason is `ADDRESS`, the address's own refusal as its `cause`, data too.
 *
 * @throws TypeError if `text` is not a string
 */
export function ipv4NetworkRefusal(text: string): CidrSyntaxRefusal | undefined {
  return refusal('IPV4', text);
}

/**
 * The IPv4 network of a prefix and a prefix length, the prefix kept with whatever host bits it
 * has.
 *
 * @throws RangeError if `prefixLength` is not an integer from 0 to 32
 * @throws TypeError if `prefix` is not an `Ipv4Address`
 */
export function ipv4Network(prefix: Ipv4Address, prefixLength: number): Ipv4Network {
  return make('IPV4', prefix, prefixLength) as Ipv4Network;
}

/**
 * Reads an IPv6 network from its text: an IPv6 address as `parseIpv6Address` reads one, a `/`,
 * and a prefix length of 0 to 128 in one to three decimal digits with no leading zero. Its host
 * bits are not judged.
 *
 * @returns the network, whose text writes the prefix in RFC 5952's form whatever was read
 * @throws CidrSyntaxError if the text is not in that form
 * @throws TypeError if `text` is not a string
 */
export function parseIpv6Network(text: string): Ipv6Network {
  return parse('IPV6', text) as Ipv6Network;
}

/** The network `text` names as {@link parseIpv6Network} reads it, or `undefined`; throws nothing. */
export function tryParseIpv6Network(text: string): Ipv6Network | undefined {
  return tryParse('IPV6', text) as Ipv6Network | undefined;
}

/** Whether {@link parseIpv6Network} would return a network; throws nothing. */
export function isValidIpv6Network(text: string): boolean {
  return isValid('IPV6', text);
}

/**
 * Why and where {@link parseIpv6Network} would refuse `text`, as data and without an error made,
 * or `undefined` where it would return a network. The answer is frozen, and is what the
 * `CidrSyntaxError` of {@link parseIpv6Network} states: the same reason and index, and, where
 * the reason is `ADDRESS`, the address's own refusal as its `cause`, data too.
 *
 * @throws TypeError if `text` is not a string
 */
export function ipv6NetworkRefusal(text: string): CidrSyntaxRefusal | undefined {
  return refusal('IPV6', text);
}

/**
 * The IPv6 network of a prefix and a prefix length, the prefix kept with whatever host bits it
 * has.
 *
 * @throws RangeError if `prefixLength` is not an integer from 0 to 128
 * @throws TypeError if `prefix` is not an `Ipv6Address`
 */
export function ipv6Network(prefix: Ipv6Address, prefixLength: number): Ipv6Network {
  return make('IPV6', prefix, prefixLength) as Ipv6Network;
}

/** The network's prefix as an address of its family, host bits as the network holds them. */
export function networkPrefix(network: Ipv4Network): Ipv4Address;
export function networkPrefix(network: Ipv6Network): Ipv6Address;
export function networkPrefix(network: CidrNetwork): InternetAddress;
export function networkPrefix(network: CidrNetwork): InternetAddress {
  requireString(network, 'network');
  return network.slice(0, network.indexOf('/')) as InternetAddress;
}

/** How many leading bits of its prefix the network fixes. */
export function networkPrefixLength(network: CidrNetwork): number {
  requireString(network, 'network');
  return Number(network.slice(network.indexOf('/') + 1));
}

/** The family's address width in bits, 32 or 128, which a prefix length is bounded by. */
export function networkFamilyBits(network: CidrNetwork): 32 | 128 {
  requireString(network, 'network');
  return familyOf(network) === 'IPV4' ? 32 : 128;
}

/** Whether the leading `prefixLength` bits of `address` are the prefix's; the lengths are equal. */
export function bitsContain(
  prefix: Uint8Array,
  prefixLength: number,
  address: Uint8Array,
): boolean {
  const wholeBytes = prefixLength >> 3;
  for (let i = 0; i < wholeBytes; i++) {
    if (address[i] !== prefix[i]) return false;
  }
  const remainingBits = prefixLength & 7;
  if (remainingBits === 0) return true;
  const mask = (0xff << (8 - remainingBits)) & 0xff;
  return ((address[wholeBytes] ?? 0) & mask) === ((prefix[wholeBytes] ?? 0) & mask);
}

/** Whether `inner` lies wholly inside `outer`: the same family, as specific or more, and inside. */
export function bitsContainNetwork(outer: NetworkBits, inner: NetworkBits): boolean {
  return (
    outer.family === inner.family &&
    inner.prefixLength >= outer.prefixLength &&
    bitsContain(outer.prefix, outer.prefixLength, inner.prefix)
  );
}

/** Whether every bit past the prefix is zero. */
export function bitsHostZero(network: NetworkBits): boolean {
  const total = network.prefix.length * 8;
  // Bit by bit: at most 128 steps, and no boundary case to get wrong.
  for (let bit = network.prefixLength; bit < total; bit++) {
    if (((network.prefix[bit >> 3] ?? 0) & (0x80 >> (bit & 7))) !== 0) return false;
  }
  return true;
}

/**
 * Whether `other` lies inside `network`. An address lies inside when its leading bits, as many as
 * the prefix length, are the prefix's. A network lies wholly inside when it is at least as
 * specific, a longer or equal prefix, and its own prefix lies inside. An address or a network of
 * the other family never does.
 */
export function networkContains(
  network: CidrNetwork,
  other: InternetAddress | CidrNetwork,
): boolean {
  requireString(other, 'other');
  const outer = networkBits(network);
  if (other.includes('/')) {
    return bitsContainNetwork(outer, networkBits(other as CidrNetwork));
  }
  const family = familyOf(other);
  return (
    family === outer.family &&
    bitsContain(outer.prefix, outer.prefixLength, addressOctets(family, other))
  );
}

/** Whether the two share any address, which for nodes of a prefix tree means one contains the other. */
export function networkOverlaps(a: CidrNetwork, b: CidrNetwork): boolean {
  const first = networkBits(a);
  const second = networkBits(b);
  return bitsContainNetwork(first, second) || bitsContainNetwork(second, first);
}

/**
 * The network's two children in the prefix tree: the same addresses, split at one more bit, the
 * lower half first. It is RFC 4632's subnetting, and the step a walk that subtracts networks
 * descends by: an exclusion strictly inside this network lies wholly in one half or the other.
 *
 * @throws RangeError if the network is a single address, which has no halves
 */
export function networkHalves(network: Ipv4Network): readonly [Ipv4Network, Ipv4Network];
export function networkHalves(network: Ipv6Network): readonly [Ipv6Network, Ipv6Network];
export function networkHalves(network: CidrNetwork): readonly [CidrNetwork, CidrNetwork];
export function networkHalves(network: CidrNetwork): readonly [CidrNetwork, CidrNetwork] {
  const { family, prefix, prefixLength } = networkBits(network);
  if (prefixLength >= prefix.length * 8) {
    throw new RangeError(
      `a /${String(prefixLength)} network is a single address and has no halves`,
    );
  }
  const upper = prefix.slice();
  const at = prefixLength >> 3;
  upper[at] = (upper[at] ?? 0) | (0x80 >> (prefixLength & 7));
  return Object.freeze([
    networkText(family, prefix, prefixLength + 1),
    networkText(family, upper, prefixLength + 1),
  ] as const);
}

/**
 * Whether every bit past the prefix is zero, so that the value denotes a block and not an address
 * inside one.
 */
export function networkHostBitsAreZero(network: CidrNetwork): boolean {
  return bitsHostZero(networkBits(network));
}
