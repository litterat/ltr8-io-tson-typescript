/**
 * The configured parsers of addresses and of networks: each reads a value of one family and
 * judges it against the options it was made with. A parser is frozen, holds no state a call
 * changes, and is safe to share.
 */

import {
  addressOctets,
  addressText,
  readAddress,
  type InternetAddress,
  type Ipv4Address,
  type Ipv6Address,
} from './address.js';
import { familyOctets, scanAddress } from './addressGrammar.js';
import {
  bitsContain,
  bitsContainNetwork,
  bitsHostZero,
  cidrSyntaxError,
  familyOf,
  frozenCidrRefusal,
  networkBits,
  readNetwork,
  type CidrNetwork,
  type Ipv4Network,
  type Ipv6Network,
  type NetworkBits,
} from './cidr.js';
import {
  CidrConstraintError,
  InternetAddressConstraintError,
  InternetAddressSyntaxError,
  type AddressFamily,
  type CidrConstraint,
  type CidrRefusal,
  type InternetAddressConstraint,
  type InternetAddressRefusal,
} from './errors.js';
import { requireString } from './quote.js';

/**
 * What is wrong with options that make no parser:
 *
 * - `EMPTY`: `within` or `schemes` is an empty list, which admits nothing.
 * - `OUT_OF_RANGE`: the option's value, or the entry of its list at
 *   {@link OptionViolation.index}, is not one the option can have: a prefix length outside the
 *   family's, or a network of the other family.
 * - `CONFLICT`: the option and {@link OptionViolation.other} admit no value between them:
 *   `minPrefix` above `maxPrefix`.
 */
export type OptionRule = 'EMPTY' | 'OUT_OF_RANGE' | 'CONFLICT';

/** One reason options make no parser, as frozen plain data. */
export interface OptionViolation<Option extends string> {
  /** What is wrong. */
  readonly rule: OptionRule;
  /** The option at fault, named as the options object spells it. */
  readonly option: Option;
  /** For `CONFLICT`: the option it admits no value with. Absent otherwise. */
  readonly other?: Option;
  /** Where the fault is one entry of a list option: that entry's index in the list. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

/**
 * The options of an address parser, each unset until given. A list is the set it holds: an empty
 * `within` admits no address, so no parser is made with it, and an empty `excluding` excludes
 * none.
 */
export interface InternetAddressParserOptions<N extends CidrNetwork> {
  /** The networks an address must lie inside one of; unset, every address is admitted. */
  readonly within?: readonly N[];
  /** The networks an address must lie inside none of. */
  readonly excluding?: readonly N[];
}

/**
 * An address parser's options as resolved: every one stated, each list frozen, `within` empty
 * where it is unset, no parser holding an empty one.
 */
export interface ResolvedInternetAddressParserOptions<N extends CidrNetwork> {
  readonly within: readonly N[];
  readonly excluding: readonly N[];
}

/**
 * Reads an address of one family and judges it against the networks it must lie within and those
 * it must not. An address must lie inside at least one `within` network where that list is
 * given, and inside none of the `excluding` networks, which carve holes out of `within`. `within`
 * is judged first.
 */
export interface InternetAddressParser<A extends InternetAddress, N extends CidrNetwork> {
  /**
   * The address `text` names, if the options admit it.
   *
   * @throws InternetAddressSyntaxError if the text is not an address of the family
   * @throws InternetAddressConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => A;
  /** The address `text` names, or `undefined` where it is not one or an option refuses it. */
  readonly tryParse: (text: string) => A | undefined;
  /** Whether {@link parse} would return an address. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return an address: where the text is not an address of the family, the reason
   * and the index an `InternetAddressSyntaxError` states, and where it is and an option refuses
   * it, the constraint and the address an `InternetAddressConstraintError` states. The answer is
   * frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => InternetAddressRefusal | undefined;
  /** The first option `address` breaks, or `undefined` where every one admits it. */
  readonly violation: (address: A) => InternetAddressConstraint | undefined;
  /** The options as resolved. */
  readonly options: ResolvedInternetAddressParserOptions<N>;
}

function familyLabel(family: AddressFamily): string {
  return family === 'IPV4' ? 'IPv4' : 'IPv6';
}

function list(value: unknown, option: string): readonly unknown[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new TypeError(`${option} must be an array of networks`);
  }
  return value as readonly unknown[];
}

