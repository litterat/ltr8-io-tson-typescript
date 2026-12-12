/** The code points of a text a message quotes at most; `...` stands for any that follow. */
export const QUOTE_BOUND = 40;

/** The General_Category values a quotation escapes: Cc, Cf, Zl, Zp and Cs. */
const ESCAPED = /^[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]$/u;

/**
 * Text a message quotes, which is text a read refused and so may be anything: in double quotes,
 * its first 40 code points and then `...` where more follow, so that a megabyte refused is not a
 * megabyte message. Each character of General_Category Cc, Cf, Zl, Zp or Cs, a lone surrogate
 * among them, is escaped, so that no control, format or separator character reaches a log as
 * written; so are `"` and `\`, so that the quotation reads back as one. An escape is `\uXXXX`,
 * four uppercase hexadecimal digits, or `\u{XXXXX}` for a code point beyond the Basic
 * Multilingual Plane. Every other character, the Hangul fillers (Lo) and all else beyond ASCII,
 * is written as it is. A category is the host's, as every property these libraries read is.
 *
 * The text is quoted over `[from, to)`, counted in UTF-16 units, or in octets where it is a
 * `Uint8Array`, whose every octet is the character of its value. A pair of surrogates is one
 * code point, and the bound never cuts one. Every `ltr8-*` library quotes by this rule.
 */
export function quote(text: string | Uint8Array, from = 0, to: number = text.length): string {
  let out = '"';
  let i = from;
  for (let n = 0; n < QUOTE_BOUND && i < to; n++) {
    let codePoint: number;
    if (typeof text === 'string') {
      const unit = text.charCodeAt(i);
      const next = i + 1 < to ? text.charCodeAt(i + 1) : 0;
      codePoint =
        unit >= 0xd800 && unit <= 0xdbff && next >= 0xdc00 && next <= 0xdfff
          ? (unit - 0xd800) * 0x400 + (next - 0xdc00) + 0x10000
          : unit;
    } else {
      codePoint = text[i] ?? 0;
    }
    i += codePoint > 0xffff ? 2 : 1;
    out += isEscaped(codePoint) ? escape(codePoint) : String.fromCodePoint(codePoint);
  }
  return i < to ? `${out}..."` : `${out}"`;
}

function isEscaped(codePoint: number): boolean {
  return codePoint === 0x22 || codePoint === 0x5c || ESCAPED.test(String.fromCodePoint(codePoint));
}

function escape(codePoint: number): string {
  const hex = codePoint.toString(16).toUpperCase();
  return codePoint > 0xffff ? `\\u{${hex}}` : `\\u${hex.padStart(4, '0')}`;
}
