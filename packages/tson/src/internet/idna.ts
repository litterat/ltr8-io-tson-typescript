/**
 * IDNA2008's code-point rules (RFC 5892) over the checked-in table: the derived property, the
 * contextual rules of Appendix A, and the three general-category questions the U-label checks of
 * RFC 5891 section 4.2.3 ask. What a host name is answered is of one Unicode version,
 * `IDNA_UNICODE_VERSION`, so that it is the same on every runtime: the derived property, the
 * general categories and the five scripts Appendix A's rules name are the table's, and
 * `Bidi_Class` is `bidi-tables.ts`'s. Normalization Form C is the host's, and the joining type
 * and the virama class the rules for ZWNJ and ZWJ read are the identifier library's, which
 * answers them by its tables for a code point the host assigns. Neither is asked of a code point
 * the table's version does not assign, which a later host may know, and a host is held to be at
 * least that version. Of the code points that version assigns, Unicode's stability policy has every
 * later one normalize alike, and the library's tables are the same on every host.
 *
 * **The property is built so a valid code point stays valid.** The derivation reads properties
 * Unicode keeps stable -- General_Category for letters and digits, normalization, case folding --
 * and RFC 5892 section 2.7's BackwardCompatible category exists to pin a value should one move. A
 * newly assigned code point can become PVALID in a later version; one that is PVALID does not
 * stop being so, which is what lets a name that is stored or hashed rest on it.
 */

import {
  hostUnicodeVersion,
  isNfc,
  isVirama,
  joiningType,
  type JoiningType,
} from '@ltr8/unicode-identifier';
import {
  CLASS_COMBINING_MARK,
  CLASS_DECIMAL_DIGIT,
  CLASS_UPPERCASE,
  contextScriptOf,
  IDNA_CONTEXTJ,
  IDNA_CONTEXTO,
  IDNA_PVALID,
  IDNA_UNASSIGNED,
  IDNA_UNICODE_VERSION,
  idnaPropertyCode,
  nameClassOf,
  SCRIPT_GREEK,
  SCRIPT_HAN,
  SCRIPT_HEBREW,
  SCRIPT_HIRAGANA,
  SCRIPT_KATAKANA,
} from './idna-tables.js';
import { codePointName, requireString } from './text.js';

/**
 * RFC 5892's derived property value of a code point:
 *
 * - `PVALID`: protocol-valid, permitted in a U-label anywhere.
 * - `CONTEXTJ`: a join control, permitted only where Appendix A's rule for it holds.
 * - `CONTEXTO`: permitted only where Appendix A's rule for it holds.
 * - `DISALLOWED`: never permitted in a U-label.
 * - `UNASSIGNED`: not assigned at the table's Unicode version, so not permitted until a version
 *   assigns it.
 */
export type IdnaProperty = 'PVALID' | 'CONTEXTJ' | 'CONTEXTO' | 'DISALLOWED' | 'UNASSIGNED';

/**
 * The rules a label breaks:
 *
 * - `DISALLOWED_CHARACTER`: a character's RFC 5892 property is `DISALLOWED`.
 * - `UNASSIGNED_CHARACTER`: a character is `UNASSIGNED` in the table's Unicode version.
 * - `CHARACTER_OUT_OF_CONTEXT`: a `CONTEXTJ` or `CONTEXTO` character stands where RFC 5892
 *   Appendix A's rule for it fails.
 * - `BIDI_RULE_1` to `BIDI_RULE_6`: the condition of that number in RFC 5893 section 2.
 */
export type IdnaRule =
  | 'DISALLOWED_CHARACTER'
  | 'UNASSIGNED_CHARACTER'
  | 'CHARACTER_OUT_OF_CONTEXT'
  | 'BIDI_RULE_1'
  | 'BIDI_RULE_2'
  | 'BIDI_RULE_3'
  | 'BIDI_RULE_4'
  | 'BIDI_RULE_5'
  | 'BIDI_RULE_6';

/**
 * Why a check refused a label: the rule it broke, and where. `rule`, `index` and `codePoint` are
 * what a caller routes on; `message` is English for a person, and its words may change.
 */
export interface IdnaViolation {
  /** The rule broken. */
  readonly rule: IdnaRule;
  /**
   * The index of the offending character in the label judged, counted in UTF-16 units as
   * `String.prototype.codePointAt` takes it; absent where the refusal has no place.
   */
  readonly index?: number;
  /** The offending code point; absent where the refusal has none. */
  readonly codePoint?: number;
  /** The refusal in English. It names a code point as `U+XXXX` and quotes none of the label. */
  readonly message: string;
}

