import {
  hostScriptIds,
  scriptExtensionsOf,
  SCRIPT_BOPOMOFO,
  SCRIPT_COMMON,
  SCRIPT_CYRILLIC,
  SCRIPT_GREEK,
  SCRIPT_HAN,
  SCRIPT_HANGUL,
  SCRIPT_HIRAGANA,
  SCRIPT_INHERITED,
  SCRIPT_KATAKANA,
  SCRIPT_LATIN,
  type ScriptId,
} from './script.js';
import type { UnicodeVersion } from './version-tables.js';

/**
 * UTS #39 §5.1's resolved script set and §5.2's restriction levels over it, by one Unicode
 * version's rules: the writing systems §5.1 augments a set with in the revision of UTS #39 for
 * that version, and the Recommended scripts of UAX #31 Table 5 for that version. Each
 * character's `Script_Extensions` is the host's.
 *
 * A level says which script combinations a text may mix. The levels are computed from data the
 * Unicode Consortium does not freeze, so a verdict can change with the Unicode version: nothing
 * here says whether a text is valid, only whether it meets a level under a stated version.
 */

/** UTS #39 §5.2's six restriction levels, tightest first. */
export type RestrictionLevel =
  /** Every character in the ASCII range. */
  | 'ASCII_ONLY'
  /**
   * ASCII-only, or single-script by §5.1: the characters' augmented script sets share a script,
   * a Common or Inherited character sharing every one. Han with kana shares Jpan, and from
   * Unicode 18.0 Latin with Han shares Hntl.
   */
  | 'SINGLE_SCRIPT'
  /** Single Script, or covered by Latin+Jpan, Latin+Hanb or Latin+Kore. */
  | 'HIGHLY_RESTRICTIVE'
  /**
   * Highly Restrictive, or covered by Latin and one other Recommended script (UAX #31 Table 5,
   * as it stands for the version) except Cyrillic and Greek.
   */
  | 'MODERATELY_RESTRICTIVE'
  /** No script restriction. Characters must still be `Identifier_Status=Allowed`. */
  | 'MINIMALLY_RESTRICTIVE'
  /**
   * No script restriction, and characters need not be `Identifier_Status=Allowed` either: §5.2
   * is explicit that this level alone drops it, and with it the obsolete and technical
   * characters and the joiner exclusion. A caller that means "stop checking scripts" wants
   * `MINIMALLY_RESTRICTIVE`; §5.2 calls this one a diagnostic tool.
   */
  | 'UNRESTRICTED';

/** The levels, tightest first: a level admits a text exactly when the text's level is it or one before it. */
export const RESTRICTION_LEVELS: readonly RestrictionLevel[] = [
  'ASCII_ONLY',
  'SINGLE_SCRIPT',
  'HIGHLY_RESTRICTIVE',
  'MODERATELY_RESTRICTIVE',
  'MINIMALLY_RESTRICTIVE',
  'UNRESTRICTED',
];

/** Whether `level` restricts scripts at all: levels 5 and 6 do not. */
export function restrictsScripts(level: RestrictionLevel): boolean {
  return level !== 'MINIMALLY_RESTRICTIVE' && level !== 'UNRESTRICTED';
}

/**
 * Whether §5.2 also asks, at `level`, that every character be `Identifier_Status=Allowed`: every
 * level but 6. The script conditions are {@link ScriptResolution.admits}'s and this one is
 * `identifier-profile.ts`'s `restrictedCharacter`.
 */
export function restrictsCharacters(level: RestrictionLevel): boolean {
  return level !== 'UNRESTRICTED';
}

/**
 * A combination of scripts a caller admits beside a level's own, as §5.2 itself admits
 * Latin with the Japanese scripts: `['Latin', 'Cyrillic']` for a deployment that knows it is
 * Russian.
 */
export type ScriptCombination = readonly ScriptId[];

/** One Unicode version's script rules over text. */
export interface ScriptResolution {
  /**
   * The tightest level whose script conditions `text` meets: the first level at which
   * {@link admits}, with nothing also admitted, is true. Empty text, and text all ASCII, is
   * `ASCII_ONLY`. The answer is never `UNRESTRICTED`: levels 5 and 6 restrict no scripts and
   * differ in the `Identifier_Status` condition alone, which this does not judge.
   */
  readonly level: (text: string) => RestrictionLevel;

