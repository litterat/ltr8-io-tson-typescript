/**
 * The host's own character data, asked a property at a time.
 *
 * A host carries the Unicode Character Database of one Unicode version, and answers for it
 * through the property escapes of its regular expressions. Every property a host can answer is
 * asked here and carried nowhere: `XID_Start`, `General_Category`, `Script`,
 * `Default_Ignorable_Code_Point`. So a text is judged by the version its host holds, which
 * `version.ts`'s `hostUnicodeVersion` tells and a report names.
 */

/**
 * Whether a code point has `property` in the host's data: `property` is what a property escape
 * holds, `XID_Start` or `Script=Latin`. A number that is no code point has no property.
 *
 * @throws SyntaxError if the host knows no such property or value.
 */
export function hostProperty(property: string): (codePoint: number) => boolean {
  const pattern = new RegExp(`^\\p{${property}}$`, 'u');
  return (codePoint) =>
    codePoint >>> 0 === codePoint &&
    codePoint <= 0x10ffff &&
    pattern.test(String.fromCodePoint(codePoint));
}

/** {@link hostProperty}, or `undefined` where the host knows no such property or value. */
export function hostPropertyIfKnown(
  property: string,
): ((codePoint: number) => boolean) | undefined {
  try {
    return hostProperty(property);
  } catch {
    return undefined;
  }
}