/** A violation by one character of a label, which has a place and a code point. */
export interface IdnaCharacterViolation extends IdnaViolation {
  readonly index: number;
  readonly codePoint: number;
}

/**
 * RFC 5892's derived property of `codePoint`: whether it may stand in a U-label. A code point
 * that is `PVALID` stays so in every later Unicode version, and a number that is no code point is
 * `DISALLOWED`, since no version assigns it.
 *
 * @throws TypeError if `codePoint` is not a number
 */
export function idnaProperty(codePoint: number): IdnaProperty {
  if (typeof codePoint !== 'number') {
    throw new TypeError('codePoint must be a number');
  }
  if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
    return 'DISALLOWED';
  }
  switch (idnaPropertyCode(codePoint)) {
    case IDNA_PVALID:
      return 'PVALID';
    case IDNA_CONTEXTJ:
      return 'CONTEXTJ';
    case IDNA_CONTEXTO:
      return 'CONTEXTO';
    case IDNA_UNASSIGNED:
      return 'UNASSIGNED';
    default:
      return 'DISALLOWED';
  }
}

/** Whether `codePoint` is a combining mark: general category `Mn`, `Mc` or `Me`. */
export function isCombiningMark(codePoint: number): boolean {
  return nameClassOf(codePoint) === CLASS_COMBINING_MARK;
}

/** Whether `codePoint` is a decimal digit: general category `Nd`. */
export function isDecimalDigit(codePoint: number): boolean {
  return nameClassOf(codePoint) === CLASS_DECIMAL_DIGIT;
}

/** Whether `codePoint` has the `Uppercase` property, which words a refusal and decides none. */
export function isUppercase(codePoint: number): boolean {
  return nameClassOf(codePoint) === CLASS_UPPERCASE;
}

const ZWNJ = 0x200c;
const ZWJ = 0x200d;
const MIDDLE_DOT = 0x00b7;
const GREEK_LOWER_NUMERAL_SIGN = 0x0375;
const HEBREW_GERESH = 0x05f3;
const HEBREW_GERSHAYIM = 0x05f4;
const KATAKANA_MIDDLE_DOT = 0x30fb;

/** The code point ending at UTF-16 index `index`; `index` is above zero. */
export function codePointBefore(text: string, index: number): number {
  const low = text.charCodeAt(index - 1);
  if (low >= 0xdc00 && low <= 0xdfff && index >= 2) {
    const high = text.charCodeAt(index - 2);
    if (high >= 0xd800 && high <= 0xdbff) return (high - 0xd800) * 0x400 + (low - 0xdc00) + 0x10000;
  }
  return low;
}

/** The UTF-16 units `codePoint` is written in. */
export function charCount(codePoint: number): number {
  return codePoint > 0xffff ? 2 : 1;
}

/** Whether the table's version assigns `codePoint`. */
function isAssigned(codePoint: number): boolean {
  return idnaPropertyCode(codePoint) !== IDNA_UNASSIGNED;
}

/** `Joining_Type` in the table's version, which is Non_Joining of what it does not assign. */
function joiningOf(codePoint: number): JoiningType {
  return isAssigned(codePoint) ? joiningType(codePoint) : 'NON_JOINING';
}

/** `Joining_Type=Transparent`. */
function isTransparent(codePoint: number): boolean {
  return joiningOf(codePoint) === 'TRANSPARENT';
}

/** `Joining_Type` Dual_Joining or Left_Joining. */
function isLeftJoining(codePoint: number): boolean {
  const type = joiningOf(codePoint);
  return type === 'DUAL_JOINING' || type === 'LEFT_JOINING';
}

/** `Joining_Type` Dual_Joining or Right_Joining. */
function isRightJoining(codePoint: number): boolean {
  const type = joiningOf(codePoint);
  return type === 'DUAL_JOINING' || type === 'RIGHT_JOINING';
}

/** Appendix A.1 and A.2's first rule: the code point before is a virama. */
function afterVirama(label: string, index: number): boolean {
  if (index === 0) return false;
  const before = codePointBefore(label, index);
  return isAssigned(before) && isVirama(before);
}

/**
 * Appendix A.1's second rule: ZWNJ between a left-joining and a right-joining character, with
 * transparent ones between -- `(Joining_Type:{L,D})(Joining_Type:T)* ZWNJ (Joining_Type:T)*
 * (Joining_Type:{R,D})`.
 */
