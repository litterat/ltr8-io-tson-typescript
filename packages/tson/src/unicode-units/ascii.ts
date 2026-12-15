/**
 * Whether every code unit of `text` is ASCII, U+0000 to U+007F.
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) >= 0x80) return false;
  }
  return true;
}

/**
 * `text` with each of `A` to `Z` lower-cased and every other character unchanged, as protocols
 * compare names. `String.prototype.toLowerCase` is wider: it maps some characters beyond ASCII
 * onto ASCII letters (the Kelvin sign U+212A onto `k`) and follows the host's Unicode version,
 * which would make two names equal that no protocol compares as equal. A text with no upper-case
 * ASCII letter is returned as it is.
 *
 * @internal Not exported from the library: no question every port answers alike.
 */
export function asciiLowerCase(text: string): string {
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
