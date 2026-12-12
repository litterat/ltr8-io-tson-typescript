/**
 * A domain name as a host names it: labels of letters, digits and hyphens (RFC 1123 section 2.1),
 * or internationalized labels judged by IDNA2008 (RFC 5890 to 5893), written as U-labels or as
 * their A-labels in any mix.
 *
 * **Validity is IDNA2008's, and nothing is mapped.** A U-label must already be in its one valid
 * form -- Normalization Form C, every code point `PVALID` or meeting its contextual rule, the name
 * meeting RFC 5893's Bidi rule -- and text that is not is refused with what to write instead,
 * never rewritten into it. UTS #46's mapping is what would rewrite it, and its tables move with
 * each Unicode release. The one fold is ASCII's: `A`-`Z` read as `a`-`z`, in an LDH label, an
 * A-label or a U-label alike, which is how DNS has always compared.
 *
 * **The boundaries an operator meets**, each refused with its fix: uppercase beyond ASCII
 * (`BÜCHER`: IDNA2008 has no uppercase U-label), a trailing dot (`example.com.`),
 * percent-encoding (URI syntax, not a name), and a last label beginning with a digit, which keeps
 * a dotted-quad from ever being a host name. Labels are at most 63 octets and the name at most
 * 253, counted in the A-label form.
 *
 * **One Unicode version judges.** Every property a verdict reads but NFC is of
 * `IDNA_UNICODE_VERSION`, the tables', and a code point a U-label holds is asked first whether
 * that version assigns it. NFC is the runtime's, so a runtime whose Unicode data is older than the
 * tables is not supported, the supported being Node 24, Chrome or Edge 143, Firefox 134, and
 * Safari on macOS 15.4 or iOS 18.4. There a label beyond ASCII is not judged, and every read of
 * one, `tryParse...` and `isValid...` among them, throws an `Error` saying so.
 */

import { nfc } from '@ltr8/unicode-identifier';
import { idnaBidiViolation, idnaHasRightToLeft } from './bidi.js';
import {
  HostNameConstraintError,
  HostSyntaxError,
  type HostNameConstraint,
  type HostNameRefusal,
  type HostSyntaxReason,
  type HostSyntaxRefusal,
} from './errors.js';
import {
  idnaCharacterViolation,
  isCombiningMark,
  isDecimalDigit,
  isUppercase,
  requireHostUnicode,
  unassignedViolation,
  type IdnaCharacterViolation,
  type IdnaViolation,
} from './idna.js';
import { IDNA_UNICODE_VERSION } from './idna-tables.js';
import { decodePunycode, encodePunycode } from './punycode.js';
import { codePointName, requireString } from './text.js';
import { quote } from './quoting.js';

declare const hostNameBrand: unique symbol;

/**
 * A host name, held as its canonical text: the name in lower case with each internationalized
 * label as its U-label, as in `www.example.com` and `bücher.example`.
 *
 * The value is the name, so every spelling of one name reads to one value: `Example.COM` and
 * `example.com`, and `xn--bcher-kva.example` and `bücher.example`. It is a string, so it is
 * immutable, two are the same name exactly when they are `===`, and it is a key of a `Map` as it
 * stands. {@link hostNameAscii} is the same name with each internationalized label as its
 * A-label; each form is recovered from the other by Punycode alone, so neither is lost. Only
 * {@link parseHostName}, {@link tryParseHostName}, `parseHost` and a configured parser make one.
 */
export type HostName = string & { readonly [hostNameBrand]: true };

/** The longest label, in octets of its A-label form (RFC 1035 section 2.3.4). */
const MAX_LABEL_OCTETS = 63;
/** The longest name, in octets of its A-label form (RFC 1035 section 2.3.4). */
const MAX_NAME_OCTETS = 253;
const ACE_PREFIX = 'xn--';

