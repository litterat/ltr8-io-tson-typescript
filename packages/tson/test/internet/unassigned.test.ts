import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Library from '../../src/internet/index.js';

/**
 * A U-label that holds a code point the tables' Unicode version does not assign is judged in the
 * order of every other, and is answered alike on every runtime, one of a later version that knows
 * the code point among them. U+0378 is assigned by no version so far.
 */
const NEW = '͸';
const BEH = 'ب';
const ZWNJ = '‌';

/** A name, and its reason, its index in UTF-16 units, and the index of its label. */
const REFUSED: readonly (readonly [string, Library.HostSyntaxReason, number, number])[] = [
  [`é${NEW}.example`, 'NOT_NFC', 0, 0],
  [`${NEW}é.example`, 'NOT_NFC', 0, 0],
  [`x.é${NEW}`, 'NOT_NFC', 2, 2],
  [`\u{105D2}̇${NEW}.example`, 'NOT_NFC', 0, 0],
  [`ab--${NEW}.example`, 'RESERVED_HYPHENS', 2, 0],
  [`-${NEW}.example`, 'LABEL_HYPHEN', 0, 0],
  [`${NEW}-.example`, 'LABEL_HYPHEN', 1, 0],
  [`́${NEW}.example`, 'LEADING_COMBINING_MARK', 0, 0],
  // A mark after the code point is in order there, and composes with nothing across it.
  [`e${NEW}́.example`, 'CHARACTER_NOT_PERMITTED', 1, 0],
  [`b́${NEW}̖.example`, 'CHARACTER_NOT_PERMITTED', 2, 0],
  [`a${NEW}.example`, 'CHARACTER_NOT_PERMITTED', 1, 0],
  // The first from the left, whichever rule it breaks.
  [`Ü${NEW}.example`, 'CHARACTER_NOT_PERMITTED', 0, 0],
  [`${NEW}Ü.example`, 'CHARACTER_NOT_PERMITTED', 0, 0],
  // ZWNJ before a code point that joins nothing, and one that comes after it.
  [`${BEH}${ZWNJ}${NEW}`, 'CHARACTER_NOT_PERMITTED', 1, 0],
  [`${BEH}${ZWNJ}${NEW}${BEH}`, 'CHARACTER_NOT_PERMITTED', 1, 0],
  [`${BEH}${NEW}${ZWNJ}${BEH}`, 'CHARACTER_NOT_PERMITTED', 1, 0],
  // Code points Unicode 17.0 assigns: U+1ACF, a mark, and U+088F, a letter that joins.
  ['b᫏̖.example', 'CHARACTER_NOT_PERMITTED', 1, 0],
  [`${BEH}${ZWNJ}࢏`, 'CHARACTER_NOT_PERMITTED', 1, 0],
];

/** The answers of a name by every format that holds one. */
function answers(library: typeof Library): void {
  const mailbox = library.mailboxParser({ allowInternationalized: true });
  for (const [text, reason, index, labelIndex] of REFUSED) {
    const named = { reason, index };
    expect(library.hostNameRefusal(text), text).toMatchObject(named);
    expect(library.hostRefusal(text), text).toMatchObject(named);
    expect(library.hostPortRefusal(`${text}:80`), text).toMatchObject({
      reason: 'HOST',
      index,
      cause: named,
    });
    expect(mailbox.refusal(`a@${text}`), text).toMatchObject({
      reason: 'DOMAIN',
      index: index + 2,
      cause: named,
    });
    expect(() => library.parseHostName(text), text).toThrow(
      expect.objectContaining(named) as Error,
    );
    expect(library.isValidHostName(text), text).toBe(false);
    expect(library.isValidHost(text), text).toBe(false);
    expect(library.isValidHostPort(`${text}:80`), text).toBe(false);
    expect(mailbox.isValid(`a@${text}`), text).toBe(false);

    // The same of the label written as an A-label, at the label's start.
    const ascii = text
      .split('.')
      .map((label) =>
        /^[\0-\x7F]*$/u.test(label) ? label : `xn--${library.encodePunycode(label) ?? ''}`,
      )
      .join('.');
    expect(library.hostNameRefusal(ascii), ascii).toMatchObject({ reason, index: labelIndex });
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('@ltr8/unicode-identifier');
  vi.resetModules();
});

describe('a U-label that holds an unassigned code point', () => {
  it('is judged in the order of every U-label', async () => {
    answers(await import('../../src/internet/index.js'));
  });

  it("names the code point's own rule where it is the one refused", async () => {
    const { hostNameRefusal } = await import('../../src/internet/index.js');
    const rule = (text: string) => hostNameRefusal(text)?.idnaViolation?.rule;
    expect(rule(`a${NEW}`)).toBe('UNASSIGNED_CHARACTER');
    expect(rule(`Ü${NEW}`)).toBe('DISALLOWED_CHARACTER');
    expect(rule(`${BEH}${ZWNJ}${NEW}`)).toBe('CHARACTER_OUT_OF_CONTEXT');
    expect(rule(`${BEH}${ZWNJ}࢏`)).toBe('CHARACTER_OUT_OF_CONTEXT');
    expect(rule(`é${NEW}`)).toBeUndefined();
  });

  it('is answered alike where normalize is of a later version that composes it', async () => {
    const library = await import('../../src/internet/index.js');
    // To this host U+0378 is a mark of class 220: it goes before those of class 230, and
    // composes with `e`, `a` and the letter before it.
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its string below
    const host = String.prototype.normalize;
    vi.spyOn(String.prototype, 'normalize').mockImplementation(function (this: string, form) {
      const ordered = this.replace(/([̀-̔]+)͸/gu, '͸$1');
      return host.call(ordered.replace(/[eaÜب]͸/gu, 'ê'), form);
    });
    expect(`a${NEW}`.normalize('NFC')).toBe('ê');
    answers(library);
  });

  it('is answered alike where the joining data is of a later version that knows it', async () => {
    vi.resetModules();
    vi.doMock(import('@ltr8/unicode-identifier'), async (original) => {
      const known = await original();
      const added = (codePoint: number) => codePoint === 0x378 || codePoint === 0x88f;
      return {
        ...known,
        joiningType: (codePoint: number) =>
          added(codePoint) ? ('DUAL_JOINING' as const) : known.joiningType(codePoint),
        isVirama: (codePoint: number) => added(codePoint) || known.isVirama(codePoint),
      };
    });
    const library = await import('../../src/internet/index.js');
    answers(library);
    // Asked of one place in a label, what stands before it has not been judged.
    expect(library.idnaPermitted(`${BEH}${NEW}${ZWNJ}${BEH}`, 2)).toBe(false);
    expect(library.idnaPermitted(`${BEH}${ZWNJ}${BEH}`, 1)).toBe(true);
  });
});
