import { hostJudgement } from './host-version.js';
import { joinerPermitted, joiningControlsSatisfied } from './joining-controls.js';
import { isNfc } from './nfc.js';
import { holdsNormalization, type Normalization } from './normalization.js';
import { isDefaultIgnorable, isWhitespace } from './properties.js';
import { isIdContinue, isIdStart, isNd, isXidContinue, isXidStart } from './xid.js';

/**
 * The identifier grammar (§7.7): the profile a name — a field name, type name, annotation name,
 * parameter name, or enum member — must match, applied to the token's **fully decoded text**
 * (after unquoting, escape processing, and NFC normalisation) exactly as the number grammar
 * (§7.6) applies to a token's complete decoded text. It is not part of the token-stream grammar:
 * the lexer produces a token as an ordinary unquoted or quoted spelling, and the position that
 * knows it holds a name matches the decoded text against this profile separately.
 *
 * ```
 * identifier          = identifier-start *identifier-continue
 * identifier-start    = XID_Start
 * identifier-continue = XID_Continue / "-"
 * ```
 *
 * This is §7.1's unquoted-token profile *minus* the extensions the number grammar needs: `Nd`,
 * `-`, `+`, and `.` sit in the token profile's start set so a number can be an unquoted token, and
 * reach names only because names and values share one lexical class. Dropping `Nd` from
 * `identifier-start` is what makes an identifier never begin with a digit, and dropping `+`/`.`
 * from `identifier-continue` (keeping only `-`) is what keeps a token that merely begins like a
 * number — `42x`, `-foo`'s sign, `1.5`'s dot — out of name position. Every identifier this
 * production admits is, by construction, also a well-formed unquoted token, so no identifier ever
 * needs quoting on its own account.
 *
 * §7.7 attaches three rules on top of the bare production; this module implements two of them:
 *
 * 1. **NFC** ({@link isIdentifierText}). An identifier's text MUST be Unicode Normalization Form
 *    C. For an unquoted spelling this is already the lexer's own rule at token end (§7.2.1); this
 *    check re-states it over the name's *decoded* text so a quoted spelling at a naming position —
 *    exempt from the lexer's NFC check, which is unquoted-token-only — is still held to it here,
 *    where identity between names is defined as byte identity of the NFC text.
 * 2. **Joining controls.** ZWNJ (U+200C) and ZWJ (U+200D) are `XID_Continue`, so the production
 *    above admits them like any other continue character, matching §7.1's token profile, which
 *    admits them unconditionally. §7.7 rule 2 narrows that at naming positions: a joiner is part
 *    of an identifier only in the contexts UTS #39 §3.1.1.1 defines — conditions A1, A2 and B on
 *    the neighbouring characters' `Joining_Type`, `Canonical_Combining_Class` and
 *    `Indic_Syllabic_Category`, under the global conditions that the text be NFC and
 *    single-script. `joining-controls.ts` decides that, and {@link isIdentifierText} composes it,
 *    so the joiners are admitted where they have a shaping effect — a Persian compound, an Indic
 *    conjunct — and refused where they are invisible, which is every position in a Latin name.
 *    All three conditions are implemented: the Arabic one alone admits Persian and refuses
 *    Malayalam, which is the wrong line.
 * 3. **No reserved words.** Nothing is excluded by name — `true`, `false`, and `null` are
 *    identifiers like any other — and this needs no code: the production alone already settles
 *    it. The one thing that looks like a reserved word, the token-initial underscore claimed by
 *    the void sentinel `_` (§7.1), is not a name exclusion either. `_` is `XID_Continue` only,
 *    never `XID_Start`, so `identifier-start` already refuses it and no identifier can begin with
 *    one — `_` and `_id` fail {@link isIdentifierText} by falling straight out of the production,
 *    with no special case written for them anywhere in this module.
 *
 * §7.7 lists the naming positions this applies to as a parse error: record field names at either
 * spelling (§2.5 — quoting escapes a lexical accident, not a wider name set), annotation names and
 * type-annotation names (§7.4's `identifier` marks, resolved in the data grammar at §3.1/§3.2),
 * and every naming position of the schema grammar. Map keys are values, not names, and are never
 * matched against this profile (§2.6).
 *
 * The grammar is built only on properties the Unicode Standard has frozen, so every host at every
 * Unicode version returns the same verdict on the same text — which is what lets a
 * content-addressed schema's validity (§2.2.1) rest on it. The name-hygiene mechanisms of §8.2 do
 * depend on unstable data and are deliberately kept out of validity, and out of this module.
 */

