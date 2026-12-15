/**
 * The CIDR mechanics `cidr4.ts` and `cidr6.ts` share: reading a network's text through the
 * internet library, the family-range and host-bits rules, and the `minPrefix`/`maxPrefix`
 * facets. Neither family owns them, so they sit here rather than on one of the two parsers with
 * the other reaching across for them.
 *
 * **The split between a parse failure and a validation failure is §5.5's own, not a choice made
 * here**: "A token that does not match the named format is a resolver error; a CIDR prefix
 * length outside the address family's range is a validation error, as is an address whose host
 * bits are nonzero under the stated prefix length." So a malformed prefix is a
 * {@link TsonAtomParseError} and an out-of-range one is a {@link TsonAtomValidationError}, both
 * thrown by {@link readNetworkText}, even though both concern the same handful of characters. A
 * prefix length is one to three digits with no leading zero: a longer run is a shape failure
 * rather than an out-of-range value, which keeps every plausible authoring slip (`/33` on IPv4,
 * `/129` on IPv6) inside §5.5's validation category, where the spec puts it.
 *
 * **`within`/`excluding` are asked two questions [TSON-SCHEMA] §5.5 states, over the internet
 * library's network algebra** (`networkContains`, `networkOverlaps`, `networkHalves`):
 *
 * - *Per value* ({@link checkNetworkAdmitted}, consulted by
 *   `ipv4.ts`/`ipv6.ts`/`cidr4.ts`/`cidr6.ts`'s own `read`): does this one address or network
 *   satisfy the declared pair?
 * - *Per schema* ({@link admitsSomeValue}, consulted by `../../compiler/atomChecks.ts`): do the
 *   declared `within`/`excluding` lists -- and, for a network family, the prefix bounds -- between
 *   them admit *any* value at all? §5.5 requires this decided exactly, never pairwise: CIDR
 *   blocks nest or are disjoint and never partly overlap, so {@link admitsSomeValue} walks a
 *   prefix tree, pruning a subtree the moment some `excluding` block swallows it whole, rather
 *   than comparing each `within`/`excluding` pair in isolation -- the tiling case ([TSON-SCHEMA]
 *   §5.5's own `10.0.0.0/9` + `10.128.0.0/9` covering `10.0.0.0/8`) is exactly what a pairwise
 *   check misses and this one does not, since neither half is checked against the whole.
 *
 * A list is the set it holds (§5.5): an absent `within` admits every value, an empty one none,
 * and an empty `excluding` excludes nothing. An entry is read once, into the library's network
 * value, and every question after that is the library's.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import {
  ALL_IPV4_NETWORK,
  ALL_IPV6_NETWORK,
  type CidrNetwork,
  type InternetAddress,
  type Ipv4Network,
  type Ipv6Network,
  ipv4NetworkRefusal,
  ipv6NetworkRefusal,
  networkContains,
  networkHalves,
  networkHostBitsAreZero,
  networkOverlaps,
  networkPrefixLength,
  tryParseIpv4Address,
  tryParseIpv6Address,
  tryParseIpv4Network,
  tryParseIpv6Network,
} from '../../internet/index.js';
import { quote } from '../../unicode-units/index.js';

/** The network `text` spells in the family of that width, or `undefined` where it is none. */
function tryParseNetwork(text: string, addressBits: 32 | 128): CidrNetwork | undefined {
  return addressBits === 32 ? tryParseIpv4Network(text) : tryParseIpv6Network(text);
}

/**
 * Reads a `!cidr4`/`!cidr6` token's text through the internet library, and sorts its refusals
 * into §5.5's two categories. Text that is not a network at all -- no single `/`, an address the
 * family's grammar refuses, a prefix length that is not one to three digits with no leading zero
 * -- is the caller's `malformed` parse error. A well-formed prefix length above the family's
 * width, after a well-formed address, is a validation error: the library reports it as syntax,
 * a prefix the family cannot express being no network, and §5.5 names it a constraint. The
 * network answered keeps its host bits as written, for {@link validateNetwork} to judge.
 */