function joinsAcross(label: string, index: number): boolean {
  let i = index;
  let before: number;
  do {
    if (i === 0) return false;
    before = codePointBefore(label, i);
    i -= charCount(before);
  } while (isTransparent(before));
  if (!isLeftJoining(before)) return false;
  let j = index + 1;
  while (j < label.length) {
    const after = label.codePointAt(j) ?? 0;
    if (!isTransparent(after)) return isRightJoining(after);
    j += charCount(after);
  }
  return false;
}

/** Appendix A.7: the label holds a Hiragana, Katakana or Han character. */
function hasKanaOrHan(label: string): boolean {
  for (const character of label) {
    const script = contextScriptOf(character.codePointAt(0) ?? 0);
    if (script === SCRIPT_HIRAGANA || script === SCRIPT_KATAKANA || script === SCRIPT_HAN) {
      return true;
    }
  }
  return false;
}

function hasAny(label: string, from: number, to: number): boolean {
  for (let i = 0; i < label.length; i++) {
    const unit = label.charCodeAt(i);
    if (unit >= from && unit <= to) return true;
  }
  return false;
}

/** RFC 5892 Appendix A's rule for the code point at `index`, false for a code point with none. */
function contextHolds(label: string, index: number, codePoint: number): boolean {
  switch (codePoint) {
    case ZWNJ:
      return afterVirama(label, index) || joinsAcross(label, index);
    case ZWJ:
      return afterVirama(label, index);
    case MIDDLE_DOT:
      return (
        index > 0 &&
        label.charCodeAt(index - 1) === 0x6c &&
        index + 1 < label.length &&
        label.charCodeAt(index + 1) === 0x6c
      );
    case GREEK_LOWER_NUMERAL_SIGN:
      return (
        index + 1 < label.length &&
        contextScriptOf(label.codePointAt(index + 1) ?? 0) === SCRIPT_GREEK
      );
    case HEBREW_GERESH:
    case HEBREW_GERSHAYIM:
      return index > 0 && contextScriptOf(codePointBefore(label, index)) === SCRIPT_HEBREW;
    case KATAKANA_MIDDLE_DOT:
      return hasKanaOrHan(label);
    default:
      if (codePoint >= 0x0660 && codePoint <= 0x0669) return !hasAny(label, 0x06f0, 0x06f9);
      if (codePoint >= 0x06f0 && codePoint <= 0x06f9) return !hasAny(label, 0x0660, 0x0669);
      return false;
  }
}

/**
 * Whether the code point at `index` in `label` may stand there in a U-label (RFC 5892): true for
 * `PVALID`, RFC 5892 Appendix A's rule for `CONTEXTJ` and `CONTEXTO`, and false for `DISALLOWED`
 * and `UNASSIGNED`. `index` counts UTF-16 units; one inside a surrogate pair is at no code point,
 * and is false. `label` is one label, in Normalization Form C, which this does not check: on
 * other text the answer is unspecified, and it is never an error.
 *
 * @throws RangeError if `index` is not an index of `label`
 * @throws TypeError if `label` is not a string
 */
export function idnaPermitted(label: string, index: number): boolean {
  requireString(label, 'label');
  if (!Number.isInteger(index) || index < 0 || index >= label.length) {
    throw new RangeError(
      `index ${String(index)} is not an index of a label of length ${String(label.length)}`,
    );
  }
  const codePoint = label.codePointAt(index) ?? 0;
  switch (idnaProperty(codePoint)) {
    case 'PVALID':
      return true;
    case 'CONTEXTJ':
    case 'CONTEXTO':
      return contextHolds(label, index, codePoint);
    default:
      return false;
  }
}

/**
 * The first code point of `label` that is not permitted where it stands ({@link idnaPermitted}),
 * as a violation, or `undefined`: `DISALLOWED_CHARACTER`, `UNASSIGNED_CHARACTER` or
 * `CHARACTER_OUT_OF_CONTEXT`, by its property. An empty label holds no such code point and
 * passes.
 *
 * It judges characters alone, RFC 5891 section 4.2.2's rule and section 4.2.3.3's contextual
 * rules. The rest of section 4.2.3 is not checked here: that a label has no `--` in its third and
 * fourth places and no hyphen at its start or end, does not begin with a combining mark, and, in
 * a name holding right-to-left text, meets the Bidi rule. Normalization Form C, which RFC 5891
 * also requires, is this function's precondition. A label's length, the empty label's among them,
 * is the protocol's.
 *
 * @throws TypeError if `label` is not a string
 */
