/**
 * RFC 5893's Bidi rule for IDNA2008: the six conditions a label of a domain name containing
 * right-to-left text must meet, so that the name displays in one order however the labels around
 * it run. The classes are Unicode's `Bidi_Class`, read from the checked-in `bidi-tables.ts` at
 * its one recorded version: the host has no property escape for `Bidi_Class` to ask.
 */

import {
  BIDI_AL,
  BIDI_AN,
  BIDI_BN,
  BIDI_CS,
  BIDI_EN,
  BIDI_ES,
  BIDI_ET,
  BIDI_L,
  BIDI_NSM,
  BIDI_ON,
  BIDI_R,
  bidiClassCode,
} from './bidi-tables.js';
import { charCount, codePointBefore, type IdnaViolation } from './idna.js';
import { codePointName, requireString } from './quote.js';

/**
 * Whether `label` holds a character of Bidi_Class R, AL or AN, which makes the name it is in a
 * bidi domain name (RFC 5893 section 1.4), every label of which {@link idnaBidiViolation} then
 * judges.
 *
 * @throws TypeError if `label` is not a string
 */
export function idnaHasRightToLeft(label: string): boolean {
  requireString(label, 'label');
  for (const character of label) {
    const code = bidiClassCode(character.codePointAt(0) ?? 0);
    if (code === BIDI_R || code === BIDI_AL || code === BIDI_AN) return true;
  }
  return false;
}

/** Rule 2: R, AL, AN, EN, ES, CS, ET, ON, BN and NSM. */
function allowedRightToLeft(code: number): boolean {
  return code === BIDI_R || code === BIDI_AL || code === BIDI_AN || neutralOrNumber(code);
}

/** Rule 5: L, EN, ES, CS, ET, ON, BN and NSM. */
function allowedLeftToRight(code: number): boolean {
  return code === BIDI_L || neutralOrNumber(code);
}

function neutralOrNumber(code: number): boolean {
  return (
    code === BIDI_EN ||
    code === BIDI_ES ||
    code === BIDI_CS ||
    code === BIDI_ET ||
    code === BIDI_ON ||
    code === BIDI_BN ||
    code === BIDI_NSM
  );
}

/**
 * Rules 3 and 6 judge the last character that is not NSM, found again here and not tracked by the
 * scan, so that a label that passes pays nothing for where a refusal would point.
 */
function atLastNonMark(
  rule: 'BIDI_RULE_3' | 'BIDI_RULE_6',
  label: string,
  message: string,
): IdnaViolation {
  let index = label.length;
  let codePoint: number;
  do {
    codePoint = codePointBefore(label, index);
    index -= charCount(codePoint);
  } while (index > 0 && bidiClassCode(codePoint) === BIDI_NSM);
  return { rule, index, codePoint, message };
}

/**
 * RFC 5893 section 2's six conditions over one label of a bidi domain name: the violation,
 * `BIDI_RULE_1` to `BIDI_RULE_6` by the condition broken, or `undefined`. An empty label breaks
 * rule 1, having no first character to begin with, and its violation has neither index nor code
 * point; rule 4's has neither too, being about the label whole.
 *
 * The rule applies to every label of such a name, its ASCII labels included, so `1abc` is refused
 * beside an Arabic label, its first character being a European number. A caller judges the whole
 * name first ({@link idnaHasRightToLeft}) and applies this to each label only when the name is a
 * bidi one.
 *
 * @throws TypeError if `label` is not a string
 */
export function idnaBidiViolation(label: string): IdnaViolation | undefined {
  requireString(label, 'label');
  if (label.length === 0) {
    return {
      rule: 'BIDI_RULE_1',
      index: -1,
      codePoint: -1,
      message:
        'it is empty, and a label of a name holding right-to-left text must begin with a ' +
        'left-to-right or right-to-left character (RFC 5893 §2 rule 1)',
    };
  }
  const firstCodePoint = label.codePointAt(0) ?? 0;
  const first = bidiClassCode(firstCodePoint);
  let rtl: boolean;
  if (first === BIDI_R || first === BIDI_AL) {
    rtl = true;
  } else if (first === BIDI_L) {
    rtl = false;
  } else {
    return {
      rule: 'BIDI_RULE_1',
      index: 0,
      codePoint: firstCodePoint,
      message:
        'its first character is neither left-to-right nor right-to-left, which a label of a name ' +
        'holding right-to-left text must begin with (RFC 5893 §2 rule 1)',
    };
  }
  let europeanNumber = false;
  let arabicNumber = false;
  let lastNonMark = first;
  for (let i = 0; i < label.length;) {
    const codePoint = label.codePointAt(i) ?? 0;
    const code = bidiClassCode(codePoint);
    if (!(rtl ? allowedRightToLeft(code) : allowedLeftToRight(code))) {
      return {
        rule: rtl ? 'BIDI_RULE_2' : 'BIDI_RULE_5',
        index: i,
        codePoint,
        message:
          `${codePointName(codePoint)} has a bidi class a ${rtl ? 'right-to-left' : 'left-to-right'} ` +
          `label cannot hold (RFC 5893 §2 rule ${rtl ? '2' : '5'})`,
      };
    }
    europeanNumber ||= code === BIDI_EN;
    arabicNumber ||= code === BIDI_AN;
    if (code !== BIDI_NSM) lastNonMark = code;
    i += charCount(codePoint);
  }
  if (rtl) {
    if (!(
      lastNonMark === BIDI_R ||
      lastNonMark === BIDI_AL ||
      lastNonMark === BIDI_EN ||
      lastNonMark === BIDI_AN
    )) {
      return atLastNonMark(
        'BIDI_RULE_3',
        label,
        'a right-to-left label must end in a right-to-left character or a digit (RFC 5893 §2 rule 3)',
      );
    }
    if (europeanNumber && arabicNumber) {
      return {
        rule: 'BIDI_RULE_4',
        index: -1,
        codePoint: -1,
        message:
          'a right-to-left label cannot mix European and Arabic-Indic digits (RFC 5893 §2 rule 4)',
      };
    }
  } else if (!(lastNonMark === BIDI_L || lastNonMark === BIDI_EN)) {
    return atLastNonMark(
      'BIDI_RULE_6',
      label,
      'a left-to-right label must end in a left-to-right character or a digit (RFC 5893 §2 rule 6)',
    );
  }
  return undefined;
}
