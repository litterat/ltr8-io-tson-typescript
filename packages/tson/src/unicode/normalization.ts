import { hostProperty } from './host.js';

/**
 * The `normalization` facet's five forms ([TSON-SCHEMA] §5.5): the form a text family puts its
 * decoded value into. A token is unquoted and unescaped, then put into the form, and the result is
 * the value -- the one every facet judges and every identity compares, as `0x10` decodes to 16. A
 * written value is never refused for not being in the form.
 *
 * **No comparison goes below NFC** (§5.5, change log §8.2 item 8): two text values are one when,
 * each in its type's form, they are NFC-equal. `NONE` and `NFC` therefore share one equality and
 * differ only in the value a read returns. {@link nfcFloor} is that floor.
 *
 * Every form is the host's: `NFC` and `NFKC` are `String.prototype.normalize`, and
 * `NFKC_CASEFOLD` is NFC of the NFD text with every code point put through its `NFKC_Casefold`
 * value, which {@link nfkcCasefoldOf} derives from the host's normalization and case mappings.
 * So a character a later Unicode version adds is put into a form by a host that carries it and
 * left as written by one that does not.
 * `ASCII_CASEFOLD` maps U+0041..005A to U+0061..007A and nothing else: no Unicode normalization
 * runs, so a full-width or Kelvin-sign spelling stays distinct. It is the comparison the
 * case-insensitive ASCII naming systems state -- RFC 9110 field names, RFC 3986 §3.1 schemes,
 * RFC 4343 DNS names.
 */

/**
 * A form a text is put into before it is judged or compared. `NONE` is the text as written; `NFC`
 * and `NFKC` are Unicode's normalization forms (UAX #15); `NFKC_CASEFOLD` is `toNFKC_Casefold`
 * (NFKC, a full case fold, and the default ignorables removed); `ASCII_CASEFOLD` maps A-Z to a-z
 * and nothing else.
 */
export type Normalization = 'NONE' | 'NFC' | 'NFKC' | 'NFKC_CASEFOLD' | 'ASCII_CASEFOLD';

/** `text` in `form`, the same string when it already is. */
export function applyNormalization(form: Normalization, text: string): string {
  switch (form) {
    case 'NONE':
      return text;
    case 'NFC':
      return nfcFloor(text);
    case 'NFKC':
      return nfkc(text);
    case 'NFKC_CASEFOLD':
      return nfkcCasefold(text);
    case 'ASCII_CASEFOLD':
      return asciiLowercase(text);
  }
}

/** Whether `text` is already in `form`. */
export function holdsNormalization(form: Normalization, text: string): boolean {
  return applyNormalization(form, text) === text;
}

/**
 * `text` in NFC -- the floor no text comparison goes below. Allocation-free for text below U+0300,
 * which no canonical composition or decomposition can change.
 */
export function nfcFloor(text: string): string {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x0300) return text.normalize('NFC');
  }
  return text;
}

/** `text` in NFKC. Allocation-free for ASCII, which is its own NFKC. */
function nfkc(text: string): string {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) return text.normalize('NFKC');
  }
  return text;
}

const isDefaultIgnorable = hostProperty('Default_Ignorable_Code_Point');

/**
 * One code point's `NFKC_Casefold` value (The Unicode Standard §3.13), or `undefined` where it is
 * the code point itself.
 *
 * The host carries no such mapping, so it is derived from what the host does carry, as the
 * property is defined: NFKD, a full case fold, the default ignorable code points removed, then
 * NFKC, repeated until the text stops changing. `ẞ` lowercases to `ß`, which only a second pass
 * folds to `ss`.
 */
export function nfkcCasefoldOf(codePoint: number): string | undefined {
  const written = String.fromCodePoint(codePoint);
  let text = written;
  for (;;) {
    const next = withoutIgnorables(caseFold(text.normalize('NFKD'))).normalize('NFKC');
    if (next === text) return text === written ? undefined : text;
    text = next;
  }
}

