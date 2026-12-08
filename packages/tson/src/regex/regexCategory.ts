import { showCodePoints } from './errors.js';

/**
 * The Unicode general categories RFC 9485's grammar admits in `\p{..}` and `\P{..}`: the seven
 * one-letter groups and their two-letter subcategories, without `Cs`, which the RFC's character
 * ranges leave out. Each name is the case-sensitive token of the grammar.
 */
export const REGEX_CATEGORIES = [
  'L',
  'Lu',
  'Ll',
  'Lt',
  'Lm',
  'Lo',
  'M',
  'Mn',
  'Mc',
  'Me',
  'N',
  'Nd',
  'Nl',
  'No',
  'P',
  'Pc',
  'Pd',
  'Ps',
  'Pe',
  'Pi',
  'Pf',
  'Po',
  'Z',
  'Zs',
  'Zl',
  'Zp',
  'S',
  'Sm',
  'Sc',
  'Sk',
  'So',
  'C',
  'Cc',
  'Cf',
  'Cn',
  'Co',
] as const;

/** One of {@link REGEX_CATEGORIES}. */
export type RegexCategory = (typeof REGEX_CATEGORIES)[number];

/**
 * A source of general categories: a function from a code point to its General_Category as the
 * two-letter alias the Unicode Character Database gives it (`Lu`, `Nd`, `Cn` and so on). The
 * vocabulary is Unicode's own, so the owner of a table and this engine need not name each other's
 * types.
 *
 * The function must be pure and total over every Unicode scalar value. It is called only while a
 * pattern is matched, only when a category escape, alone or in a class, is tested against a code
 * point of the input; it may be called more than once for one code point and not at all for
 * another, and it is never asked about a surrogate. An answer that is not one of the 29
 * two-letter categories a scalar value can have makes the match throw a `RangeError`: `Cs`, a
 * one-letter group and any other value alike. An error the function throws propagates from the
 * match.
 */
export type GeneralCategorySource = (codePoint: number) => string;

/**
 * The 29 two-letter categories as one bit each. Thirty-six names would not fit the 32 bits a
 * JavaScript bitwise operation has, and the 29 do: a one-letter group is the bits of its members.
 */
const LEAF_BITS: ReadonlyMap<string, number> = new Map(
  REGEX_CATEGORIES.filter((name) => name.length === 2).map((name, index) => [name, 1 << index]),
);

/** Every {@link LEAF_BITS} bit: the mask of a set every scalar value is in. */
export const ALL_CATEGORIES: number = [...LEAF_BITS.values()].reduce((all, bit) => all | bit, 0);

/** By name: a two-letter category's own bit, a one-letter group's members' bits. */
const MASKS: ReadonlyMap<string, number> = new Map(
  REGEX_CATEGORIES.map((name) => {
    let mask = 0;
    for (const [leaf, bit] of LEAF_BITS) {
      if (leaf.startsWith(name)) mask |= bit;
    }
    return [name, mask];
  }),
);

/** Whether `name` is a category the grammar admits, as written and in its own case. */
export function isRegexCategory(name: string): name is RegexCategory {
  return MASKS.has(name);
}

/** The two-letter categories `category` covers, as bits: itself, or the members of its group. */
export function categoryMask(category: RegexCategory): number {
  return MASKS.get(category) ?? 0;
}

/**
 * The bit of the two-letter category holding `codePoint`, asking `generalCategory` once.
 *
 * A source is asked only about Unicode scalar values, an input holding a lone surrogate being
 * refused before any test, and no scalar value is a surrogate in any Unicode version. So `Cs` is
 * refused as an answer, as is any value that is no two-letter category.
 *
 * @throws RangeError if the source's answer is not one of the 29 two-letter categories.
 */
export function categoryBitOf(codePoint: number, generalCategory: GeneralCategorySource): number {
  // Typed for what a caller's function can return at run time rather than for what its
  // signature promises: the answer is data from outside this engine.
  const answer: unknown = generalCategory(codePoint);
  const bit = typeof answer === 'string' ? LEAF_BITS.get(answer) : undefined;
  if (bit === undefined) {
    const returned =
      typeof answer === 'string'
        ? `'${showCodePoints(answer)}'`
        : `a value of type ${typeof answer}`;
    const at = codePoint.toString(16).toUpperCase().padStart(4, '0');
    throw new RangeError(
      `the general category source returned ${returned} for U+${at}, which is not a two-letter` +
        ' general category other than Cs',
    );
  }
  return bit;
}
