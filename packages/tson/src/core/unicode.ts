import { unicodeOf, type Unicode } from '../unicode/version.js';

/**
 * The Unicode version this processor judges a name by ([TSON-DATA] §8.2): the version of
 * `Identifier_Status` and of the confusables map every name-hygiene mechanism reads, and the
 * version a refusal names.
 *
 * One function, so that the version is one decision and every reader, linker and schema loader
 * reads the same tables.
 */
export function unicode(): Unicode {
  return unicodeOf('16.0');
}