export function idnaCharacterViolation(label: string): IdnaCharacterViolation | undefined {
  requireString(label, 'label');
  for (let i = 0; i < label.length;) {
    const codePoint = label.codePointAt(i) ?? 0;
    const property = idnaProperty(codePoint);
    const at = `${codePointName(codePoint)} at index ${String(i)} `;
    if (property === 'DISALLOWED') {
      return {
        rule: 'DISALLOWED_CHARACTER',
        index: i,
        codePoint,
        message: `${at}is DISALLOWED, never permitted in a U-label (RFC 5892)`,
      };
    }
    if (property === 'UNASSIGNED') {
      return {
        rule: 'UNASSIGNED_CHARACTER',
        index: i,
        codePoint,
        message: unassignedMessage(codePoint, i),
      };
    }
    if (property !== 'PVALID' && !contextHolds(label, i, codePoint)) {
      return {
        rule: 'CHARACTER_OUT_OF_CONTEXT',
        index: i,
        codePoint,
        message: `${at}stands where RFC 5892 Appendix A's rule for it does not hold`,
      };
    }
    i += charCount(codePoint);
  }
  return undefined;
}

/**
 * Whether `label` is in Normalization Form C as Unicode {@link IDNA_UNICODE_VERSION}, the version a
 * label is judged by, has it, on a host of that version or later.
 *
 * A code point that version does not assign has no decomposition there, composes with nothing and
 * has combining class 0, so no mark is ordered past it and no character composes across it: the
 * label is in the form exactly where each run between such code points is. The host is asked of
 * the runs alone, since a later version may give such a code point a decomposition or a class,
 * and of a text of assigned code points Unicode's stability policy has every later version answer
 * the same.
 */
export function isLabelNfc(label: string): boolean {
  let from = 0;
  for (let i = 0; i < label.length;) {
    const codePoint = label.codePointAt(i) ?? 0;
    const next = i + charCount(codePoint);
    if (!isAssigned(codePoint)) {
      if (!isNfc(label.slice(from, i))) return false;
      from = next;
    }
    i = next;
  }
  return isNfc(from === 0 ? label : label.slice(from));
}

function unassignedMessage(codePoint: number, index: number): string {
  return (
    `${codePointName(codePoint)} at index ${String(index)} is not assigned in Unicode ` +
    `${IDNA_UNICODE_VERSION}, the version a label is judged by, so a U-label may not hold it ` +
    'until a version assigns it (RFC 5892 §2.8)'
  );
}

/** `16.0` as the pair `[16, 0]`, for an ordering. */
function versionParts(version: string): readonly [number, number] {
  const [major = '0', minor = '0'] = version.split('.');
  return [Number(major), Number(minor)];
}

/**
 * Whether character data of `version` is at least as new as the tables, `carried` false meaning
 * data older than every version the identifier library knows.
 */
export function judgesAt(detected: {
  readonly version: string;
  readonly carried: boolean;
}): boolean {
  if (!detected.carried) return false;
  const [major, minor] = versionParts(detected.version);
  const [tableMajor, tableMinor] = versionParts(IDNA_UNICODE_VERSION);
  return major > tableMajor || (major === tableMajor && minor >= tableMinor);
}

/**
 * A composition that is new in Unicode {@link IDNA_UNICODE_VERSION}, U+105D2 and U+0307 to
 * U+105C9, which a `normalize` of an older version leaves as it is. It moves with the tables.
 */
const NEW_COMPOSITION = '\u{105D2}\u0307';

let hostJudges: boolean | undefined;

/**
 * Refuses to judge a label beyond ASCII on a host whose character data is older than the tables'
 * version. NFC is the host's, and a host that does not know a character the tables permit leaves
 * it as it is where a newer one would compose it, so its verdict would be another version's. A
 * host may take its character properties and its `normalize` from different data, so each is
 * asked, once, on the first label.
 *
 * @throws Error if the host's Unicode data is older than {@link IDNA_UNICODE_VERSION}
 */
export function requireHostUnicode(): void {
  hostJudges ??= judgesAt(hostUnicodeVersion()) && !isNfc(NEW_COMPOSITION);
  if (!hostJudges) {
    throw new Error(
      `this host's Unicode data is older than Unicode ${IDNA_UNICODE_VERSION}, the version a ` +
        'host name is judged by, so a label beyond ASCII is not judged here',
    );
  }
}
