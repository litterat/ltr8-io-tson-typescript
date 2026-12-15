/**
 * Parses and validates against meta.tn's `mac_type` constructor (§5.5's `!mac` atom, EUI-48 per
 * RFC 9542). A pure format check (§5.2: "the remaining atoms are pure format checks") --
 * {@link MacType} carries only its RFC pin, so there are no facets to apply.
 *
 * **The grammar is the internet library's**: six pairs of hexadecimal digits separated
 * throughout by `:` or throughout by `-`. Mixing separators (`AA-BB:CC-DD:EE-FF`) is refused: the
 * two forms are alternatives, not a character class.
 *
 * **Host value is {@link MacAddress}'s six raw octets, not the authored text**, the same choice
 * `ipv4.ts`/`ipv6.ts` make for their own addresses.
 *
 * **The consequence: `write` cannot reproduce the authored separator or letter case.** core.tn
 * nominates no canonical form, and a MAC's six octets carry no separator-choice or case bit of
 * their own, so `write` here picks one spelling -- lowercase hex, colon-separated, matching the
 * form core.tn's own `@doc` treats as primary ("The colon form must be quoted; the hyphen form
 * may be written unquoted", stating the colon form first). A value read from
 * `"AA-BB-CC-DD-EE-FF"` therefore writes back as `"aa:bb:cc:dd:ee:ff"` -- the same octets, a
 * different (but equally valid, per this atom's own grammar) spelling. The spelling is this atom's
 * own: the library writes RFC 9542's notation, upper case and hyphen-separated, which is not it.
 */

import { TsonAtomParseError } from '../../core/errors.js';
import { tryParseEui48 } from '../../internet/index.js';
import type { MacType } from '../../schema/meta/atoms-network.js';
import type { MacAddress } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { quote } from '../../unicode-units/index.js';

function toLowercaseHexPair(byte: number): string {
  return byte.toString(16).padStart(2, '0');
}

/** `read`'s inverse: lowercase hex pairs joined by `:`, the one spelling this atom writes. */
export function formatMac(octets: Uint8Array): string {
  return Array.from(octets, toLowercaseHexPair).join(':');
}

/**
 * Builds the `AtomType` for one fully-parameterised `mac_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'mac'` for §5.5's unconstrained `mac => !mac_type {}`.
 */
export function createMacParser(typeRef: string, _constraints: MacType): AtomType<MacAddress> {
  function read(token: AtomToken): MacAddress {
    const text = token.text;
    const octets = tryParseEui48(text);
    if (octets === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid MAC address -- expected RFC 9542's EUI-48 form, six hex octets ` +
          `separated consistently by ':' or by '-' (§5.5)`,
        'an EUI-48 MAC address',
      );
    }
    return { octets };
  }

  function write(value: MacAddress): string {
    return formatMac(value.octets);
  }

  return { read, write };
}
