/**
 * A text the internet library refuses as a host or a host name, in TSON's words: the label quoted,
 * the character by its code point, and the fix where there is one ([TSON-DATA] §5.5).
 *
 * The library's refusal holds a reason, an index and the IDNA2008 rule broken, and nothing of the
 * text, so what the words name is read back from the text at the index: the label the index falls
 * in, and its U-label where it is written as an A-label. The wording is TSON's and not the
 * library's, whose detail may change with its hub's cases.
 */

import {
  decodePunycode,
  encodePunycode,
  idnaUnicodeVersion,
  isValidHostName,
  type HostSyntaxRefusal,
  type IdnaViolation,
} from '@ltr8/internet';
import { nfc } from '@ltr8/unicode-identifier';
import { codePointName, quote } from '@ltr8/unicode-units';
import { TsonInternalError } from '../../core/errors.js';

/** The longest label, in octets of its A-label form (RFC 1035 §2.3.4). */
const MAX_LABEL_OCTETS = 63;
/** The longest name, in octets of its A-label form (RFC 1035 §2.3.4). */
const MAX_NAME_OCTETS = 253;
const ACE_PREFIX = 'xn--';

/**
 * What is wrong with `text`, refused as `refused` says, worded to follow `it `: `is empty, ...`,
 * `has the label ...`.
 *
 * @throws TsonInternalError if the refusal does not fit the text: a label reason with no index,
 *   or an IDNA2008 reason with no violation
 */
export function hostDetail(text: string, refused: HostSyntaxRefusal): string {
  switch (refused.reason) {
    case 'EMPTY':
      return 'is empty, and a host name has at least one label';
    case 'PERCENT_ENCODED':
      return (
        'is percent-encoded, which is URI syntax rather than a host name -- write the characters ' +
        'themselves'
      );
    case 'TRAILING_DOT':
      return `ends with a dot, and a host name carries no trailing dot -- write ${quote(text.slice(0, -1))}`;
    case 'EMPTY_LABEL':
      return 'has an empty label -- two dots together, or a leading dot';
    case 'LAST_LABEL_DIGIT':
      return (
        "ends in a label beginning with a digit, and a host name's last label begins with a " +
        'letter -- a dotted-quad is an IPv4 address, not a host name'
      );
    case 'NAME_TOO_LONG':
      return (
        `is ${String(nameOctets(text))} octets as A-labels, and a host name is at most ` +
        String(MAX_NAME_OCTETS)
      );
    case 'ZONE_IDENTIFIER':
      return 'carries a zone identifier, which is local to one machine and not part of a host';
    case 'NOT_IPV6':
      return "is not an IPv6 address, and a host holding ':' or '[' must be one";
    case 'NOT_IPV4':
      return "is not an IPv4 address, and a host name's last label begins with a letter";
    case 'BIDI_RULE':
      return bidi(labelAt(text, indexOf(refused)), violationOf(refused));
    default:
      return labelDetail(text, refused);
  }
}