/** A host name read: both forms of it, and whether any label is internationalized. */
export interface JudgedName {
  readonly unicode: string;
  readonly ascii: string;
  readonly idn: boolean;
}

/**
 * A host refused, as a judgement answers it: plain data, so that a read that only asks whether
 * a text is a host builds nothing more. {@link hostSyntaxRefusal} makes of it what a caller is
 * answered and an error states.
 */
export interface HostFault {
  readonly reason: HostSyntaxReason;
  /** In UTF-16 units; absent where the reason names no place. */
  readonly index?: number;
  readonly detail: string;
  readonly idnaViolation?: IdnaViolation;
  /** Whether the detail ends with the fix {@link suggestion} names, found only for a refusal. */
  readonly suggestsFix?: boolean;
}

/** Whether a judgement refused. */
export function isRefusal(judged: JudgedName | HostFault | string): judged is HostFault {
  return typeof judged !== 'string' && 'reason' in judged;
}

/**
 * A judgement's refusal of `text` as it is answered to a caller and as the error states it:
 * frozen, the IDNA violation within it too, and its detail ending with the fix where there is
 * one. The fix is looked for here and not by the judgement.
 */
export function hostSyntaxRefusal(fault: HostFault, text: string): HostSyntaxRefusal {
  return Object.freeze({
    reason: fault.reason,
    ...(fault.index === undefined ? {} : { index: fault.index }),
    text,
    detail: fault.suggestsFix === true ? fault.detail + suggestion(text) : fault.detail,
    ...(fault.idnaViolation === undefined
      ? {}
      : { idnaViolation: Object.freeze(fault.idnaViolation) }),
  });
}

/** The error a refusal is thrown as: every field of it the refusal's. */
export function hostSyntaxError(
  form: 'a host name' | 'a host',
  refused: HostSyntaxRefusal,
): HostSyntaxError {
  return new HostSyntaxError(
    form,
    refused.reason,
    refused.index,
    refused.detail,
    refused.text,
    refused.idnaViolation,
  );
}

/** Why a label is not one: the reason, the offset in the label it reports, and its predicate. */
interface Problem {
  readonly reason: HostSyntaxReason;
  readonly offset: number;
  readonly predicate: string;
  readonly idnaViolation?: IdnaViolation;
}

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) return false;
  }
  return true;
}

function asciiLowercase(text: string): string {
  let out = '';
  let copied = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x41 && unit <= 0x5a) {
      out += text.slice(copied, i) + String.fromCharCode(unit + 0x20);
      copied = i + 1;
    }
  }
  return copied === 0 ? text : out + text.slice(copied);
}

const HYPHEN = 0x2d;

/**
 * The offset of a label's third character where it and the fourth are hyphens, and otherwise
 * `undefined`. RFC 5891 section 4.2.3.1 counts characters, and one beyond U+FFFF is two UTF-16
 * units, so the third need not be at 2.
 */
function reservedHyphensOffset(label: string): number | undefined {
  let third = 0;
  for (let n = 0; n < 2; n++) {
    third += (label.codePointAt(third) ?? 0) > 0xffff ? 2 : 1;
  }
  return label.charCodeAt(third) === HYPHEN && label.charCodeAt(third + 1) === HYPHEN
    ? third
    : undefined;
}

function hasEdgeHyphen(label: string): boolean {
  return label.charCodeAt(0) === HYPHEN || label.charCodeAt(label.length - 1) === HYPHEN;
}

function hyphenOffset(label: string): number {
  return label.charCodeAt(0) === HYPHEN ? 0 : label.length - 1;
}

