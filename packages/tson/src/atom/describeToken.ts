import { type Normalization } from '@ltr8/unicode-identifier';

/**
 * How a refusal names a token: `'written'`, and where the type's form changed it, the value it was
 * read as -- `'PUT' (read as 'put' under NFKC_CASEFOLD)` (§5.5). The facets judge the value, so the
 * message states it; the written spelling leads because it is the text a reader has to find in the
 * document.
 */
export function describeToken(written: string, value: string, form: Normalization): string {
  return written === value ? `'${written}'` : `'${written}' (read as '${value}' under ${form})`;
}