const HYPHEN_MINUS = 0x2d;

/**
 * Whether `text` is a well-formed identifier (§7.7): the `identifier` production and all three
 * rules that sit on top of it, over `text` taken as a token's complete decoded text.
 *
 * Rule 1 is NFC. Rule 2 is the joining-control contexts of UTS #39 §3.1.1.1, delegated to
 * `joining-controls.ts`: ZWNJ and ZWJ are `XID_Continue`, so the production admits them, and what
 * keeps that safe is admitting them only where they have a shaping effect. Rule 3 needs no code —
 * the grammar excludes nothing by name, so `true`, `false` and `null` are identifiers like any
 * other, and `_` is `XID_Continue` only, so no identifier begins with one.
 *
 * Empty text is never an identifier: the production requires `identifier-start`, and there is no
 * code point to satisfy it.
 */
export function isIdentifierText(text: string): boolean {
  if (text.length === 0) return false;
  if (!isNfc(text)) return false;

  let first = true;
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    // `character` comes from iterating `text`, so it is always a well-formed single code point;
    // `codePointAt(0)` on a non-empty string is never `undefined`. The guard keeps this total
    // rather than asserting, matching the same pattern in `nfc.ts`.
    if (codePoint === undefined) return false;
    if (first) {
      if (!isXidStart(codePoint)) return false;
      first = false;
    } else if (!(isXidContinue(codePoint) || codePoint === HYPHEN_MINUS)) {
      return false;
    }
  }
  return joiningControlsSatisfied(text);
}

// ── Profiles as data (§5.5, §7.7) ─────────────────────────────────────────────────────────────

/**
 * The Unicode property an identifier profile's Start or Continue set is drawn from, before its
 * additions and exclusions. `XID` is `XID_Start`/`XID_Continue`, `ID` is `ID_Start`/`ID_Continue`,
 * `ASCII` their ASCII members (Start `A`-`Z` `a`-`z`, Continue adding `0`-`9` and `_`), and `NONE`
 * the empty set, leaving the set to the profile's own additions.
 */
export type IdentifierBase = 'XID' | 'ID' | 'ASCII' | 'NONE';

/**
 * A UAX #31 identifier profile, built from the kernel's `identifier_type` facets ([TSON-SCHEMA]
 * §5.5): the shape UAX #31's R1 default identifier syntax takes, each set drawn from a Unicode
 * property and adjusted.
 *
 * ```
 * identifier := Start Continue* (Medial Continue+)*
 * Start      := (start base    ∪ start_add)    − exclude
 * Continue   := (continue base ∪ continue_add) − exclude
 * Medial     := medial
 * ```
 *
 * A medial character stands only between two others, and never beside another medial; the set is
 * disjoint from Start and Continue, or the rule could not tell which one a character is using
 * ({@link profileIncoherence}). The text the profile judges is the family's **value**, already in
 * the profile's `normalization` form: {@link identifierViolation} refuses text not in the form
 * rather than normalising it, so the stored name equals the compared name for every caller.
 *
 * {@link NAME_PROFILE} is §7.7's: `XID_Start`, `XID_Continue ∪ { - }`, NFC. Every profile applies
 * §7.7 rule 2's join-control contexts, an invisible joiner being as much a spoofing surface in an
 * outside system's names as in the series' own.
 */
export interface IdentifierProfile {
  readonly start: IdentifierBase;
  readonly continueBase: IdentifierBase;
  /** Sorted, distinct code points: order and repetition of the facet's text mean nothing. */
  readonly startAdd: readonly number[];
  readonly continueAdd: readonly number[];
  readonly medial: readonly number[];
  readonly exclude: readonly number[];
  readonly normalization: Normalization;
}

