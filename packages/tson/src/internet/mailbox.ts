/**
 * A mailbox, `local-part "@" domain`: by default RFC 5321 section 4.1.2's `Mailbox` with a
 * `Dot-string` local part, which a configured parser's options widen:
 *
 * ```
 * mailbox       = dot-atom-text "@" host-name
 * dot-atom-text = 1*atext *("." 1*atext)
 * atext         = ALPHA / DIGIT / "!" / "#" / "$" / "%" / "&" / "'" / "*" / "+" / "-" / "/" /
 *                 "=" / "?" / "^" / "_" / "`" / "{" / "|" / "}" / "~"
 * ```
 *
 * `ALPHA` and `DIGIT` are US-ASCII's. The local part is RFC 5322 section 3.2.3's `dot-atom-text`,
 * at most 64 octets of UTF-8 (RFC 5321 section 4.5.3.1.1), and the domain is a host name as
 * `parseHostName` reads one, its labels written in ASCII. A host name is at most 253 octets,
 * which keeps a domain within RFC 5321 section 4.5.3.1.2's 255.
 *
 * Nothing else is read under any option: no quoted-string local part, address literal, comment or
 * folding white space, and none of RFC 5322 section 4.4's obsolete forms.
 */

import {
  MailboxSyntaxError,
  type MailboxSyntaxReason,
  type MailboxSyntaxRefusal,
} from './errors.js';
import {
  hostSyntaxError,
  hostSyntaxRefusal,
  isRefusal,
  judgeHostName,
  type HostFault,
} from './hostName.js';
import { requireString } from './quote.js';

declare const mailboxBrand: unique symbol;

/**
 * A mailbox, held as its text as written, as in `ada.lovelace@example.com`.
 *
 * It is a string, so it is immutable, and two are the same mailbox exactly when they are `===`:
 * the local part is case-sensitive (RFC 5321 section 2.4), and the domain is not folded here, so
 * `ada@Example.COM` and `ada@example.com` are two. Only {@link parseMailbox},
 * {@link tryParseMailbox} and a configured parser make one.
 */
export type Mailbox = string & { readonly [mailboxBrand]: true };

/** The options of a mailbox parser, each off until given. Each widens what is read. */
export interface MailboxParserOptions {
  /**
   * Whether the domain may be any `dot-atom-text`, as RFC 5322 section 3.4.1's `addr-spec`
   * writes it, where a host name is otherwise required, with no length limit on either side;
   * false by default.
   */
  readonly allowDotAtomDomain?: boolean;
  /**
   * Whether a mailbox may be internationalized (RFC 6531): `atext` also any character beyond
   * US-ASCII but a surrogate standing alone (RFC 6532's `UTF8-non-ascii`), and a host-name
   * domain's labels U-labels as well as A-labels; false by default.
   */
  readonly allowInternationalized?: boolean;
}

/** A mailbox parser's options as resolved: every one stated. */
export interface ResolvedMailboxParserOptions {
  readonly allowDotAtomDomain: boolean;
  readonly allowInternationalized: boolean;
}

/**
 * Reads a mailbox under its options. Frozen, and safe to share. Its options widen what a mailbox
 * may be and narrow nothing, so a mailbox read breaks no constraint and there is no `violation`.
 */
export interface MailboxParser {
  /**
   * The mailbox `text` is, as written.
   *
   * @throws MailboxSyntaxError if the text is not a mailbox under the options
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => Mailbox;
  /** The mailbox `text` is, or `undefined` where it is not one under the options. */
  readonly tryParse: (text: string) => Mailbox | undefined;
  /** Whether {@link parse} would return a mailbox. */
  readonly isValid: (text: string) => boolean;
  /**
   * Why and where {@link parse} would refuse `text`, as data and without an error made, or
   * `undefined` where it would return a mailbox. The answer is frozen, and is what the
   * `MailboxSyntaxError` of {@link parse} states: the same reason, the same index or none, and,
   * where the domain is no host name, the domain's own refusal as its `cause`, data too.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => MailboxSyntaxRefusal | undefined;
  /** The options as resolved. */
  readonly options: ResolvedMailboxParserOptions;
}

const ATEXT = "!#$%&'*+-/=?^_`{|}~";

/** The most octets of UTF-8 a local part holds (RFC 5321 section 4.5.3.1.1). */
const LOCAL_PART_OCTETS = 64;