  /**
   * Whether `text` meets `level`'s script conditions (UTS #39 §5.2), or is covered by one of
   * `alsoAdmitted`. The scripts are §5.1's: each character's `Script_Extensions`, augmented with
   * the writing systems of this version's UTS #39 (Jpan, Kore, Hanb, and Hntl from 18.0), a
   * Common or Inherited character standing for every script. Single Script asks that the sets
   * meet; Highly Restrictive that the characters without Latin share Jpan, Hanb or Kore;
   * Moderately Restrictive, that they share one Recommended script other than Cyrillic and
   * Greek. A combination covers the text when it meets every character's set. A level that
   * restricts no scripts admits everything, and `ASCII_ONLY` admits ASCII alone, whatever is
   * listed.
   *
   * It judges the script conditions alone, and not that each character is
   * `Identifier_Status=Allowed`.
   */
  readonly admits: (
    level: RestrictionLevel,
    text: string,
    alsoAdmitted?: readonly ScriptCombination[],
  ) => boolean;

  /**
   * The scripts `text` is written in, for a refusal to name: the union of each character's
   * `Script_Extensions`, leaving out a character that is Common or Inherited, which stands for
   * every script. In the order first met.
   */
  readonly scripts: (text: string) => readonly ScriptId[];
}

/** UAX #31 Table 5, Recommended Scripts, as every version carried has it. */
const RECOMMENDED: readonly ScriptId[] = [
  SCRIPT_COMMON,
  SCRIPT_INHERITED,
  'Arabic',
  'Armenian',
  'Bengali',
  SCRIPT_CYRILLIC,
  'Devanagari',
  'Ethiopic',
  'Georgian',
  SCRIPT_GREEK,
  'Gujarati',
  'Gurmukhi',
  SCRIPT_HANGUL,
  SCRIPT_HAN,
  'Hebrew',
  SCRIPT_HIRAGANA,
  SCRIPT_KATAKANA,
  'Kannada',
  'Khmer',
  'Lao',
  SCRIPT_LATIN,
  'Malayalam',
  'Myanmar',
  'Oriya',
  'Sinhala',
  'Tamil',
  'Telugu',
  'Thaana',
  'Thai',
  'Tibetan',
];

/**
 * UAX #31 Table 5 as it stands for `version`. Revision 43, for Unicode 17.0, moves Bopomofo to
 * Table 7, Limited Use Scripts. The move changes no level's answer, since §5.1 augments Bopomofo
 * with Hanb, which Highly Restrictive admits beside Latin, but the table is the version's all
 * the same.
 */
export function recommendedScripts(version: UnicodeVersion): readonly ScriptId[] {
  return version === '16.0' ? [...RECOMMENDED, SCRIPT_BOPOMOFO] : RECOMMENDED;
}

/**
 * Whether §5.1 augments with Hntl, Traditional Han with Latin. UTS #39 Revision 34, for Unicode
 * 18.0, adds it; the revisions for 17.0 and earlier have Hanb, Jpan and Kore alone.
 */
function hasHntl(version: UnicodeVersion): boolean {
  return version === '18.0';
}

/** Every script: the augmented set of a character that is Common or Inherited. */
const ALL = -1n;

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) >= 0x80) return false;
  return true;
}

function isAsciiLetter(codePoint: number): boolean {
  const lower = codePoint | 0x20;
  return lower >= 0x61 && lower <= 0x7a;
}

/** How many augmented sets are kept before they are dropped and found again. */
const KEPT = 4096;

/**
 * `version`'s script rules. An augmented set is a bit mask, one bit a script the host knows and
 * one a writing system, so that a scan intersects masks.
 */
