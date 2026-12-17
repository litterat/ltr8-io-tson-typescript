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

import { numberGrammar, type NumberGrammar } from '@ltr8/number';

/**
 * TRIAL: the longest text the number library reads, its ceiling for `maxLength`; it reads 128 code
 * points where it is given none, and exports neither figure. §9.1's numeric-literal limit is
 * 4,096 digits by default, which no grammar of the library reaches.
 */
export const NUMBER_MAX_LENGTH = 1024;

export const DATA_NUMBERS: NumberGrammar = numberGrammar({
  maxLength: NUMBER_MAX_LENGTH,
  allowPlusSign: true,
  allowLeadingPoint: true,
  allowSeparators: true,
  allowRadixPrefixes: true,
  allowSpecialValues: true,
});

/**
 * TRIAL: RFC 8259's number, every switch off, read to the library's ceiling: the library's own
 * `JSON_NUMBER_GRAMMAR` reads 128 code points and refuses a longer number for its length.
 */
export const JSON_NUMBERS: NumberGrammar = numberGrammar({ maxLength: NUMBER_MAX_LENGTH });