/** RFC 5322 section 3.2.3's `atext`, of US-ASCII alone. */
function isAtext(unit: number): boolean {
  return (
    (unit >= 0x61 && unit <= 0x7a) ||
    (unit >= 0x41 && unit <= 0x5a) ||
    (unit >= 0x30 && unit <= 0x39) ||
    (unit < 0x80 && ATEXT.includes(String.fromCharCode(unit)))
  );
}

/**
 * A mailbox refused, as the scan answers it: plain data, so that a read that only asks whether
 * a text is a mailbox builds nothing more. {@link syntaxRefusal} makes of it what a caller is
 * answered and an error states.
 */
interface MailboxFault {
  readonly reason: MailboxSyntaxReason;
  /** In UTF-16 units; absent where the reason names no place. */
  readonly index?: number;
  /** The domain's own refusal, for `DOMAIN` and `DOMAIN_TOO_LONG`. */
  readonly domain?: HostFault;
}

/**
 * The UTF-16 units of RFC 6532's `UTF8-non-ascii` character at `i`, which is `atext` in an
 * internationalized mailbox, or 0 where there is none: a surrogate standing alone.
 */
function nonAscii(text: string, i: number): number {
  const unit = text.charCodeAt(i);
  if (unit < 0xd800 || unit > 0xdfff) return 1;
  if (unit > 0xdbff || i + 1 >= text.length) return 0;
  const next = text.charCodeAt(i + 1);
  return next >= 0xdc00 && next <= 0xdfff ? 2 : 0;
}

/** The octets of the UTF-8 of `text[0..to)`, which holds no surrogate standing alone. */
function utf8Octets(text: string, to: number): number {
  let octets = 0;
  for (let i = 0; i < to; i++) {
    const unit = text.charCodeAt(i);
    // Each half of a surrogate pair counts two of its character's four.
    octets += unit < 0x80 ? 1 : unit < 0x800 || (unit >= 0xd800 && unit <= 0xdfff) ? 2 : 3;
  }
  return octets;
}

/**
 * The index of the `@`, or the refusal. The local part is read from the left up to the `@`; a
 * host-name domain is then the host name's to judge, and a `dot-atom-text` one is read on as the
 * local part is.
 */
function scan(text: string, dotAtom: boolean, internationalized: boolean): number | MailboxFault {
  let at = -1;
  let inAtom = false;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (isAtext(unit)) {
      inAtom = true;
    } else if (unit >= 0x80) {
      const width = internationalized ? nonAscii(text, i) : 0;
      if (width === 0) return { reason: 'CHARACTER', index: i };
      inAtom = true;
      i += width - 1;
    } else if (unit === 0x2e) {
      if (!inAtom) return { reason: 'EMPTY_ATOM', index: i };
      inAtom = false;
    } else if (unit === 0x40) {
      if (at >= 0) return { reason: 'SECOND_AT', index: i };
      if (i === 0) return { reason: 'EMPTY_LOCAL_PART', index: i };
      if (!inAtom) return { reason: 'EMPTY_ATOM', index: i };
      at = i;
      inAtom = false;
      if (!dotAtom) break;
    } else {
      return { reason: 'CHARACTER', index: i };
    }
  }
  if (at < 0) return { reason: 'MISSING_AT', index: text.length };
  if (!dotAtom) return hostNameDomain(text, at, internationalized);
  if (at === text.length - 1) return { reason: 'EMPTY_DOMAIN', index: text.length };
  return inAtom ? at : { reason: 'EMPTY_ATOM', index: text.length };
}

/** The judgement of a local part read to the `@` at `at`, and of the host-name domain after it. */
function hostNameDomain(
  text: string,
  at: number,
  internationalized: boolean,
): number | MailboxFault {
  if (utf8Octets(text, at) > LOCAL_PART_OCTETS) return { reason: 'LOCAL_PART_TOO_LONG' };
  if (at === text.length - 1) return { reason: 'EMPTY_DOMAIN', index: text.length };
  const second = text.indexOf('@', at + 1);
  if (second >= 0) return { reason: 'SECOND_AT', index: second };
  if (!internationalized) {
    for (let i = at + 1; i < text.length; i++) {
      if (text.charCodeAt(i) >= 0x80) return { reason: 'CHARACTER', index: i };
    }
  }
  const judged = judgeHostName(text.slice(at + 1));
  if (isRefusal(judged)) {
    return judged.index === undefined
      ? { reason: 'DOMAIN_TOO_LONG', domain: judged }
      : { reason: 'DOMAIN', index: at + 1 + judged.index, domain: judged };
  }
  return at;
}