/**
 * The entries of a list of networks as bits, `undefined` where the list is unset, and what is
 * wrong with each that is none. An empty `within` admits nothing, which no parser is made to do.
 */
function networkList<Option extends string>(
  family: AddressFamily,
  option: Option,
  value: unknown,
  violations: OptionViolation<Option>[],
): NetworkBits[] | undefined {
  const entries = list(value, option);
  if (entries === undefined) return undefined;
  if (option === 'within' && entries.length === 0) {
    violations.push(
      Object.freeze({
        rule: 'EMPTY',
        option,
        message: 'within is empty, so the parser would admit nothing',
      }),
    );
  }
  const networks: NetworkBits[] = [];
  for (const [index, entry] of entries.entries()) {
    if (typeof entry !== 'string') {
      throw new TypeError(`${option} must hold networks`);
    }
    const read = readNetwork(familyOf(entry), entry);
    if (!('prefix' in read)) {
      throw new TypeError(`${option} must hold networks`);
    }
    if (read.family !== family) {
      violations.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option,
          index,
          message: `${option} holds ${entry}, which is not an ${familyLabel(family)} network`,
        }),
      );
    } else {
      networks.push(read);
    }
  }
  return networks;
}

function anyContainsAddress(networks: readonly NetworkBits[], octets: Uint8Array): boolean {
  for (const network of networks) {
    if (bitsContain(network.prefix, network.prefixLength, octets)) return true;
  }
  return false;
}

function addressOptionViolations(
  family: AddressFamily,
  options: InternetAddressParserOptions<CidrNetwork>,
): OptionViolation<'within' | 'excluding'>[] {
  const violations: OptionViolation<'within' | 'excluding'>[] = [];
  networkList(family, 'within', options.within, violations);
  networkList(family, 'excluding', options.excluding, violations);
  return violations;
}

function addressParser(
  family: AddressFamily,
  options: InternetAddressParserOptions<CidrNetwork>,
): InternetAddressParser<InternetAddress, CidrNetwork> {
  const violations: OptionViolation<'within' | 'excluding'>[] = [];
  const within = networkList(family, 'within', options.within, violations);
  const excluding = networkList(family, 'excluding', options.excluding, violations);
  const first = violations[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const unconstrained = within === undefined && (excluding ?? []).length === 0;

  function judge(octets: Uint8Array): InternetAddressConstraint | undefined {
    if (within !== undefined && !anyContainsAddress(within, octets)) return 'WITHIN';
    return anyContainsAddress(excluding ?? [], octets) ? 'EXCLUDING' : undefined;
  }

  return Object.freeze({
    parse(text: string): InternetAddress {
      const read = readAddress(family, text);
      if (!(read instanceof Uint8Array)) {
        throw new InternetAddressSyntaxError(family, read.reason, read.index, text);
      }
      const address = addressText(family, read);
      const broken = judge(read);
      if (broken !== undefined) {
        throw new InternetAddressConstraintError(broken, address, text);
      }
      return address;
    },
    tryParse(text: string): InternetAddress | undefined {
      if (typeof text !== 'string') return undefined;
      const read = readAddress(family, text);
      return read instanceof Uint8Array && judge(read) === undefined
        ? addressText(family, read)
        : undefined;
    },
    isValid(text: string): boolean {
      if (typeof text !== 'string') return false;
      if (unconstrained) {
        return scanAddress(family, text, 0, text.length, undefined) === undefined;
      }
      const read = readAddress(family, text);
      return read instanceof Uint8Array && judge(read) === undefined;
    },
    refusal(text: string): InternetAddressRefusal | undefined {
      const read = readAddress(family, text);
      if (!(read instanceof Uint8Array)) {
        return Object.freeze(read);
      }
      const broken = judge(read);
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, address: addressText(family, read) });
    },
    violation(address: InternetAddress): InternetAddressConstraint | undefined {
      requireString(address, 'address');
      return judge(addressOctets(family, address));
    },
    options: Object.freeze({
      within: Object.freeze([...(options.within ?? [])]),
      excluding: Object.freeze([...(options.excluding ?? [])]),
    }),
  });
}

