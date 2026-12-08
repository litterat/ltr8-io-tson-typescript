import type { CategoryEscape, CharClass } from './parse.js';
import {
  ALL_CATEGORIES,
  type GeneralCategorySource,
  categoryBitOf,
  categoryMask,
} from './regexCategory.js';

/** Whether a code point of the input passes: what a consuming instruction of the program asks. */
export type CodePointTest = (codePoint: number) => boolean;

/**
 * A character class or category escape in the form a match tests: its characters and ranges as
 * sorted, disjoint, non-adjacent ranges, its categories as one set of bits. A test is a binary
 * search and at most one question to the category source, whatever the class's length, and a
 * class repeated by a quantifier shares one test among its copies.
 *
 * The categories are one mask over the two-letter categories: `\p{X}` adds the categories of `X`
 * and `\P{X}` adds every category but those, since a code point outside `X` is exactly one whose
 * own category is among the rest.
 */
export function codePointSetOf(
  node: CharClass | CategoryEscape,
  generalCategory: GeneralCategorySource,
): CodePointTest {
  if (node.kind === 'category-escape') {
    const mask = maskOf(node);
    return (codePoint) => (mask & categoryBitOf(codePoint, generalCategory)) !== 0;
  }

  // A range packed as low * 2^21 + high sorts by its low end; a code point needs 21 bits, and
  // the 42 of a packed range are exact in a double.
  const packed = new Float64Array(node.members.length);
  let count = 0;
  let mask = 0;
  for (const member of node.members) {
    switch (member.kind) {
      case 'literal':
        packed[count++] = member.codePoint * 0x200000 + member.codePoint;
        break;
      case 'class-range':
        packed[count++] = member.low * 0x200000 + member.high;
        break;
      case 'category-escape':
        mask |= maskOf(member);
        break;
    }
  }
  const sorted = packed.subarray(0, count).sort();

  const lows = new Int32Array(count);
  const highs = new Int32Array(count);
  let ranges = 0;
  for (const range of sorted) {
    const low = Math.floor(range / 0x200000);
    const high = range % 0x200000;
    const last = highs[ranges - 1];
    if (last !== undefined && low <= last + 1) {
      highs[ranges - 1] = Math.max(last, high);
    } else {
      lows[ranges] = low;
      highs[ranges] = high;
      ranges++;
    }
  }

  const negated = node.negated;
  const top = ranges - 1;
  return (codePoint) => {
    let low = 0;
    let high = top;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (codePoint < (lows[mid] ?? 0)) {
        high = mid - 1;
      } else if (codePoint > (highs[mid] ?? 0)) {
        low = mid + 1;
      } else {
        return !negated;
      }
    }
    // A class naming no category never asks the source.
    const inCategories = mask !== 0 && (mask & categoryBitOf(codePoint, generalCategory)) !== 0;
    return negated !== inCategories;
  };
}

function maskOf(escape: CategoryEscape): number {
  const mask = categoryMask(escape.category);
  return escape.complement ? ALL_CATEGORIES & ~mask : mask;
}