/**
 * A scan's refusal of `text` as it is answered to a caller and as the error states it: frozen,
 * the domain's own refusal within it as the host name's is answered, of the text after the `@`.
 */
function syntaxRefusal(fault: MailboxFault, text: string): MailboxSyntaxRefusal {
  return Object.freeze({
    reason: fault.reason,
    ...(fault.index === undefined ? {} : { index: fault.index }),
    ...(fault.domain === undefined
      ? {}
      : { cause: hostSyntaxRefusal(fault.domain, text.slice(text.indexOf('@') + 1)) }),
  });
}

/** The error a refusal of `text` is thrown as: every field of it the refusal's. */
function syntaxError(refused: MailboxSyntaxRefusal, text: string): MailboxSyntaxError {
  return new MailboxSyntaxError(
    refused.reason,
    refused.index,
    text,
    refused.cause === undefined ? undefined : hostSyntaxError('a host name', refused.cause),
  );
}

function flag(value: unknown, option: string): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') {
    throw new TypeError(`${option} must be a boolean`);
  }
  return value;
}

/**
 * A parser of mailboxes under options that widen what one may be. With no option set it reads
 * RFC 5321's mailbox, as {@link parseMailbox} does. No combination of options is incoherent.
 *
 * @throws TypeError if an option is given and is not a boolean
 */
export function mailboxParser(options: MailboxParserOptions = {}): MailboxParser {
  const allowDotAtomDomain = flag(options.allowDotAtomDomain, 'allowDotAtomDomain');
  const allowInternationalized = flag(options.allowInternationalized, 'allowInternationalized');

  function isValid(text: string): boolean {
    return (
      typeof text === 'string' &&
      typeof scan(text, allowDotAtomDomain, allowInternationalized) === 'number'
    );
  }

  return Object.freeze({
    parse(text: string): Mailbox {
      requireString(text);
      const scanned = scan(text, allowDotAtomDomain, allowInternationalized);
      if (typeof scanned !== 'number') {
        throw syntaxError(syntaxRefusal(scanned, text), text);
      }
      return text as Mailbox;
    },
    tryParse(text: string): Mailbox | undefined {
      return isValid(text) ? (text as Mailbox) : undefined;
    },
    isValid,
    refusal(text: string): MailboxSyntaxRefusal | undefined {
      requireString(text);
      const scanned = scan(text, allowDotAtomDomain, allowInternationalized);
      return typeof scanned === 'number' ? undefined : syntaxRefusal(scanned, text);
    },
    options: Object.freeze({ allowDotAtomDomain, allowInternationalized }),
  });
}

const SMTP = mailboxParser();

/**
 * Reads a mailbox from its text, with no option set: RFC 5321's mailbox, a local part of one or
 * more atoms of `atext` separated by single dots, of at most 64 octets, an `@`, and a domain that
 * is a host name of ASCII labels.
 *
 * @returns the mailbox, which is the text as given
 * @throws MailboxSyntaxError if the text is not in that form
 * @throws TypeError if `text` is not a string
 */
export function parseMailbox(text: string): Mailbox {
  return SMTP.parse(text);
}

/**
 * The mailbox as {@link parseMailbox} reads it, or `undefined`; throws nothing on a supported
 * runtime.
 */
export function tryParseMailbox(text: string): Mailbox | undefined {
  return SMTP.tryParse(text);
}

/** Whether {@link parseMailbox} would return a mailbox; throws nothing on a supported runtime. */
export function isValidMailbox(text: string): boolean {
  return SMTP.isValid(text);
}

/**
 * Why and where {@link parseMailbox} would refuse `text`, as data and without an error made, or
 * `undefined` where it would return a mailbox. The answer is frozen, and is what the
 * `MailboxSyntaxError` of {@link parseMailbox} states: the same reason, the same index or none,
 * and, where the domain is no host name, the domain's own refusal as its `cause`, data too.
 *
 * @throws TypeError if `text` is not a string
 */
export function mailboxRefusal(text: string): MailboxSyntaxRefusal | undefined {
  return SMTP.refusal(text);
}

/** The text before the `@`, as written. */
export function mailboxLocalPart(mailbox: Mailbox): string {
  requireString(mailbox, 'mailbox');
  return mailbox.slice(0, mailbox.indexOf('@'));
}

/** The text after the `@`, as written. */
export function mailboxDomain(mailbox: Mailbox): string {
  requireString(mailbox, 'mailbox');
  return mailbox.slice(mailbox.indexOf('@') + 1);
}