/** RFC 1123 section 2.1 over a lower-case ASCII label that is not an A-label: why it is not one. */
function ldhProblem(label: string): Problem | undefined {
  for (let i = 0; i < label.length; i++) {
    const unit = label.charCodeAt(i);
    const isLdh =
      (unit >= 0x61 && unit <= 0x7a) || (unit >= 0x30 && unit <= 0x39) || unit === HYPHEN;
    if (!isLdh) {
      return {
        reason: 'LABEL_CHARACTER',
        offset: i,
        predicate:
          unit === 0x5f
            ? "holds '_', a DNS name character and not a host name one: a label is letters, " +
              'digits and hyphens'
            : `holds ${quote(label.charAt(i))}, and a label is letters, digits and hyphens`,
      };
    }
  }
  if (hasEdgeHyphen(label)) {
    return {
      reason: 'LABEL_HYPHEN',
      offset: hyphenOffset(label),
      predicate: 'begins or ends with a hyphen',
    };
  }
  const reserved = reservedHyphensOffset(label);
  if (reserved !== undefined) {
    return {
      reason: 'RESERVED_HYPHENS',
      offset: reserved,
      predicate:
        'has hyphens in its third and fourth places, which are reserved for A-labels (RFC 5890 ' +
        '§2.3.1)',
    };
  }
  return undefined;
}

/**
 * RFC 5891 section 5.4's U-label checks over an ASCII-folded label: why it is not one. A code
 * point unassigned in the tables' version is asked of first, before NFC, the one property the
 * host answers, so that a host of a later version judges the label as every host does.
 *
 * @throws Error if the host's Unicode data is older than the tables'
 */
function uLabelProblem(label: string): Problem | undefined {
  requireHostUnicode();
  const unassigned = unassignedViolation(label);
  if (unassigned !== undefined) {
    return characterProblem(unassigned);
  }
  if (nfc(label) !== label) {
    return { reason: 'NOT_NFC', offset: 0, predicate: 'is not in Normalization Form C' };
  }
  const reserved = reservedHyphensOffset(label);
  if (reserved !== undefined) {
    return {
      reason: 'RESERVED_HYPHENS',
      offset: reserved,
      predicate: 'has hyphens in its third and fourth places (RFC 5891 §4.2.3.1)',
    };
  }
  if (hasEdgeHyphen(label)) {
    return {
      reason: 'LABEL_HYPHEN',
      offset: hyphenOffset(label),
      predicate: 'begins or ends with a hyphen',
    };
  }
  if (isCombiningMark(label.codePointAt(0) ?? 0)) {
    return {
      reason: 'LEADING_COMBINING_MARK',
      offset: 0,
      predicate: 'begins with a combining mark (RFC 5891 §4.2.3.2)',
    };
  }
  const violation = idnaCharacterViolation(label);
  return violation === undefined ? undefined : characterProblem(violation);
}

/** A code point a U-label may not hold where it stands, as a label's problem. */
function characterProblem(violation: IdnaCharacterViolation): Problem {
  const name = codePointName(violation.codePoint);
  let predicate: string;
  if (violation.rule === 'CHARACTER_OUT_OF_CONTEXT') {
    predicate = `holds ${name} where RFC 5892's contextual rule for it does not hold`;
  } else if (violation.rule === 'UNASSIGNED_CHARACTER') {
    predicate =
      `holds ${name}, which is not assigned in Unicode ${IDNA_UNICODE_VERSION}, the version a ` +
      'host name is judged by';
  } else if (isUppercase(violation.codePoint)) {
    predicate = `holds the uppercase ${name}, and a host name has no uppercase beyond ASCII`;
  } else {
    predicate = `holds ${name}, which IDNA2008 does not permit in a host name (RFC 5892)`;
  }
  return {
    reason: 'CHARACTER_NOT_PERMITTED',
    offset: violation.index,
    predicate,
    idnaViolation: violation,
  };
}

/** The lower-case, Normalization Form C spelling of `text` as a fix to name, where it is a host name. */
function suggestion(text: string): string {
  const fixed = nfc(text.toLowerCase());
  return fixed !== text && !isRefusal(judgeHostName(fixed)) ? ` -- write ${quote(fixed)}` : '';
}