/** A label's own refusal. */
function labelDetail(name: string, refused: HostSyntaxRefusal): string {
  const at = indexOf(refused);
  const label = labelAt(name, at);
  const reason = refused.reason;
  if (label.kind === 'LDH') {
    let predicate: string;
    switch (reason) {
      case 'LABEL_CHARACTER':
        predicate =
          name.charAt(at) === '_'
            ? "holds '_', a DNS name character and not a host name one: a label is letters, " +
              'digits and hyphens'
            : `holds ${quote(name.charAt(at))}, and a label is letters, digits and hyphens`;
        break;
      case 'LABEL_HYPHEN':
        predicate = 'begins or ends with a hyphen';
        break;
      case 'RESERVED_HYPHENS':
        predicate =
          'has hyphens in its third and fourth places, which are reserved for A-labels (RFC 5890 ' +
          '§2.3.1)';
        break;
      case 'LABEL_TOO_LONG':
        predicate = tooLong(label.written.length);
        break;
      default:
        throw new TsonInternalError(`an LDH label refused as ${reason}`);
    }
    return `has the label ${quote(label.written)}, which ${predicate}`;
  }
  if (label.kind === 'A_LABEL') {
    if (reason === 'NOT_AN_A_LABEL') {
      return label.uLabel === undefined || isAscii(label.uLabel)
        ? `has the label ${quote(label.written)}, which begins 'xn--' and is not an A-label: its ` +
            'rest does not decode to an internationalized label'
        : `has the label ${quote(label.written)}, which is not the A-label of its own U-label ` +
            quote(label.uLabel);
    }
    if (reason === 'LABEL_TOO_LONG') {
      return `has the label ${quote(label.written)}, which ${tooLong(label.written.length)}`;
    }
    return (
      `has the A-label ${quote(label.written)}, whose U-label ${quote(label.uLabel ?? '')} ` +
      uLabelPredicate(refused, label.uLabel ?? '')
    );
  }
  if (reason === 'LABEL_TOO_LONG') {
    const encoded = encodePunycode(label.uLabel ?? '');
    return (
      `has the label ${quote(label.written)}` +
      (encoded === undefined
        ? ', too long to encode'
        : `, which ${tooLong(ACE_PREFIX.length + encoded.length)}`)
    );
  }
  return (
    `has the label ${quote(label.written)}, which ${uLabelPredicate(refused, label.uLabel ?? '')}` +
    suggestion(name)
  );
}

function tooLong(octets: number): string {
  return (
    `is ${String(octets)} octets as an A-label, and a label is at most ` + String(MAX_LABEL_OCTETS)
  );
}

/** RFC 5891 §5.4's checks of a U-label, as the predicate its refusal states. */
function uLabelPredicate(refused: HostSyntaxRefusal, uLabel: string): string {
  switch (refused.reason) {
    case 'NOT_NFC':
      return 'is not in Normalization Form C';
    case 'RESERVED_HYPHENS':
      return 'has hyphens in its third and fourth places (RFC 5891 §4.2.3.1)';
    case 'LABEL_HYPHEN':
      return 'begins or ends with a hyphen';
    case 'LEADING_COMBINING_MARK':
      return 'begins with a combining mark (RFC 5891 §4.2.3.2)';
    case 'CHARACTER_NOT_PERMITTED':
      return characterPredicate(violationOf(refused), uLabel);
    default:
      throw new TsonInternalError(`a U-label refused as ${refused.reason}`);
  }
}

/**
 * The character a U-label may not hold, by its code point. The violation's index is in the
 * U-label, which for an A-label is not the text, so the code point is read from the U-label.
 */
function characterPredicate(violation: IdnaViolation, uLabel: string): string {
  const codePoint = uLabel.codePointAt(violation.index ?? 0) ?? 0;
  const name = codePointName(codePoint);
  switch (violation.rule) {
    case 'CHARACTER_OUT_OF_CONTEXT':
      return `holds ${name} where RFC 5892's contextual rule for it does not hold`;
    case 'UNASSIGNED_CHARACTER':
      return (
        `holds ${name}, which is not assigned in Unicode ${idnaUnicodeVersion()}, this ` +
        "processor's version"
      );
    default: {
      const character = String.fromCodePoint(codePoint);
      return character.toLowerCase() !== character
        ? `holds the uppercase ${name}, and a host name has no uppercase beyond ASCII`
        : `holds ${name}, which IDNA2008 does not permit in a host name (RFC 5892)`;
    }
  }
}