/** The set of code points `text` holds, sorted and distinct. */
export function codePointSet(text: string | undefined): readonly number[] {
  if (text === undefined) return [];
  const set = new Set<number>();
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (codePoint !== undefined) set.add(codePoint);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * An identifier profile as it is declared: a base for each of Start and Continue, the four
 * adjusting sets as text, and the form. Each of `startAdd`, `continueAdd`, `medial` and `exclude`
 * is read as the set of code points its text holds, an absent one as the empty set.
 *
 * The parameter of {@link identifierProfileOf}, stated structurally so that any record carrying
 * these seven members is one, with no adapter -- a schema model's `identifier_type` body among
 * them.
 */
export interface IdentifierProfileDeclaration {
  readonly start: IdentifierBase;
  readonly continue: IdentifierBase;
  readonly startAdd?: string;
  readonly continueAdd?: string;
  readonly medial?: string;
  readonly exclude?: string;
  readonly normalization: Normalization;
}

/**
 * The profile `body`'s declared sets make, coherent or not: for a caller that reports
 * {@link profileIncoherence} to an author of its own. Build once per reader, not per read.
 */
export function identifierProfileOf(body: IdentifierProfileDeclaration): IdentifierProfile {
  return {
    start: body.start,
    continueBase: body.continue,
    startAdd: codePointSet(body.startAdd),
    continueAdd: codePointSet(body.continueAdd),
    medial: codePointSet(body.medial),
    exclude: codePointSet(body.exclude),
    normalization: body.normalization,
  };
}

/**
 * The profile a declaration makes, which is coherent. What is left out is UAX #31's default
 * identifier in NFC: `XID_Start`, `XID_Continue`, no addition, no exclusion.
 *
 * @throws RangeError if the profile is incoherent ({@link profileIncoherence}), its message
 *   carrying each violation's
 */
export function identifierProfile(
  declaration: Partial<IdentifierProfileDeclaration> = {},
): IdentifierProfile {
  const profile = identifierProfileOf({
    start: 'XID',
    continue: 'XID',
    normalization: 'NFC',
    ...declaration,
  });
  const problems = profileIncoherence(profile);
  if (problems.length > 0) {
    throw new RangeError(
      `an incoherent identifier profile: ${problems.map((each) => each.message).join('; ')}`,
    );
  }
  return profile;
}

/** [TSON-DATA] §7.7's profile: `XID_Start`, `XID_Continue ∪ { - }`, NFC. */
export const NAME_PROFILE: IdentifierProfile = {
  start: 'XID',
  continueBase: 'XID',
  startAdd: [],
  continueAdd: [HYPHEN_MINUS],
  medial: [],
  exclude: [],
  normalization: 'NFC',
};

const ZWNJ = 0x200c;
const ZWJ = 0x200d;

function has(set: readonly number[], codePoint: number): boolean {
  if (set.length === 0) return false;
  let low = 0;
  let high = set.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const at = set[mid] ?? 0;
    if (at === codePoint) return true;
    if (at < codePoint) low = mid + 1;
    else high = mid - 1;
  }
  return false;
}

function inBase(base: IdentifierBase, codePoint: number, start: boolean): boolean {
  switch (base) {
    case 'XID':
      return start ? isXidStart(codePoint) : isXidContinue(codePoint);
    case 'ID':
      return start ? isIdStart(codePoint) : isIdContinue(codePoint);
    case 'ASCII':
      // A number that is no code point is in no set.
      if (codePoint >>> 0 !== codePoint) return false;
      return start ? isAsciiLetter(codePoint) : isAsciiContinue(codePoint);
    case 'NONE':
      return false;
  }
}

/** `identifier_base`'s `ASCII` Start: `A`-`Z` and `a`-`z` (§7.7). */
function isAsciiLetter(codePoint: number): boolean {
  return (codePoint >= 0x41 && codePoint <= 0x5a) || (codePoint >= 0x61 && codePoint <= 0x7a);
}