export function scriptResolution(version: UnicodeVersion): ScriptResolution {
  const ids = hostScriptIds();
  const bitOf = new Map<ScriptId, bigint>();
  ids.forEach((id, index) => bitOf.set(id, 1n << BigInt(index)));
  const writingSystem = (n: number): bigint => 1n << BigInt(ids.length + n);
  const HANB = writingSystem(0);
  const HNTL = writingSystem(1);
  const JPAN = writingSystem(2);
  const KORE = writingSystem(3);
  const hntl = hasHntl(version);
  const bit = (id: ScriptId): bigint => bitOf.get(id) ?? 0n;

  /** §5.1's augmented script set of `scripts`. */
  function augment(scripts: readonly ScriptId[]): bigint {
    if (scripts.includes(SCRIPT_COMMON) || scripts.includes(SCRIPT_INHERITED)) return ALL;
    let mask = 0n;
    for (const id of scripts) mask |= bit(id);
    if (scripts.includes(SCRIPT_HAN)) mask |= HANB | JPAN | KORE | (hntl ? HNTL : 0n);
    if (scripts.includes(SCRIPT_HIRAGANA) || scripts.includes(SCRIPT_KATAKANA)) mask |= JPAN;
    if (scripts.includes(SCRIPT_HANGUL)) mask |= KORE;
    if (scripts.includes(SCRIPT_BOPOMOFO)) mask |= HANB;
    if (hntl && scripts.includes(SCRIPT_LATIN)) mask |= HNTL;
    return mask;
  }

  const latinBit = bit(SCRIPT_LATIN);
  const latin = augment([SCRIPT_LATIN]);
  /** The writing systems Highly Restrictive admits beside Latin. */
  const beside = JPAN | HANB | KORE;
  /** The Recommended scripts Moderately Restrictive admits beside Latin. */
  let recommended = 0n;
  for (const id of recommendedScripts(version)) {
    if (
      id !== SCRIPT_LATIN &&
      id !== SCRIPT_CYRILLIC &&
      id !== SCRIPT_GREEK &&
      id !== SCRIPT_COMMON &&
      id !== SCRIPT_INHERITED
    ) {
      recommended |= bit(id);
    }
  }

  const masks = new Map<number, bigint>();

  /** The augmented script set of `codePoint`. */
  function maskOf(codePoint: number): bigint {
    if (codePoint < 0x80) return isAsciiLetter(codePoint) ? latin : ALL;
    let mask = masks.get(codePoint);
    if (mask === undefined) {
      mask = augment(scriptExtensionsOf(codePoint));
      if (masks.size >= KEPT) masks.clear();
      masks.set(codePoint, mask);
    }
    return mask;
  }

  function level(text: string): RestrictionLevel {
    if (isAscii(text)) return 'ASCII_ONLY';
    // The intersection of every augmented set, and of those without Latin: §5.2's algorithm
    // removes the entries containing Latin before it asks what covers the rest.
    let all = ALL;
    let rest = ALL;
    for (let i = 0; i < text.length;) {
      const codePoint = text.codePointAt(i) ?? 0;
      i += codePoint > 0xffff ? 2 : 1;
      const mask = maskOf(codePoint);
      if (mask === ALL) continue;
      all &= mask;
      if ((mask & latinBit) === 0n) rest &= mask;
    }
    if (all !== 0n) return 'SINGLE_SCRIPT';
    if ((rest & beside) !== 0n) return 'HIGHLY_RESTRICTIVE';
    if ((rest & recommended) !== 0n) return 'MODERATELY_RESTRICTIVE';
    return 'MINIMALLY_RESTRICTIVE';
  }

  /** Whether `combination` covers `text`, §5.1: it meets every character's augmented set. */
  function covers(combination: ScriptCombination, text: string): boolean {
    let named = 0n;
    for (const id of combination) named |= bit(id);
    for (let i = 0; i < text.length;) {
      const codePoint = text.codePointAt(i) ?? 0;
      i += codePoint > 0xffff ? 2 : 1;
      const mask = maskOf(codePoint);
      if (mask === ALL) {
        if (combination.length === 0) return false;
        continue;
      }
      if ((mask & named) === 0n) return false;
    }
    return true;
  }

  return {
    level,
    admits(wanted, text, alsoAdmitted = []) {
      if (!restrictsScripts(wanted)) return true;
      if (wanted === 'ASCII_ONLY') return isAscii(text);
      if (RESTRICTION_LEVELS.indexOf(level(text)) <= RESTRICTION_LEVELS.indexOf(wanted)) {
        return true;
      }
      return alsoAdmitted.some((combination) => covers(combination, text));
    },
    scripts(text) {
      const seen: ScriptId[] = [];
      for (let i = 0; i < text.length;) {
        const codePoint = text.codePointAt(i) ?? 0;
        i += codePoint > 0xffff ? 2 : 1;
        const extensions = scriptExtensionsOf(codePoint);
        if (extensions.includes(SCRIPT_COMMON) || extensions.includes(SCRIPT_INHERITED)) continue;
        for (const id of extensions) if (!seen.includes(id)) seen.push(id);
      }
      return seen;
    },
  };
}