export function readNetworkText(
  typeRef: string,
  text: string,
  addressBits: 32,
  malformed: (typeRef: string, text: string) => TsonAtomParseError,
): Ipv4Network;
export function readNetworkText(
  typeRef: string,
  text: string,
  addressBits: 128,
  malformed: (typeRef: string, text: string) => TsonAtomParseError,
): Ipv6Network;
export function readNetworkText(
  typeRef: string,
  text: string,
  addressBits: 32 | 128,
  malformed: (typeRef: string, text: string) => TsonAtomParseError,
): CidrNetwork {
  const network = tryParseNetwork(text, addressBits);
  if (network !== undefined) return network;
  // The library is asked why only once it has refused, and makes no error of its own.
  const refused = addressBits === 32 ? ipv4NetworkRefusal(text) : ipv6NetworkRefusal(text);
  if (refused === undefined) {
    throw new TsonInternalError(`'${typeRef}': a text refused as a network has no refusal`);
  }
  if (refused.reason === 'PREFIX_ABOVE_WIDTH') {
    const addressText = text.slice(0, refused.index - 1);
    const wellFormed =
      addressBits === 32
        ? tryParseIpv4Address(addressText) !== undefined
        : tryParseIpv6Address(addressText) !== undefined;
    if (wellFormed) {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} has prefix length ${text.slice(refused.index)}, outside the family range 0-${String(addressBits)}`,
        `>= 0 and <= ${String(addressBits)}`,
      );
    }
  }
  throw malformed(typeRef, text);
}

/**
 * §5.5's host-bits rule and then `cidr4_type`/`cidr6_type`'s own prefix facets, in that order,
 * over a network {@link readNetworkText} read: its prefix length is within the family's range,
 * which is the rule that comes before these and without which the host-bits question is
 * meaningless.
 */
export function validateNetwork(
  typeRef: string,
  text: string,
  network: CidrNetwork,
  minPrefix: number | undefined,
  maxPrefix: number | undefined,
): void {
  const prefixLength = networkPrefixLength(network);
  if (!networkHostBitsAreZero(network)) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} has nonzero host bits under prefix length ${String(prefixLength)} -- the value ` +
        `is a network, so every bit beyond the prefix must be zero`,
      'zero host bits beyond the prefix',
    );
  }
  if (minPrefix !== undefined && prefixLength < minPrefix) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} has prefix length ${String(prefixLength)}, less than the minimum ${String(minPrefix)}`,
      `>= ${String(minPrefix)}`,
    );
  }
  if (maxPrefix !== undefined && prefixLength > maxPrefix) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} has prefix length ${String(prefixLength)}, more than the maximum ${String(maxPrefix)}`,
      `<= ${String(maxPrefix)}`,
    );
  }
}

// ── `within`/`excluding` value space ([TSON-SCHEMA] §5.5) ─────────────────────────────────────

/**
 * A network in CIDR text ("address/prefix") of the family `addressBits` names, held to the same
 * standard §5.5 holds a `!cidr4`/`!cidr6` *value* to -- the family's own grammar, the prefix
 * within the family's range, and zero host bits beyond it. `undefined` for anything else, which
 * is what lets a `within`/`excluding` entry that isn't itself a valid network surface as a
 * schema-load coherence violation rather than a silent no-op constraint.
 */
export function parseNetwork(text: string, addressBits: 32 | 128): CidrNetwork | undefined {
  const network = tryParseNetwork(text, addressBits);
  return network !== undefined && networkHostBitsAreZero(network) ? network : undefined;
}

/**
 * Reads every entry of a `within`/`excluding` list with {@link parseNetwork}, silently dropping
 * any that don't parse, and keeps an absent list absent. Safe to drop rather than throw: an entry
 * that isn't itself a valid network is a schema-load coherence violation
 * (`../../compiler/atomChecks.ts`'s own network coherence check parses the same list and reports
 * it there), so a schema an author can actually load never reaches this function with one --
 * this is the read-time half of that one invariant, not a second enforcement of it.
 */
export function parseNetworkList(texts: readonly string[], addressBits: 32 | 128): CidrNetwork[];
export function parseNetworkList(
  texts: readonly string[] | undefined,
  addressBits: 32 | 128,
): CidrNetwork[] | undefined;
export function parseNetworkList(
  texts: readonly string[] | undefined,
  addressBits: 32 | 128,
): CidrNetwork[] | undefined {
  if (texts === undefined) return undefined;
  const networks: CidrNetwork[] = [];
  for (const text of texts) {
    const network = parseNetwork(text, addressBits);
    if (network !== undefined) networks.push(network);
  }
  return networks;
}

/**
 * §5.5's per-value ADDRESS/NETWORK rule: `candidate` must lie inside (an address) or be a subnet
 * of (a network) at least one `within` network where that list is given, and must lie inside
 * (an address) or overlap (a network) none of `excluding` -- "overlap, not containment, so a
 * wider value cannot smuggle an excluded block through". Throws the shared
 * {@link TsonAtomValidationError} shape either family's `read` reports under.
 */