/** `identifier_base`'s `ASCII` Continue: the Start set, `0`-`9` and `_` (§7.7). */
function isAsciiContinue(codePoint: number): boolean {
  return isAsciiLetter(codePoint) || (codePoint >= 0x30 && codePoint <= 0x39) || codePoint === 0x5f;
}

/** Whether `codePoint` may begin a name under `profile`. False for a number that is no code point. */
export function profileStart(profile: IdentifierProfile, codePoint: number): boolean {
  return (
    (inBase(profile.start, codePoint, true) || has(profile.startAdd, codePoint)) &&
    !has(profile.exclude, codePoint)
  );
}

/** Whether `codePoint` may follow the first character of a name under `profile`. */
export function profileContinue(profile: IdentifierProfile, codePoint: number): boolean {
  return (
    (inBase(profile.continueBase, codePoint, false) || has(profile.continueAdd, codePoint)) &&
    !has(profile.exclude, codePoint)
  );
}

/** Whether `codePoint` is medial under `profile`: it may stand only between two others. */
export function profileMedial(profile: IdentifierProfile, codePoint: number): boolean {
  return has(profile.medial, codePoint);
}

/**
 * Whether `codePoint` may stand somewhere in a name under `profile`: it is
 * {@link profileStart Start}, {@link profileContinue Continue} or {@link profileMedial medial}.
 */
export function profileAdmits(profile: IdentifierProfile, codePoint: number): boolean {
  return (
    profileStart(profile, codePoint) ||
    profileContinue(profile, codePoint) ||
    has(profile.medial, codePoint)
  );
}

/** Whether `codePoint` is one `profile` adds: in its `startAdd`, `continueAdd` or `medial`. */
export function profileAdds(profile: IdentifierProfile, codePoint: number): boolean {
  return (
    has(profile.startAdd, codePoint) ||
    has(profile.continueAdd, codePoint) ||
    has(profile.medial, codePoint)
  );
}

// ── Violations ────────────────────────────────────────────────────────────────────────────────

/** The rule a {@link Violation} is of. */
export type ViolationRule =
  /** The text is empty. */
  | 'EMPTY'
  /** The text is not in the profile's normalization form. */
  | 'NOT_NORMALIZED'
  /** The first character is not Start. */
  | 'NOT_START_CHARACTER'
  /** A ZWNJ or ZWJ stands outside the contexts UTS #39 §3.1.1.1 permits. */
  | 'JOINER_OUT_OF_CONTEXT'
  /** A medial character follows another. */
  | 'MEDIAL_AFTER_MEDIAL'
  /** A character after the first is neither Continue nor medial. */
  | 'NOT_IDENTIFIER_CHARACTER'
  /** The last character is medial. */
  | 'MEDIAL_AT_END'
  /** A character is not `Identifier_Status=Allowed` (UTS #39 §3.1). */
  | 'RESTRICTED_CHARACTER'
  /** A profile's Start set is empty. */
  | 'EMPTY_START_SET'
  /** A profile's medial character is also Start or Continue. */
  | 'MEDIAL_ALSO_START_OR_CONTINUE'
  /** A profile adds a character that renders as nothing, or as a character it is not. */
  | 'INVISIBLE_ADDITION';

/**
 * Why a text is not a name, or a profile not a profile. `rule`, `index` and `codePoint` are the
 * contract a caller routes on; `message` is for a person to read, and its wording is not.
 */
export interface Violation {
  readonly rule: ViolationRule;
  /**
   * Where in the text the character at fault stands, as a string index: what
   * `text.codePointAt(index)` takes. Absent where the rule is about the whole text, or about a
   * profile, which has no text.
   */
  readonly index?: number;
  /** The code point at fault. Absent where the rule is about no one character. */
  readonly codePoint?: number;
  readonly message: string;
}