/** RFC 5893's Bidi rule broken by `label`, as its U-label. */
function bidi(label: Label, violation: IdnaViolation): string {
  const uLabel = label.uLabel ?? '';
  let broken: string;
  switch (violation.rule) {
    case 'BIDI_RULE_1':
      broken =
        uLabel.length === 0
          ? 'it is empty, and a label of a name holding right-to-left text must begin with a ' +
            'left-to-right or right-to-left character (RFC 5893 §2 rule 1)'
          : 'its first character is neither left-to-right nor right-to-left, which a label of a ' +
            'name holding right-to-left text must begin with (RFC 5893 §2 rule 1)';
      break;
    case 'BIDI_RULE_2':
    case 'BIDI_RULE_5': {
      const rtl = violation.rule === 'BIDI_RULE_2';
      broken =
        `${codePointName(uLabel.codePointAt(violation.index ?? 0) ?? 0)} has a bidi class a ` +
        `${rtl ? 'right-to-left' : 'left-to-right'} label cannot hold (RFC 5893 §2 rule ` +
        `${rtl ? '2' : '5'})`;
      break;
    }
    case 'BIDI_RULE_3':
      broken =
        'a right-to-left label must end in a right-to-left character or a digit (RFC 5893 §2 ' +
        'rule 3)';
      break;
    case 'BIDI_RULE_4':
      broken =
        'a right-to-left label cannot mix European and Arabic-Indic digits (RFC 5893 §2 rule 4)';
      break;
    case 'BIDI_RULE_6':
      broken =
        'a left-to-right label must end in a left-to-right character or a digit (RFC 5893 §2 ' +
        'rule 6)';
      break;
    default:
      throw new TsonInternalError(`a Bidi refusal with the rule ${violation.rule}`);
  }
  return `holds right-to-left text, and its label ${quote(uLabel)} breaks the Bidi rule: ${broken}`;
}

/** The lower-case, Normalization Form C spelling of `name` as a fix to name, where that is a host name. */
function suggestion(name: string): string {
  const fixed = nfc(name.toLowerCase());
  return fixed !== name && isValidHostName(fixed) ? ` -- write ${quote(fixed)}` : '';
}

/** The name's length in its A-label form, every label of it already judged. */
function nameOctets(name: string): number {
  let octets = -1;
  let start = 0;
  for (;;) {
    const dot = name.indexOf('.', start);
    const label = labelOf(name, start, dot < 0 ? name.length : dot);
    octets +=
      1 +
      (label.kind === 'U_LABEL'
        ? ACE_PREFIX.length + (encodePunycode(label.uLabel ?? '')?.length ?? 0)
        : label.written.length);
    if (dot < 0) return octets;
    start = dot + 1;
  }
}

function indexOf(refused: HostSyntaxRefusal): number {
  if (refused.index === undefined) {
    throw new TsonInternalError(`a host refused as ${refused.reason} names no place`);
  }
  return refused.index;
}

function violationOf(refused: HostSyntaxRefusal): IdnaViolation {
  if (refused.idnaViolation === undefined) {
    throw new TsonInternalError(`a host refused as ${refused.reason} names no IDNA2008 rule`);
  }
  return refused.idnaViolation;
}

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) return false;
  }
  return true;
}

function asciiLowercase(text: string): string {
  let folded = '';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    folded += String.fromCharCode(unit >= 0x41 && unit <= 0x5a ? unit + 0x20 : unit);
  }
  return folded;
}

/**
 * One label of a name: as written, and the U-label it stands for -- its ASCII-folded self where it
 * is written beyond ASCII, its Punycode decoded where it is written as an A-label, or undefined
 * where that does not decode.
 */
interface Label {
  readonly written: string;
  readonly kind: 'LDH' | 'A_LABEL' | 'U_LABEL';
  readonly uLabel: string | undefined;
}

/** The label index `at` falls in: the one beginning there, or holding it. */
function labelAt(name: string, at: number): Label {
  const start = at === 0 ? 0 : name.lastIndexOf('.', at - 1) + 1;
  const dot = name.indexOf('.', at);
  return labelOf(name, start, dot < 0 ? name.length : dot);
}

function labelOf(name: string, start: number, end: number): Label {
  const written = name.slice(start, end);
  const folded = asciiLowercase(written);
  if (!isAscii(written)) return { written, kind: 'U_LABEL', uLabel: folded };
  if (!folded.startsWith(ACE_PREFIX)) return { written, kind: 'LDH', uLabel: folded };
  return { written, kind: 'A_LABEL', uLabel: decodePunycode(folded.slice(ACE_PREFIX.length)) };
}