/**
 * Every reason `options` makes no IPv4 address parser, in the order they are found: an empty
 * `within`, a `within` entry of the other family, then an `excluding` entry of it. Empty where a
 * parser can be made.
 *
 * @throws TypeError if a list is not an array, or an entry is not a network
 */
export function ipv4AddressOptionViolations(
  options: InternetAddressParserOptions<Ipv4Network> = {},
): readonly OptionViolation<'within' | 'excluding'>[] {
  return Object.freeze(addressOptionViolations('IPV4', options));
}

/**
 * A parser of IPv4 addresses that lie within or outside networks. With no option set it reads
 * every IPv4 address, as `parseIpv4Address` does.
 *
 * @throws RangeError at the first of {@link ipv4AddressOptionViolations}
 * @throws TypeError if a list is not an array, or an entry is not a network
 */
export function ipv4AddressParser(
  options: InternetAddressParserOptions<Ipv4Network> = {},
): InternetAddressParser<Ipv4Address, Ipv4Network> {
  return addressParser('IPV4', options) as InternetAddressParser<Ipv4Address, Ipv4Network>;
}

/**
 * Every reason `options` makes no IPv6 address parser, in the order they are found: an empty
 * `within`, a `within` entry of the other family, then an `excluding` entry of it. Empty where a
 * parser can be made.
 *
 * @throws TypeError if a list is not an array, or an entry is not a network
 */
export function ipv6AddressOptionViolations(
  options: InternetAddressParserOptions<Ipv6Network> = {},
): readonly OptionViolation<'within' | 'excluding'>[] {
  return Object.freeze(addressOptionViolations('IPV6', options));
}

/**
 * A parser of IPv6 addresses that lie within or outside networks. With no option set it reads
 * every IPv6 address, as `parseIpv6Address` does.
 *
 * @throws RangeError at the first of {@link ipv6AddressOptionViolations}
 * @throws TypeError if a list is not an array, or an entry is not a network
 */
export function ipv6AddressParser(
  options: InternetAddressParserOptions<Ipv6Network> = {},
): InternetAddressParser<Ipv6Address, Ipv6Network> {
  return addressParser('IPV6', options) as InternetAddressParser<Ipv6Address, Ipv6Network>;
}

/**
 * The options of a network parser, each unset until given. A list is the set it holds: an empty
 * `within` admits no network, so no parser is made with it, and an empty `excluding` excludes
 * none.
 */
export interface CidrNetworkParserOptions<N extends CidrNetwork> {
  /** The shortest prefix length admitted: the widest network. */
  readonly minPrefix?: number;
  /** The longest prefix length admitted: the narrowest network. */
  readonly maxPrefix?: number;
  /** The networks a network must be a subnet of one of; unset, every network is admitted. */
  readonly within?: readonly N[];
  /** The networks a network must overlap none of. */
  readonly excluding?: readonly N[];
}

/**
 * A network parser's options as resolved: the bounds as given, each list stated and frozen,
 * `within` empty where it is unset, no parser holding an empty one.
 */
export interface ResolvedCidrNetworkParserOptions<N extends CidrNetwork> {
  readonly minPrefix?: number;
  readonly maxPrefix?: number;
  readonly within: readonly N[];
  readonly excluding: readonly N[];
}

/**
 * Reads a network of one family and judges it against the options, in this order: its host bits
 * must be zero, always; its prefix length must lie within `minPrefix` and `maxPrefix` where they
 * are set; it must be a subnet of at least one `within` network where that list is given; and
 * it must overlap none of the `excluding` networks. Overlap and not containment, so that a
 * network wider than an excluded one cannot carry it in.
 */
