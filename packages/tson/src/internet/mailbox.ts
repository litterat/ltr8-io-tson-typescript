/**
 * A mailbox, `local-part "@" domain`, read as RFC 5322 section 3.4.1's `addr-spec` with each side
 * its section 3.2.3 `dot-atom-text`:
 *
 * ```
 * mailbox       = dot-atom-text "@" dot-atom-text
 * dot-atom-text = 1*atext *("." 1*atext)
 * atext         = ALPHA / DIGIT / "!" / "#" / "$" / "%" / "&" / "'" / "*" / "+" / "-" / "/" /
 *                 "=" / "?" / "^" / "_" / "`" / "{" / "|" / "}" / "~"
 * ```
 *
 * `ALPHA` and `DIGIT` are US-ASCII's. Nothing else is read: no quoted-string local part, domain
 * literal, comment or folding white space, none of RFC 5322 section 4.4's obsolete forms, and no
 * character beyond US-ASCII. The domain is `dot-atom-text` and is not judged as a host name: a
 * label may begin or end with any `atext` character, a hyphen among them, and no length is
 * applied to either side or to the whole.
 */

import { MailboxSyntaxError, type MailboxSyntaxReason } from './errors.js';
import { requireString } from './quote.js';

declare const mailboxBrand: unique symbol;

/**
 * A mailbox, held as its text as written, as in `ada.lovelace@example.com`.
 *
 * It is a string, so it is immutable, and two are the same mailbox exactly when they are `===`:
 * the local part is case-sensitive (RFC 5321 section 2.4), and the domain, read as
 * `dot-atom-text`, is not interpreted here, so `ada@Example.COM` and `ada@example.com` are two.
 * Only {@link parseMailbox} and {@link tryParseMailbox} make one.
 */
export type Mailbox = string & { readonly [mailboxBrand]: true };

const ATEXT = "!#$%&'*+-/=?^_`{|}~";

/** RFC 5322 section 3.2.3's `atext`, of US-ASCII alone. */
function isAtext(unit: number): boolean {
  return (
    (unit >= 0x61 && unit <= 0x7a) ||
    (unit >= 0x41 && unit <= 0x5a) ||
    (unit >= 0x30 && unit <= 0x39) ||
    (unit < 0x80 && ATEXT.includes(String.fromCharCode(unit)))
  );
}

interface MailboxRefusal {
  readonly reason: MailboxSyntaxReason;
  readonly index: number;
}

/**
 * The index of the `@`, or the refusal. The text is read once from the left and refused at its
 * first fault.
 */
function scan(text: string): number | MailboxRefusal {
  let at = -1;
  let inAtom = false;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (isAtext(unit)) {
      inAtom = true;
    } else if (unit === 0x2e) {
      if (!inAtom) return { reason: 'EMPTY_ATOM', index: i };
      inAtom = false;
    } else if (unit === 0x40) {
      if (at >= 0) return { reason: 'SECOND_AT', index: i };
      if (i === 0) return { reason: 'EMPTY_LOCAL_PART', index: i };
      if (!inAtom) return { reason: 'EMPTY_ATOM', index: i };
      at = i;
      inAtom = false;
    } else {
      return { reason: 'CHARACTER', index: i };
    }
  }
  if (at < 0) return { reason: 'MISSING_AT', index: text.length };
  if (at === text.length - 1) return { reason: 'EMPTY_DOMAIN', index: text.length };
  return inAtom ? at : { reason: 'EMPTY_ATOM', index: text.length };
}

/**
 * Reads a mailbox from its text: one or more atoms of `atext` separated by single dots, an `@`,
 * and the same again, all US-ASCII.
 *
 * @returns the mailbox, which is the text as given
 * @throws MailboxSyntaxError if the text is not in that form, at its first fault from the left
 * @throws TypeError if `text` is not a string
 */
export function parseMailbox(text: string): Mailbox {
  requireString(text);
  const scanned = scan(text);
  if (typeof scanned !== 'number') {
    throw new MailboxSyntaxError(scanned.reason, scanned.index, text);
  }
  return text as Mailbox;
}

/** The mailbox as {@link parseMailbox} reads it, or `undefined`; throws nothing. */
export function tryParseMailbox(text: string): Mailbox | undefined {
  return isValidMailbox(text) ? (text as Mailbox) : undefined;
}

/** Whether {@link parseMailbox} would return a mailbox; throws nothing. */
export function isValidMailbox(text: string): boolean {
  return typeof text === 'string' && typeof scan(text) === 'number';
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