function tooLong(written: string, start: number, octets: number): HostFault {
  return {
    reason: 'LABEL_TOO_LONG',
    index: start,
    detail:
      `has the label ${quote(written)}, which is ${String(octets)} octets as an A-label, and a ` +
      `label is at most ${String(MAX_LABEL_OCTETS)}`,
  };
}

/** The name `text` spells, or the refusal of it: the one judgement every form shares. */
export function judgeHostName(text: string): JudgedName | HostFault {
  if (text.length === 0) {
    return {
      reason: 'EMPTY',
      index: 0,
      detail: 'is empty, and a host name has at least one label',
    };
  }
  const percent = text.indexOf('%');
  if (percent >= 0) {
    return {
      reason: 'PERCENT_ENCODED',
      index: percent,
      detail:
        'is percent-encoded, which is URI syntax rather than a host name -- write the characters ' +
        'themselves',
    };
  }
  if (text.endsWith('.')) {
    return {
      reason: 'TRAILING_DOT',
      index: text.length - 1,
      detail: `ends with a dot, and a host name carries no trailing dot -- write ${quote(text.slice(0, -1))}`,
    };
  }
  const unicodeLabels: string[] = [];
  const asciiLabels: string[] = [];
  let idn = false;
  let start = 0;
  let lastStart: number;
  for (;;) {
    lastStart = start;
    const dot = text.indexOf('.', start);
    const written = text.slice(start, dot < 0 ? text.length : dot);
    if (written.length === 0) {
      return {
        reason: 'EMPTY_LABEL',
        index: start,
        detail: 'has an empty label -- two dots together, or a leading dot',
      };
    }
    const label = asciiLowercase(written);
    let asciiLabel: string;
    if (isAscii(label)) {
      if (label.startsWith(ACE_PREFIX)) {
        const rest = label.slice(ACE_PREFIX.length);
        const uLabel = decodePunycode(rest);
        if (uLabel === undefined || isAscii(uLabel)) {
          return {
            reason: 'NOT_AN_A_LABEL',
            index: start,
            detail:
              `has the label ${quote(written)}, which begins 'xn--' and is not an A-label: its rest ` +
              'does not decode to an internationalized label',
          };
        }
        const problem = uLabelProblem(uLabel);
        if (problem !== undefined) {
          return {
            reason: problem.reason,
            index: start,
            detail: `has the A-label ${quote(written)}, whose U-label ${quote(uLabel)} ${problem.predicate}`,
            ...(problem.idnaViolation === undefined
              ? {}
              : { idnaViolation: problem.idnaViolation }),
          };
        }
        if (encodePunycode(uLabel) !== rest) {
          return {
            reason: 'NOT_AN_A_LABEL',
            index: start,
            detail: `has the label ${quote(written)}, which is not the A-label of its own U-label ${quote(uLabel)}`,
          };
        }
        unicodeLabels.push(uLabel);
        idn = true;
      } else {
        const problem = ldhProblem(label);
        if (problem !== undefined) {
          return {
            reason: problem.reason,
            index: start + problem.offset,
            detail: `has the label ${quote(written)}, which ${problem.predicate}`,
          };
        }
        unicodeLabels.push(label);
      }
      asciiLabel = label;
    } else {
      const problem = uLabelProblem(label);
      if (problem !== undefined) {
        return {
          reason: problem.reason,
          index: start + problem.offset,
          detail: `has the label ${quote(written)}, which ${problem.predicate}`,
          suggestsFix: true,
          ...(problem.idnaViolation === undefined ? {} : { idnaViolation: problem.idnaViolation }),
        };
      }
      const encoded = encodePunycode(label);
      if (encoded === undefined) {
        return {
          reason: 'LABEL_TOO_LONG',
          index: start,
          detail: `has the label ${quote(written)}, too long to encode`,
        };
      }
      unicodeLabels.push(label);
      asciiLabel = ACE_PREFIX + encoded;
      idn = true;
    }
    if (asciiLabel.length > MAX_LABEL_OCTETS) {
      return tooLong(written, start, asciiLabel.length);
    }
    asciiLabels.push(asciiLabel);
    if (dot < 0) break;
    start = dot + 1;
  }
  const last = unicodeLabels[unicodeLabels.length - 1] ?? '';
  if (isDecimalDigit(last.codePointAt(0) ?? 0)) {
    return {
      reason: 'LAST_LABEL_DIGIT',
      index: lastStart,
      detail:
        "ends in a label beginning with a digit, and a host name's last label begins with a " +
        'letter -- a dotted-quad is an IPv4 address, not a host name',
    };
  }
  if (idn && unicodeLabels.some((label) => idnaHasRightToLeft(label))) {
    let labelStart = 0;
    for (const label of unicodeLabels) {
      const violation = idnaBidiViolation(label);
      if (violation !== undefined) {
        return {
          reason: 'BIDI_RULE',
          index: labelStart,
          detail:
            `holds right-to-left text, and its label ${quote(label)} breaks the Bidi rule: ` +
            violation.message,
          idnaViolation: violation,
        };
      }
      labelStart = text.indexOf('.', labelStart) + 1;
    }
  }
  const ascii = asciiLabels.join('.');
  if (ascii.length > MAX_NAME_OCTETS) {
    return {
      reason: 'NAME_TOO_LONG',
      detail:
        `is ${String(ascii.length)} octets as A-labels, and a host name is at most ` +
        String(MAX_NAME_OCTETS),
    };
  }
  return { unicode: idn ? unicodeLabels.join('.') : ascii, ascii, idn };
}