export function checkNetworkAdmitted(
  typeRef: string,
  text: string,
  candidate: InternetAddress | CidrNetwork,
  within: readonly CidrNetwork[] | undefined,
  excluding: readonly CidrNetwork[],
): void {
  if (within !== undefined && !within.some((network) => networkContains(network, candidate))) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} lies inside none of the declared 'within' networks (§5.5)`,
      "inside at least one declared 'within' network",
    );
  }
  const network = candidate.includes('/');
  if (
    excluding.some((exclude) =>
      network
        ? networkOverlaps(exclude, candidate as CidrNetwork)
        : networkContains(exclude, candidate),
    )
  ) {
    throw new TsonAtomValidationError(
      typeRef,
      `${quote(text)} lies inside a declared 'excluding' network (§5.5)`,
      "outside every declared 'excluding' network",
    );
  }
}

/**
 * Does `block` -- restricted to the prefix range `[lowPrefix, highPrefix]` -- contain a value not
 * covered by `excluding`? The exact, non-pairwise walk [TSON-SCHEMA] §5.5 requires: `block` is
 * refused outright the moment some `excluding` entry contains it whole (every descendant would
 * inherit that containment), accepted the moment no `excluding` entry reaches inside it at all
 * (nothing left to avoid, so any prefix in range will do), and otherwise split into its halves
 * and asked again of each with only the `excluding` entries that still fall inside it -- so a
 * covering pair such as `10.0.0.0/9` + `10.128.0.0/9` is caught by exhausting *both* halves of
 * `10.0.0.0/8`, never by comparing one `excluding` entry against `within` in isolation. Recursion
 * terminates within the address width: each split strictly narrows both the block and the
 * `excluding` entries that can still matter to it.
 */
function admitsWithin(
  block: CidrNetwork,
  excluding: readonly CidrNetwork[],
  lowPrefix: number,
  highPrefix: number,
  addressBits: number,
): boolean {
  const prefixLength = networkPrefixLength(block);
  if (prefixLength > highPrefix) return false;
  // Blocks nest or are disjoint and never partly overlap, so an exclusion meeting this block either
  // contains it -- removing it whole -- or lies strictly inside it. Everything else is irrelevant
  // to this block and must be dropped before the emptiness question is asked, or a hole somewhere
  // else in the address space would force a split this block never needed.
  if (excluding.some((exclude) => networkContains(exclude, block))) return false;
  const inside = excluding.filter((exclude) => networkContains(block, exclude));
  if (inside.length === 0) {
    return Math.max(prefixLength, lowPrefix) <= highPrefix;
  }
  // A hole strictly inside means this block is not admissible as a value itself, but one of its
  // halves may be. A single-address block has no halves.
  if (prefixLength >= addressBits) return false;
  return networkHalves(block).some((half) =>
    admitsWithin(half, inside, lowPrefix, highPrefix, addressBits),
  );
}

/**
 * Why the pair admits nothing, where it admits nothing -- §5.5 asks for this by name: "The
 * diagnostic SHOULD say which cause it found -- an exclusion covering everything permitted, or the
 * largest block the bounds leave -- since the two want different edits."
 *
 * The two are told apart exactly, by asking the same question twice: with the prefix bounds
 * dropped, an `excluding` list that still covers every `within` block is the exclusion cause, and
 * one that no longer does means the bounds were what closed the space.
 */
export function whyNoValue(
  within: readonly CidrNetwork[] | undefined,
  excluding: readonly CidrNetwork[],
  lowPrefix: number,
  highPrefix: number,
  addressBits: 32 | 128,
): 'excluded' | 'prefix-bounds' | undefined {
  if (admitsSomeValue(within, excluding, lowPrefix, highPrefix, addressBits)) return undefined;
  return admitsSomeValue(within, excluding, 0, addressBits, addressBits)
    ? 'prefix-bounds'
    : 'excluded';
}

/**
 * §5.5's schema-load obligation: does the declared `within`/`excluding` pair -- with a candidate's
 * own prefix length bounded to `[lowPrefix, highPrefix]` -- admit at least one value? An absent
 * `within` is the whole of the family's address space, and an empty one admits nothing. An address
 * family calls this with `lowPrefix === highPrefix === addressBits`, since an address is a
 * single-point block; a network family passes its own `minPrefix`/`maxPrefix`, defaulted to
 * `0`/`addressBits`.
 */
export function admitsSomeValue(
  within: readonly CidrNetwork[] | undefined,
  excluding: readonly CidrNetwork[],
  lowPrefix: number,
  highPrefix: number,
  addressBits: 32 | 128,
): boolean {
  const roots = within ?? [addressBits === 32 ? ALL_IPV4_NETWORK : ALL_IPV6_NETWORK];
  return roots.some((root) => admitsWithin(root, excluding, lowPrefix, highPrefix, addressBits));
}
