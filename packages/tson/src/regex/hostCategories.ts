import { REGEX_CATEGORIES } from './regexCategory.js';

/**
 * The two-letter categories in the order the host is asked about them: the three that hold most
 * of the code space first, so that a caller walking all of it asks about three for most code
 * points rather than about twenty-nine.
 */
const PROBES: readonly string[] = /* @__PURE__ */ ['Cn', 'Lo', 'Co'].concat(
  REGEX_CATEGORIES.filter(
    (name) => name.length === 2 && name !== 'Cn' && name !== 'Lo' && name !== 'Co',
  ),
);

let tests: readonly RegExp[] | undefined;

/** Answers already given, as an index into {@link PROBES} plus one, in pages of 256 code points. */
const pages = new Map<number, Uint8Array>();

/**
 * The host's own General_Category of `codePoint` as its two-letter alias: the source of general
 * categories a pattern is judged by when its caller passes none. A surrogate, and a number that
 * is no code point, is `Cs`.
 *
 * ECMAScript offers the property only as a `\p{gc=..}` escape of its own regular expressions, so
 * the host is asked about one category after another until one holds the code point, and the
 * answer is kept: each code point is asked about once, and what is kept is a byte for each code
 * point of each page of 256 an input has reached.
 *
 * Which Unicode version answers is the host's. A caller for whom two hosts must agree passes a
 * source of its own.
 */
export function hostGeneralCategory(codePoint: number): string {
  if (
    !Number.isInteger(codePoint) ||
    codePoint < 0 ||
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  ) {
    return 'Cs';
  }
  let page = pages.get(codePoint >> 8);
  if (page === undefined) {
    page = new Uint8Array(256);
    pages.set(codePoint >> 8, page);
  }
  let probe = page[codePoint & 0xff] ?? 0;
  if (probe === 0) {
    probe = ask(codePoint) + 1;
    page[codePoint & 0xff] = probe;
  }
  // Every scalar value has one of the 29, so a probe always answers.
  return PROBES[probe - 1] ?? 'Cn';
}

function ask(codePoint: number): number {
  tests ??= PROBES.map((name) => new RegExp(`^\\p{gc=${name}}$`, 'u'));
  const text = String.fromCodePoint(codePoint);
  return tests.findIndex((test) => test.test(text));
}
