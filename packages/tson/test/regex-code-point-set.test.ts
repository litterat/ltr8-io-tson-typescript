import { describe, expect, it } from 'vitest';
import { parseRegex } from '../src/regex/index.js';
import { type CharClass, parseIRegex } from '../src/regex/parse.js';
import { REGEX_CATEGORIES } from '../src/regex/regexCategory.js';
import { type Random, onASmallStack, random } from './regex-helpers.js';

const LEAVES = REGEX_CATEGORIES.filter((name) => name.length === 2);

/** The category each code point is given: a pseudo-random one, the same on every host. */
function source(codePoint: number): string {
  return LEAVES[(codePoint * 31 + (codePoint >> 3)) % LEAVES.length] ?? 'Cn';
}

/** Where random members are drawn from: each a run of class characters, so ranges overlap and adjoin often. */
const WINDOWS: readonly (readonly [low: number, high: number])[] = [
  [0x61, 0x7a],
  [0x100, 0x17f],
  [0x1f600, 0x1f64f],
  [0x10fff0, 0x10ffff],
];

function windowAt(rnd: Random): readonly [number, number] {
  return WINDOWS[rnd.nextInt(WINDOWS.length)] ?? [0x61, 0x7a];
}

function member(rnd: Random): number {
  const [low, high] = windowAt(rnd);
  return low + rnd.nextInt(high - low + 1);
}

function windowOf(codePoint: number): readonly [number, number] {
  const found = WINDOWS.find(([low, high]) => codePoint >= low && codePoint <= high);
  if (found === undefined) throw new Error(codePoint.toString(16));
  return found;
}

function randomClass(rnd: Random): string {
  let out = '[';
  if (rnd.nextBoolean()) out += '^';
  const count = 1 + rnd.nextInt(rnd.nextInt(4) === 0 ? 60 : 8);
  for (let i = 0; i < count; i++) {
    switch (rnd.nextInt(5)) {
      case 0:
        out += `${rnd.nextBoolean() ? '\\p{' : '\\P{'}${REGEX_CATEGORIES[rnd.nextInt(REGEX_CATEGORIES.length)] ?? 'L'}}`;
        break;
      case 1:
        out += String.fromCodePoint(member(rnd));
        break;
      default: {
        const low = member(rnd);
        const high = Math.min(low + rnd.nextInt(rnd.nextBoolean() ? 4 : 40), windowOf(low)[1]);
        out += `${String.fromCodePoint(low)}-${String.fromCodePoint(high)}`;
      }
    }
  }
  return `${out}]`;
}

/** Whether `cp` is in `cc`, judged one member at a time from {@link source}'s two-letter names. */
function naive(cc: CharClass, cp: number): boolean {
  const name = source(cp);
  let any = false;
  for (const m of cc.members) {
    switch (m.kind) {
      case 'literal':
        any ||= m.codePoint === cp;
        break;
      case 'class-range':
        any ||= m.low <= cp && cp <= m.high;
        break;
      case 'category-escape':
        any ||= m.complement !== name.startsWith(m.category);
        break;
    }
  }
  return any !== cc.negated;
}

/**
 * A character class is tested in its compiled form: in time and stack independent of its length,
 * shared by every copy a quantifier makes, and agreeing with the class read member by member.
 */
describe('a compiled I-Regexp character class', () => {
  /** 1,000 members repeated 99,999 times: one class among the copies, where one each would take gigabytes. */
  it('is compiled once however often a quantifier repeats it', () => {
    let members = '';
    for (let i = 0; i < 1000; i++) members += String.fromCodePoint(0x20000 + i);
    const regex = parseRegex(`([${members}]?){99999}`);
    expect(
      regex.matches(String.fromCodePoint(0x20000).repeat(3) + String.fromCodePoint(0x203e7)),
    ).toBe(true);
    expect(regex.matches(String.fromCodePoint(0x203e8))).toBe(false);
  });

  /** A million members, half a million ranges after merging, tested on a small stack. */
  it('of a million members matches on a small stack', () => {
    let body = '';
    for (let i = 0; i < 1_000_000; i++) body += String.fromCodePoint(0x10000 + 2 * (i % 500_000));
    const members = parseRegex(`[${body}]`);
    const others = parseRegex(`[^${body}]`);
    onASmallStack(() => {
      for (const cp of [0x10000, 0x10000 + 2 * 250_000, 0x10000 + 2 * 499_999]) {
        expect(members.matches(String.fromCodePoint(cp))).toBe(true);
        expect(members.matches(String.fromCodePoint(cp + 1))).toBe(false);
        expect(others.matches(String.fromCodePoint(cp))).toBe(false);
        expect(others.matches(String.fromCodePoint(cp + 1))).toBe(true);
      }
      expect(members.matches('a')).toBe(false);
    });
  }, 30_000);

  /**
   * Random classes of literals, overlapping, nested and adjacent ranges, categories and their
   * complements, negated or not, each tested at every member's edges and at random code points
   * and compared with the class read member by member.
   */
  it('agrees with its members', () => {
    const rnd = random(9485);
    let members = 0;
    let matched = 0;
    let tested = 0;
    for (let c = 0; c < 2000; c++) {
      const pattern = randomClass(rnd);
      const cc = parseIRegex(pattern) as CharClass;
      const regex = parseRegex(pattern, source);
      const probes: number[] = [];
      for (const m of cc.members) {
        if (m.kind === 'literal') probes.push(m.codePoint - 1, m.codePoint, m.codePoint + 1);
        if (m.kind === 'class-range') probes.push(m.low - 1, m.low, m.high, m.high + 1);
      }
      for (let i = 0; i < 20; i++) probes.push(member(rnd));
      for (const cp of probes) {
        if (cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) continue;
        const expected = naive(cc, cp);
        expect(regex.matches(String.fromCodePoint(cp)), `${pattern} at U+${cp.toString(16)}`).toBe(
          expected,
        );
        matched += expected ? 1 : 0;
        tested++;
      }
      members += cc.members.length;
    }
    expect(members).toBeGreaterThan(10_000);
    expect(matched).toBeGreaterThan(tested / 5);
    expect(matched).toBeLessThan((tested * 4) / 5);
  });
});