/**
 * `CaseFolding.txt`'s full fold (statuses C and F) of `text`, a code point at a time.
 *
 * The host carries case mappings and no case folding. Uppercasing and then lowercasing a code
 * point is its fold in all but three places, each handled here: dotless `ı` folds to itself, the
 * Cherokee letters fold to their uppercase forms, and U+13F8..13FD fold onto U+13F0..13F5.
 * `toUpperCase` and `toLowerCase` are ECMA-262's and locale-independent, and a code point folded
 * alone is in no context a final sigma is.
 */
function caseFold(text: string): string {
  let folded = '';
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint === 0x0131 || (codePoint >= 0x13a0 && codePoint <= 0x13f5)) {
      folded += character;
    } else if (codePoint >= 0x13f8 && codePoint <= 0x13fd) {
      folded += String.fromCodePoint(codePoint - 8);
    } else if (codePoint >= 0xab70 && codePoint <= 0xabbf) {
      folded += String.fromCodePoint(codePoint - 0xab70 + 0x13a0);
    } else {
      folded += character.toUpperCase().toLowerCase();
    }
  }
  return folded;
}

function withoutIgnorables(text: string): string {
  let kept = '';
  for (const character of text) {
    if (!isDefaultIgnorable(character.codePointAt(0) ?? 0)) kept += character;
  }
  return kept;
}

/**
 * `toNFKC_Casefold(NFD(text))` (The Unicode Standard D147): the text decomposed canonically, each
 * code point mapped to its `NFKC_Casefold` value, then the whole text put into NFC. Over ASCII it is lowercasing.
 */
export function nfkcCasefold(text: string): string {
  return mapThenNfc(nfdFloor(text), nfkcCasefoldOf, asciiLowercase);
}

/**
 * `text` in NFD, the step Unicode D147 puts ahead of the `NFKC_Casefold` mapping. Without it a
 * composed and a decomposed spelling that are NFC-equal can fold apart (`Á` + U+0345), and no
 * comparison may go below NFC. Allocation-free for text below U+00C0, which has no canonical
 * decomposition.
 */
function nfdFloor(text: string): string {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0xc0) return text.normalize('NFD');
  }
  return text;
}

/** U+0041..005A mapped to U+0061..007A and nothing else; the same string when there is none. */
export function asciiLowercase(text: string): string {
  let i = 0;
  while (i < text.length && !isAsciiUpper(text.charCodeAt(i))) i++;
  if (i === text.length) return text;
  let out = text.slice(0, i);
  for (; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out += isAsciiUpper(unit) ? String.fromCharCode(unit + 0x20) : (text[i] ?? '');
  }
  return out;
}

function isAsciiUpper(unit: number): boolean {
  return unit >= 0x41 && unit <= 0x5a;
}

/**
 * Puts every code point of `text` through `table` (a code point the table does not name stands for
 * itself), then the result into NFC -- the whole text, since a mapping can leave combining marks
 * that reorder or compose across the boundaries it created. `asciiFast` answers an all-ASCII text
 * without the loop.
 */
function mapThenNfc(
  text: string,
  table: (codePoint: number) => string | undefined,
  asciiFast?: (text: string) => string,
): string {
  let ascii = true;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) {
      ascii = false;
      break;
    }
  }
  if (ascii) return asciiFast === undefined ? text : asciiFast(text);
  let mapped = '';
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    mapped += table(codePoint) ?? character;
  }
  return nfcFloor(mapped);
}

/**
 * How a refusal names a token: `'written'`, and where the type's form changed it, the value it was
 * read as -- `'PUT' (read as 'put' under NFKC_CASEFOLD)` (§5.5). The facets judge the value, so the
 * message states it; the written spelling leads because it is the text a reader has to find in the
 * document.
 */
export function describeToken(written: string, value: string, form: Normalization): string {
  return written === value ? `'${written}'` : `'${written}' (read as '${value}' under ${form})`;
}
