import type { RestrictionLevel, ScriptCombination } from '../unicode/restriction-level.js';
import type { Unicode } from '../unicode/version.js';

/**
 * [TSON-DATA] §8.2 mechanism 3: a UTS #39 §5.2 restriction level applied over a **unit** of a
 * name.
 *
 * {@link RestrictionUnit} is the axis §8.2 adds on top of the level, orthogonal to it: whether
 * the check applies to a name's whole text or to each `_`/`-` delimited segment of it
 * separately. The two axes are independent. Per-segment `HIGHLY_RESTRICTIVE` and whole-name
 * `MODERATELY_RESTRICTIVE` are incomparable, the first admitting `id_пользователя` (Latin and
 * Cyrillic, never inside one word) while refusing Latin+Devanagari, the second the reverse, so
 * a single ordered knob cannot express both.
 */

/**
 * §8.2's one refinement over UTS #39 §5.2: which slice of a name a level is checked against.
 * `_`/`-` are word separators in a name and ordinary characters in a value (§8.2 "Values"), so
 * this axis applies to names only.
 */
export type RestrictionUnit =
  /** The level applies to the name's complete text. */
  | 'WHOLE_NAME'
  /** The level applies to each `_`/`-` delimited segment independently. */
  | 'PER_SEGMENT';

/** §8.2's RECOMMENDED default level. */
export const DEFAULT_RESTRICTION_LEVEL: RestrictionLevel = 'HIGHLY_RESTRICTIVE';

/** §8.2's RECOMMENDED default unit: the whole name, not per-segment. */
export const DEFAULT_RESTRICTION_UNIT: RestrictionUnit = 'WHOLE_NAME';

/** No admitted combinations: every `core/policy.ts` default. */
export const NO_PERMITTED_SCRIPTS: readonly ScriptCombination[] = [];

/**
 * Whether `text` satisfies `level` applied over `unit`, by `unicode`'s version: UTS #39 §5.2's
 * script conditions (`Unicode.admits`), refined by §8.2's unit distinction.
 *
 * `'WHOLE_NAME'` checks `text` as one unit. `'PER_SEGMENT'` splits at the characters `separates`
 * names, checking each non-empty segment independently and skipping empty ones: a leading,
 * trailing or doubled separator is not a script-mixing problem.
 *
 * `separates` (default `_` and `-`) names the characters that divide a name into segments: an
 * identifier profile supplies its own, since a character the profile adds is its punctuation and
 * the profile, not the policy, knows which they are.
 *
 * `permittedScripts` is the policy's own admission (§8.2 mechanism 3's relaxation device): a
 * unit one of these combinations covers satisfies `level` whatever `level` alone would say.
 */
export function satisfiesRestrictionLevel(
  unicode: Unicode,
  text: string,
  level: RestrictionLevel = DEFAULT_RESTRICTION_LEVEL,
  unit: RestrictionUnit = DEFAULT_RESTRICTION_UNIT,
  permittedScripts: readonly ScriptCombination[] = NO_PERMITTED_SCRIPTS,
  separates: (codePoint: number) => boolean = isDefaultSeparator,
): boolean {
  if (level === 'MINIMALLY_RESTRICTIVE' || level === 'UNRESTRICTED') return true;
  if (unit === 'WHOLE_NAME') return unicode.admits(level, text, permittedScripts);

  let start = 0;
  for (let i = 0; i <= text.length;) {
    const codePoint = i < text.length ? (text.codePointAt(i) ?? -1) : -1;
    const width = codePoint > 0xffff ? 2 : 1;
    if (codePoint !== -1 && !separates(codePoint)) {
      i += width;
      continue;
    }
    if (i > start && !unicode.admits(level, text.slice(start, i), permittedScripts)) return false;
    i += width;
    start = i;
  }
  return true;
}

/** `_` and `-`: the separators of §8.2's per-segment unit when no identifier profile says otherwise. */
function isDefaultSeparator(codePoint: number): boolean {
  return codePoint === 0x5f /* _ */ || codePoint === 0x2d; /* - */
}