function hex(codePoint: number): string {
  return codePoint.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * What a refusal of `codePoint` adds where `base` is a property of the host's character data:
 * the Unicode version that judged. An `ASCII` or empty base is the profile's own and no host's.
 */
function byHost(base: IdentifierBase, codePoint: number): string {
  return base === 'XID' || base === 'ID' ? hostJudgement(codePoint) : '';
}

/** Names the code point at fault rather than printing it: much of what a profile refuses is invisible. */
function at(
  rule: ViolationRule,
  text: string,
  codePoint: number,
  index: number,
  why: string,
): Violation {
  return {
    rule,
    index,
    codePoint,
    message: `'${text}': U+${hex(codePoint)} at index ${String(index)}${why}`,
  };
}

/**
 * Why `codePoint` is not Start, in `profile`'s own terms: a profile with additions or no base
 * names its Start set, since a reason given for the property alone would describe some other
 * profile's names.
 */
function whyNotStart(profile: IdentifierProfile, codePoint: number): string {
  if (has(profile.exclude, codePoint)) return ' -- this profile excludes it';
  if ((profile.start === 'XID' || profile.start === 'ID') && profile.startAdd.length === 0) {
    return isNd(codePoint) || codePoint === 0x2d || codePoint === 0x2b || codePoint === 0x2e
      ? ' -- an identifier never begins with a digit or a sign'
      : '';
  }
  const added = String.fromCodePoint(
    ...profile.startAdd.filter((each) => !has(profile.exclude, each)),
  );
  const base =
    profile.start === 'XID'
      ? 'XID_Start'
      : profile.start === 'ID'
        ? 'ID_Start'
        : profile.start === 'ASCII'
          ? 'the ASCII letters'
          : '';
  if (added === '' && base === '') return ' -- its Start set is empty';
  const set = added === '' ? base : base === '' ? `'${added}'` : `${base} and '${added}'`;
  return ` -- its Start characters are ${set}`;
}

/**
 * `profile` over `text`: the violation, or `undefined` when `text` is an identifier under it.
 * The rule is one of seven, and no other. The text is judged whole before any character of it
 * is, and those two refusals have no place: `EMPTY`, then `NOT_NORMALIZED`. The rest is the
 * first character out of place, from the left: `NOT_START_CHARACTER` at the first character,
 * then `JOINER_OUT_OF_CONTEXT`, `MEDIAL_AFTER_MEDIAL` or `NOT_IDENTIFIER_CHARACTER` at a later
 * one, and `MEDIAL_AT_END` at the last.
 *
 * `text` is the value, already in the profile's `normalization` form: text not in the form is
 * refused, not normalised. A violation is reported and not thrown, so the same check serves a
 * caller that owes a parse error and one that owes a diagnostic. Where the host's character
 * data refused a character, the message names the Unicode version that judged.
 */
export function identifierViolation(
  profile: IdentifierProfile,
  text: string,
): Violation | undefined {
  if (text.length === 0) return { rule: 'EMPTY', message: 'an identifier may not be empty' };
  // Before anything else: UTS #39 §3.1.1.1's global conditions include NFC, and
  // `joinerPermitted` is written to that assumption rather than re-checking it per joiner.
  if (!holdsNormalization(profile.normalization, text)) {
    return {
      rule: 'NOT_NORMALIZED',
      message: `'${text}' is not in ${profile.normalization} form`,
    };
  }
  const first = text.codePointAt(0) ?? 0;
  if (!profileStart(profile, first)) {
    return at(
      'NOT_START_CHARACTER',
      text,
      first,
      0,
      ` cannot start an identifier${whyNotStart(profile, first)}${byHost(profile.start, first)}`,
    );
  }
  let afterMedial = false;
  let last = 0;
  for (let i = first > 0xffff ? 2 : 1; i < text.length;) {
    const codePoint = text.codePointAt(i) ?? 0;
    if (profileContinue(profile, codePoint)) {
      if ((codePoint === ZWNJ || codePoint === ZWJ) && !joinerPermitted(text, i)) {
        return at(
          'JOINER_OUT_OF_CONTEXT',
          text,
          codePoint,
          i,
          ' is a join control outside the contexts UTS #39 §3.1.1.1 permits -- it has no ' +
            'shaping effect here, so it is invisible',
        );
      }
      afterMedial = false;
    } else if (has(profile.medial, codePoint)) {
      if (afterMedial) {
        return at('MEDIAL_AFTER_MEDIAL', text, codePoint, i, ' follows another medial character');
      }
      afterMedial = true;
    } else {
      return at(
        'NOT_IDENTIFIER_CHARACTER',
        text,
        codePoint,
        i,
        ` cannot appear in an identifier${byHost(profile.continueBase, codePoint)}`,
      );
    }
    last = i;
    i += codePoint > 0xffff ? 2 : 1;
  }
  if (afterMedial) {
    return at(
      'MEDIAL_AT_END',
      text,
      text.codePointAt(last) ?? 0,
      last,
      ' is a medial character and cannot end an identifier',
    );
  }
  return undefined;
}

/**
 * Where the longest run of `text` that starts at `from` and has an identifier's shape ends,
 * `Start Continue* (Medial Continue+)*`, or `from` where no Start character stands: for a
 * tokenizer, which reads a name from `from` to the index returned. A medial character is part of
 * the run only where a Continue character follows it. The shape is all this judges;
 * {@link identifierViolation} judges the form and the joiner contexts of the text it found.
 * `from` and the answer are string indices.
 *
 * @throws RangeError if `from` is negative or beyond the text's length
 */
export function identifierEnd(profile: IdentifierProfile, text: string, from: number): number {
  const length = text.length;
  if (!Number.isInteger(from) || from < 0 || from > length) {
    throw new RangeError(`from ${String(from)} is not within a text of length ${String(length)}`);
  }
  if (from === length) return from;
  let codePoint = text.codePointAt(from) ?? 0;
  if (!profileStart(profile, codePoint)) return from;
  let end = from + (codePoint > 0xffff ? 2 : 1);
  for (let i = end; i < length;) {
    codePoint = text.codePointAt(i) ?? 0;
    const next = i + (codePoint > 0xffff ? 2 : 1);
    if (profileContinue(profile, codePoint)) {
      end = next;
    } else if (
      !has(profile.medial, codePoint) ||
      next === length ||
      !profileContinue(profile, text.codePointAt(next) ?? 0)
    ) {
      break;
    }
    i = next;
  }
  return end;
}

/**
 * What makes `profile` admit no identifier, or admit one ambiguously: empty when there is
 * nothing, and {@link identifierProfile} refuses a profile with any. The rule of each is one of
 * three, and no other. A Start set left empty admits nothing at all (`EMPTY_START_SET`); a
 * medial character that is also Start or Continue could be read as either, which the grammar's
 * placement rule cannot decide (`MEDIAL_ALSO_START_OR_CONTINUE`); an addition that renders as
 * nothing, or as a character it is not, would let two names that read the same both be names
 * (`INVISIBLE_ADDITION`). None has an index, there being no text, and the two about a character
 * name its code point.
 */
export function profileIncoherence(profile: IdentifierProfile): Violation[] {
  const problems: Violation[] = [];
  if (startIsEmpty(profile)) {
    problems.push({
      rule: 'EMPTY_START_SET',
      message: 'the Start set is empty, so no text is an identifier',
    });
  }
  for (const codePoint of profile.medial) {
    if (profileStart(profile, codePoint) || profileContinue(profile, codePoint)) {
      problems.push({
        rule: 'MEDIAL_ALSO_START_OR_CONTINUE',
        codePoint,
        message: `U+${hex(codePoint)} is medial and also Start or Continue`,
      });
    }
  }
  for (const set of [profile.startAdd, profile.continueAdd, profile.medial]) {
    for (const codePoint of set) {
      const why = invisible(codePoint);
      if (why !== undefined) {
        problems.push({
          rule: 'INVISIBLE_ADDITION',
          codePoint,
          message:
            `U+${hex(codePoint)} is ${why}, which a profile may not add: a name holding it ` +
            'reads as one without it, so no name rule could tell the two apart',
        });
      }
    }
  }
  return problems;
}

/**
 * Whether no code point is Start, the exclusions having taken every addition and every member of
 * the base. A base that keeps a member answers at the first one, which for a property is among
 * the ASCII letters, so only a profile that excludes them looks further.
 */
function startIsEmpty(profile: IdentifierProfile): boolean {
  if (profile.startAdd.some((each) => !has(profile.exclude, each))) return false;
  const end = profile.start === 'NONE' ? 0 : profile.start === 'ASCII' ? 0x80 : 0x110000;
  for (let codePoint = 0; codePoint < end; codePoint++) {
    if (profileStart(profile, codePoint)) return false;
  }
  return true;
}

/**
 * The floor a profile's additions cannot lift: a character that renders as nothing, or as a
 * character it is not. {@link restrictedCharacterBy} counts an added character as the profile's
 * own, so without this an addition would carry a soft hyphen or a bidi override into names past
 * every UTS #39 rule -- `pass\u{AD}word` beside `password`, under the strictest policy.
 * `Default_Ignorable_Code_Point` covers `Bidi_Control` and the format characters that matter; a
 * control and a space other than U+0020 are the rest. U+0020 itself stays: a profile may make it
 * medial, for names of several words.
 */
function invisible(codePoint: number): string | undefined {
  if (isDefaultIgnorable(codePoint)) return 'Default_Ignorable_Code_Point';
  // General_Category=Cc, which Unicode's stability policy closes.
  if (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f)) return 'a control character';
  if (codePoint !== 0x20 && isWhitespace(codePoint)) return 'a space other than U+0020';
  return undefined;
}