export interface CidrNetworkParser<N extends CidrNetwork> {
  /**
   * The network `text` names, if the options admit it.
   *
   * @throws CidrSyntaxError if the text is not a network of the family
   * @throws CidrConstraintError if it is one and is refused, its host bits included
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => N;
  /** The network `text` names, or `undefined` where it is not one or is refused. */
  readonly tryParse: (text: string) => N | undefined;
  /** Whether {@link parse} would return a network. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return a network: where the text is not a network of the family, the reason,
   * the index and the address's own refusal a `CidrSyntaxError` states, and where it is and is
   * refused, its host bits included, the constraint and the network a `CidrConstraintError`
   * states. The answer is frozen.
   *
   * @throws TypeError if `input` is not a string
   */
  readonly refusal: (input: string) => CidrRefusal | undefined;
  /** The first constraint `network` breaks, or `undefined` where it breaks none. */
  readonly violation: (network: N) => CidrConstraint | undefined;
  /** The options as resolved. */
  readonly options: ResolvedCidrNetworkParserOptions<N>;
}

type CidrOption = 'minPrefix' | 'maxPrefix' | 'within' | 'excluding';

function bound(value: unknown, option: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number') {
    throw new TypeError(`${option} must be a number`);
  }
  return value;
}

function checkBound(
  family: AddressFamily,
  option: 'minPrefix' | 'maxPrefix',
  value: number | undefined,
  violations: OptionViolation<CidrOption>[],
): void {
  const bits = familyOctets(family) * 8;
  if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > bits)) {
    violations.push(
      Object.freeze({
        rule: 'OUT_OF_RANGE',
        option,
        message:
          `${option} ${String(value)} is outside 0-${String(bits)}, the prefix lengths of an ` +
          `${familyLabel(family)} network`,
      }),
    );
  }
}

interface CidrJudgement {
  readonly violations: OptionViolation<CidrOption>[];
  readonly minPrefix: number | undefined;
  readonly maxPrefix: number | undefined;
  readonly within: NetworkBits[] | undefined;
  readonly excluding: NetworkBits[];
}

function cidrOptions(
  family: AddressFamily,
  options: CidrNetworkParserOptions<CidrNetwork>,
): CidrJudgement {
  const violations: OptionViolation<CidrOption>[] = [];
  const minPrefix = bound(options.minPrefix, 'minPrefix');
  const maxPrefix = bound(options.maxPrefix, 'maxPrefix');
  checkBound(family, 'minPrefix', minPrefix, violations);
  checkBound(family, 'maxPrefix', maxPrefix, violations);
  if (minPrefix !== undefined && maxPrefix !== undefined && minPrefix > maxPrefix) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'minPrefix',
        other: 'maxPrefix',
        message: `minPrefix ${String(minPrefix)} is above maxPrefix ${String(maxPrefix)}`,
      }),
    );
  }
  const within = networkList<CidrOption>(family, 'within', options.within, violations);
  const excluding =
    networkList<CidrOption>(family, 'excluding', options.excluding, violations) ?? [];
  return { violations, minPrefix, maxPrefix, within, excluding };
}