/**
 * Reads a host name from its text, in any spelling of it: labels separated by single dots, each
 * an LDH label (ASCII letters, digits and hyphens, no hyphen first or last), an A-label (`xn--`
 * and the Punycode of a valid U-label) or a U-label valid under IDNA2008, with ASCII letters in
 * either case. Refused: an empty text or label, a trailing dot, a `%`, a label over 63 octets or
 * a name over 253 in the A-label form, and a last label beginning with a digit.
 *
 * @returns the name, which is its lower-case text with each internationalized label as its
 *   U-label, whatever spelling was read
 * @throws HostSyntaxError if the text is not a host name, with the first rule it breaks
 * @throws TypeError if `text` is not a string
 * @throws Error if a label is beyond ASCII and the runtime's Unicode data is older than
 *   `IDNA_UNICODE_VERSION`
 */
export function parseHostName(text: string): HostName {
  requireString(text);
  const judged = judgeHostName(text);
  if (isRefusal(judged)) {
    throw hostSyntaxError('a host name', hostSyntaxRefusal(judged, text));
  }
  return judged.unicode as HostName;
}

/**
 * The name `text` spells as {@link parseHostName} reads it, or `undefined`; throws nothing on a
 * supported runtime.
 */
export function tryParseHostName(text: string): HostName | undefined {
  if (typeof text !== 'string') return undefined;
  const judged = judgeHostName(text);
  return isRefusal(judged) ? undefined : (judged.unicode as HostName);
}

/** Whether {@link parseHostName} would return a name; throws nothing on a supported runtime. */
export function isValidHostName(text: string): boolean {
  return typeof text === 'string' && !isRefusal(judgeHostName(text));
}

/**
 * Why and where {@link parseHostName} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a name. The answer is frozen, and is what the
 * `HostSyntaxError` of {@link parseHostName} states: the same reason, the same index or none,
 * the text, the detail and, where an IDNA2008 rule is broken, the violation.
 *
 * @throws TypeError if `text` is not a string
 */
export function hostNameRefusal(text: string): HostSyntaxRefusal | undefined {
  requireString(text);
  const judged = judgeHostName(text);
  return isRefusal(judged) ? hostSyntaxRefusal(judged, text) : undefined;
}