/**
 * The index of the first character of `text` that `allowed` refuses and `profile` did not add
 * itself, or -1. ZWNJ and ZWJ are passed over.
 */
function restrictedIndex(
  allowed: (codePoint: number) => boolean,
  profile: IdentifierProfile,
  text: string,
): number {
  for (let i = 0; i < text.length;) {
    const codePoint = text.codePointAt(i) ?? 0;
    if (
      codePoint !== ZWNJ &&
      codePoint !== ZWJ &&
      !allowed(codePoint) &&
      !profileAdds(profile, codePoint)
    ) {
      return i;
    }
    i += codePoint > 0xffff ? 2 : 1;
  }
  return -1;
}

/**
 * The restricted-character rule alone, over a name `profile` admits: the violation, or
 * `undefined`. Every character must be one `allowed` admits, which is a version's
 * `Identifier_Status=Allowed` (UTS #39 §3.1); `version.ts`'s `Unicode.restrictedCharacter` is
 * this over its own.
 *
 * Some characters are the grammar's rather than this rule's, though the table may restrict them.
 * A character the profile adds -- `startAdd`, `continueAdd` or `medial`, as {@link NAME_PROFILE}
 * adds `-` -- is the profile's own extension: a profile that admits `$` has decided `$` belongs
 * in its names. ZWNJ and ZWJ are `Identifier_Status=Restricted`, and UTS #39 §3.1.1.1 carves
 * the exception, which makes their admission a question of form and so
 * {@link identifierViolation}'s: a joiner outside those contexts is not an identifier at all,
 * where a restricted character is an identifier a processor declines to accept.
 */
export function restrictedCharacterBy(
  allowed: (codePoint: number) => boolean,
  profile: IdentifierProfile,
  text: string,
): Violation | undefined {
  const index = restrictedIndex(allowed, profile, text);
  return index < 0
    ? undefined
    : at(
        'RESTRICTED_CHARACTER',
        text,
        text.codePointAt(index) ?? 0,
        index,
        ' is Identifier_Status=Restricted (UTS #39)',
      );
}

/**
 * Whether `codePoint` divides a name under `profile` into the segments a per-segment restriction
 * level judges one at a time: `_`, and every character the profile adds that is not
 * `XID_Continue` -- {@link NAME_PROFILE}'s `-`, and another profile's `$` or medial `.`. Such a
 * character is the profile's own punctuation, so a script change across it sits between words,
 * where a homograph cannot.
 */
export function profileSeparates(profile: IdentifierProfile, codePoint: number): boolean {
  return codePoint === 0x5f || (profileAdds(profile, codePoint) && !isXidContinue(codePoint));
}
