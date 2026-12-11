/**
 * The network atom families' resolved constraint vocabularies (§9): IPv4/IPv6 addresses, their
 * CIDR-network counterparts, EUI-48 MAC addresses, host names, hosts and media types. meta.tn
 * declares the constructors and `net.tn` their instances.
 */
import type { TypeBase } from './typedef.js';

/**
 * meta.tn's `ipv4_type` constructor (IPv4 address constraint vocabulary, RFC 3986's
 * `IPv4address` production): CIDR-text network allow/deny lists.
 *
 * `spec` is a bare string, not a richer URI type, matching every other
 * externally-cited-document field in this package. Each list is the set it holds, each entry CIDR
 * text carried exactly as written and uninterpreted by this shape (§5.5). `within` is absent
 * where no list is given, which admits every address, and an empty `within` admits none, which
 * the schema does not load with. `excluding` is `[]` where it is absent, an empty list excluding
 * nothing.
 *
 * Same shape as {@link Cidr4Type} minus `minPrefix`/`maxPrefix` — an address, not a network,
 * has no prefix length.
 *
 * Also an {@link Atom} variant: `ipv4 => !ipv4_type {}` is a constructor-application
 * instance (§5.5) whose resolved body is this shape with `spec` pinned, `within` absent and
 * `excluding` empty.
 */
export interface Ipv4Type extends TypeBase {
  readonly kind: 'ipv4_type';
  readonly spec: string;
  readonly within?: readonly string[];
  readonly excluding: readonly string[];
}

/**
 * meta.tn's `ipv6_type` constructor (IPv6 address constraint vocabulary, RFC 4291) —
 * {@link Ipv4Type}'s exact IPv6 counterpart, same shape and the same reading of
 * `within`/`excluding`, different RFC citation.
 *
 * Also an {@link Atom} variant: `ipv6 => !ipv6_type {}` is a constructor-application
 * instance (§5.5) whose resolved body is this shape with `spec` pinned, `within` absent and
 * `excluding` empty.
 */
export interface Ipv6Type extends TypeBase {
  readonly kind: 'ipv6_type';
  readonly spec: string;
  readonly within?: readonly string[];
  readonly excluding: readonly string[];
}

/**
 * meta.tn's `cidr4_type` constructor (IPv4-network constraint vocabulary, RFC 4632):
 * prefix-length bounds (0-32, meta.tn's own `@doc` names this the family's range) plus
 * CIDR-text network lists.
 *
 * `spec` is a bare string, not a richer URI type, for the reason {@link Ipv4Type}'s own note
 * gives. `within`/`excluding` are read as {@link Ipv4Type}'s are: an absent `within` admits every
 * network and an empty one none, and `excluding` is `[]` where it is absent.
 *
 * Also an {@link Atom} variant: `cidr4 => !cidr4_type {}` is a constructor-application
 * instance (§5.5) whose resolved body is this shape with `spec` pinned, both prefix bounds and
 * `within` absent, and `excluding` empty.
 */
export interface Cidr4Type extends TypeBase {
  readonly kind: 'cidr4_type';
  readonly spec: string;
  readonly minPrefix?: bigint;
  readonly maxPrefix?: bigint;
  readonly within?: readonly string[];
  readonly excluding: readonly string[];
}

/**
 * meta.tn's `cidr6_type` constructor (IPv6-network constraint vocabulary, RFC 4291) —
 * {@link Cidr4Type}'s exact IPv6 counterpart, same shape, different RFC citation and
 * prefix-length family range (0-128 instead of 0-32, not enforced by this value model
 * either way).
 *
 * Also an {@link Atom} variant: `cidr6 => !cidr6_type {}` is a constructor-application
 * instance (§5.5) whose resolved body is this shape with `spec` pinned, both prefix bounds and
 * `within` absent, and `excluding` empty.
 */
export interface Cidr6Type extends TypeBase {
  readonly kind: 'cidr6_type';
  readonly spec: string;
  readonly minPrefix?: bigint;
  readonly maxPrefix?: bigint;
  readonly within?: readonly string[];
  readonly excluding: readonly string[];
}

/**
 * meta.tn's `mac_type` constructor (EUI-48 MAC address, RFC 9542) — deliberately bare
 * beyond the RFC pin (I/G-/U/L-bit predicates and OUI vendor prefixes were considered and
 * rejected as niche by the reference implementation's own schema doc comment).
 *
 * `spec` is a bare string, not a richer URI type, for the reason {@link Ipv4Type}'s own note
 * gives.
 *
 * Also an {@link Atom} variant: `mac => !mac_type {}` is a constructor-application instance
 * (§5.5) whose resolved body is this shape with `spec` pinned.
 */
export interface MacType extends TypeBase {
  readonly kind: 'mac_type';
  readonly spec: string;
}

/**
 * meta.tn's `hostname_type` constructor (host name constraint vocabulary, RFC 5890 to RFC 5893
 * over RFC 1123's labels): a domain name in LDH, A-label or U-label form, in any mix. `allowIdn`
 * false admits only names with no internationalized label, in either spelling; it defaults to
 * `true` and a refinement may only withdraw it.
 *
 * Also an {@link Atom} variant: `hostname => !hostname_type {}` is an instance whose resolved
 * body is this shape with `spec` pinned and `allowIdn` true.
 */
export interface HostnameType extends TypeBase {
  readonly kind: 'hostname_type';
  readonly spec: string;
  readonly allowIdn: boolean;
}

/**
 * meta.tn's `host_type` constructor (RFC 3987's `ihost` profiled to DNS): a host name as
 * `hostname_type` has it, an IPv4 address, or an IPv6 address with or without brackets. No facet
 * beyond the pinned `spec`.
 */
export interface HostType extends TypeBase {
  readonly kind: 'host_type';
  readonly spec: string;
}

/**
 * meta.tn's `media_type_type` constructor (RFC 6838 media types with RFC 9110 §8.3.1
 * parameters). `allowParameters` admits parameters, false by default; `types` lists the top-level
 * types admitted and `suffixes` the RFC 6839 structured suffixes, each absent meaning
 * unrestricted. A refinement withdraws `allowParameters` and shrinks `types` and `suffixes`; it
 * never widens them.
 */
export interface MediaTypeType extends TypeBase {
  readonly kind: 'media_type_type';
  readonly spec: string;
  readonly allowParameters: boolean;
  readonly types?: readonly string[];
  readonly suffixes?: readonly string[];
}