function cidrParser(
  family: AddressFamily,
  options: CidrNetworkParserOptions<CidrNetwork>,
): CidrNetworkParser<CidrNetwork> {
  const { violations, minPrefix, maxPrefix, within, excluding } = cidrOptions(family, options);
  const first = violations[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }

  function judge(network: NetworkBits): CidrConstraint | undefined {
    if (!bitsHostZero(network)) return 'ZERO_HOST_BITS';
    if (minPrefix !== undefined && network.prefixLength < minPrefix) return 'MIN_PREFIX';
    if (maxPrefix !== undefined && network.prefixLength > maxPrefix) return 'MAX_PREFIX';
    if (within !== undefined && !within.some((outer) => bitsContainNetwork(outer, network))) {
      return 'WITHIN';
    }
    const overlaps = excluding.some(
      (other) => bitsContainNetwork(other, network) || bitsContainNetwork(network, other),
    );
    return overlaps ? 'EXCLUDING' : undefined;
  }

  function text(network: NetworkBits): CidrNetwork {
    return `${addressText(family, network.prefix)}/${String(network.prefixLength)}` as CidrNetwork;
  }

  return Object.freeze({
    parse(input: string): CidrNetwork {
      const read = readNetwork(family, input);
      if (!('prefix' in read)) {
        throw cidrSyntaxError(family, read, input);
      }
      const network = text(read);
      const broken = judge(read);
      if (broken !== undefined) {
        throw new CidrConstraintError(broken, network, input);
      }
      return network;
    },
    tryParse(input: string): CidrNetwork | undefined {
      if (typeof input !== 'string') return undefined;
      const read = readNetwork(family, input);
      return 'prefix' in read && judge(read) === undefined ? text(read) : undefined;
    },
    isValid(input: string): boolean {
      if (typeof input !== 'string') return false;
      const read = readNetwork(family, input);
      return 'prefix' in read && judge(read) === undefined;
    },
    refusal(input: string): CidrRefusal | undefined {
      const read = readNetwork(family, input);
      if (!('prefix' in read)) {
        return frozenCidrRefusal(read);
      }
      const broken = judge(read);
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, network: text(read) });
    },
    violation(network: CidrNetwork): CidrConstraint | undefined {
      const bits = networkBits(network);
      if (bits.family !== family) {
        throw new TypeError(`not an ${familyLabel(family)} network`);
      }
      return judge(bits);
    },
    options: Object.freeze({
      ...(minPrefix === undefined ? {} : { minPrefix }),
      ...(maxPrefix === undefined ? {} : { maxPrefix }),
      within: Object.freeze([...(options.within ?? [])]),
      excluding: Object.freeze([...(options.excluding ?? [])]),
    }),
  });
}

/**
 * Every reason `options` makes no IPv4 network parser, in the order they are found: `minPrefix`
 * outside 0 to 32, `maxPrefix` outside it, `minPrefix` above `maxPrefix`, an empty `within`, a
 * `within` entry of the other family, then an `excluding` entry of it. Empty where a parser can
 * be made.
 *
 * @throws TypeError if a bound is not a number, a list is not an array, or an entry is not a
 *   network
 */
export function ipv4NetworkOptionViolations(
  options: CidrNetworkParserOptions<Ipv4Network> = {},
): readonly OptionViolation<CidrOption>[] {
  return Object.freeze(cidrOptions('IPV4', options).violations);
}

/**
 * A parser of IPv4 networks, which judges host bits and the options it is given. With no option
 * set it reads every IPv4 network whose host bits are zero.
 *
 * @throws RangeError at the first of {@link ipv4NetworkOptionViolations}
 * @throws TypeError if a bound is not a number, a list is not an array, or an entry is not a
 *   network
 */
export function ipv4NetworkParser(
  options: CidrNetworkParserOptions<Ipv4Network> = {},
): CidrNetworkParser<Ipv4Network> {
  return cidrParser('IPV4', options) as CidrNetworkParser<Ipv4Network>;
}

/**
 * Every reason `options` makes no IPv6 network parser, in the order they are found: `minPrefix`
 * outside 0 to 128, `maxPrefix` outside it, `minPrefix` above `maxPrefix`, an empty `within`, a
 * `within` entry of the other family, then an `excluding` entry of it. Empty where a parser can
 * be made.
 *
 * @throws TypeError if a bound is not a number, a list is not an array, or an entry is not a
 *   network
 */
export function ipv6NetworkOptionViolations(
  options: CidrNetworkParserOptions<Ipv6Network> = {},
): readonly OptionViolation<CidrOption>[] {
  return Object.freeze(cidrOptions('IPV6', options).violations);
}

/**
 * A parser of IPv6 networks, which judges host bits and the options it is given. With no option
 * set it reads every IPv6 network whose host bits are zero.
 *
 * @throws RangeError at the first of {@link ipv6NetworkOptionViolations}
 * @throws TypeError if a bound is not a number, a list is not an array, or an entry is not a
 *   network
 */
export function ipv6NetworkParser(
  options: CidrNetworkParserOptions<Ipv6Network> = {},
): CidrNetworkParser<Ipv6Network> {
  return cidrParser('IPV6', options) as CidrNetworkParser<Ipv6Network>;
}
