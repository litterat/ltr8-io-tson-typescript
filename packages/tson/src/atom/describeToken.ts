import { type Normalization } from '@ltr8/unicode-identifier';
import { quote } from '../unicode-units/index.js';

/**
 * How a refusal names a token: the written text quoted by `quote`, and where the type's form
 * changed it, the value it was read as -- `"PUT" (read as "put" under NFKC_CASEFOLD)` (§5.5). The
 * facets judge the value, so the message states it; the written spelling leads because it is the
 * text a reader has to find in the document.
 */
export function describeToken(written: string, value: string, form: Normalization): string {
  return written === value
    ? quote(written)
    : `${quote(written)} (read as ${quote(value)} under ${form})`;
}
