/**
 * §7.6's number grammar: the number library's with every switch on. It is built here, once,
 * because no published standard names it, so the library does not: its consumer does. Base type
 * resolution (§4.3), the schema grammar and every numeric atom (§5.6) read through this one
 * instance, so a text §4 calls a number is one the atoms read.
 *
 * **Every entry point requires the whole text**, per §4.3 ("if and only if its complete text
 * matches the number production"): a scan that stops short of the end is no match, which is what
 * makes `3e` a string rather than a broken float.
 *
 * `tryParse` reads §7.6's `number`. `isHexFloat`, `tryParseHexFloat`, `tryParseRational` and
 * `tryParseComplex` read §7.6's *extended* forms, which are no part of `number` and are each
 * reachable only through a built-in vocabulary atom (`float32`/`float64`; `rational`; `complex`).
 * `parseBinary32` reads a `number` or a hex float to the `float32` atom's value.
 */

import { numberGrammar, type NumberGrammar } from '../number/index.js';

export const DATA_NUMBERS: NumberGrammar = numberGrammar({
  allowPlusSign: true,
  allowLeadingPoint: true,
  allowSeparators: true,
  allowRadixPrefixes: true,
  allowSpecialValues: true,
});