/**
 * The name with each internationalized label as its A-label, `xn--` and the label's Punycode:
 * the form for DNS, a URI and HTTP. A name with no such label is its own ASCII form.
 */
export function hostNameAscii(name: HostName): string {
  requireString(name, 'name');
  if (isAscii(name)) return name;
  return name
    .split('.')
    .map((label) => (isAscii(label) ? label : ACE_PREFIX + (encodePunycode(label) ?? '')))
    .join('.');
}

/**
 * Whether any label of the name is internationalized, which it is however the label was written,
 * as a U-label or as an A-label.
 */
export function isIdnHostName(name: HostName): boolean {
  requireString(name, 'name');
  return !isAscii(name);
}

/** The options of a host name parser, each at its default until given. */
export interface HostNameParserOptions {
  /**
   * Whether a name may hold an internationalized label, written as a U-label or an A-label
   * alike; true, the default, admits one.
   */
  readonly allowIdn?: boolean;
}

/** A host name parser's options as resolved: every one stated. */
export interface ResolvedHostNameParserOptions {
  readonly allowIdn: boolean;
}

/** Reads a host name and judges it against the options. Frozen, and safe to share. */
export interface HostNameParser {
  /**
   * The host name `text` spells, if the options admit it.
   *
   * @throws HostSyntaxError if the text is not a host name
   * @throws HostNameConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => HostName;
  /** The host name `text` spells, or `undefined` where it is not one or an option refuses it. */
  readonly tryParse: (text: string) => HostName | undefined;
  /** Whether {@link parse} would return a host name. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why {@link parse} would refuse `text`, as data and without an error made, or `undefined`
   * where it would return a host name: where the text is not a host name, what a
   * `HostSyntaxError` states, and where it is and an option refuses it, the constraint and the
   * host name a `HostNameConstraintError` states. The answer is frozen.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => HostNameRefusal | undefined;
  /** The first option `name` breaks, or `undefined` where every one admits it. */
  readonly violation: (name: HostName) => HostNameConstraint | undefined;
  /** The options as resolved. */
  readonly options: ResolvedHostNameParserOptions;
}

/**
 * A parser of host names that may refuse an internationalized one. With no option set it reads
 * every host name, as {@link parseHostName} does. No combination of options is incoherent.
 *
 * @throws TypeError if `allowIdn` is given and is not a boolean
 */
export function hostNameParser(options: HostNameParserOptions = {}): HostNameParser {
  if (options.allowIdn !== undefined && typeof options.allowIdn !== 'boolean') {
    throw new TypeError('allowIdn must be a boolean');
  }
  const allowIdn = options.allowIdn ?? true;

  function judge(idn: boolean): HostNameConstraint | undefined {
    return !allowIdn && idn ? 'ALLOW_IDN' : undefined;
  }

  return Object.freeze({
    parse(text: string): HostName {
      const name = parseHostName(text);
      const broken = judge(isIdnHostName(name));
      if (broken !== undefined) {
        throw new HostNameConstraintError(broken, name, text);
      }
      return name;
    },
    tryParse(text: string): HostName | undefined {
      const name = tryParseHostName(text);
      return name !== undefined && judge(isIdnHostName(name)) === undefined ? name : undefined;
    },
    isValid(text: string): boolean {
      const name = tryParseHostName(text);
      return name !== undefined && judge(isIdnHostName(name)) === undefined;
    },
    refusal(text: string): HostNameRefusal | undefined {
      requireString(text);
      const judged = judgeHostName(text);
      if (isRefusal(judged)) {
        return hostSyntaxRefusal(judged, text);
      }
      const name = judged.unicode as HostName;
      const broken = judge(isIdnHostName(name));
      return broken === undefined
        ? undefined
        : Object.freeze({ constraint: broken, hostName: name });
    },
    violation(name: HostName): HostNameConstraint | undefined {
      return judge(isIdnHostName(name));
    },
    options: Object.freeze({ allowIdn }),
  });
}
