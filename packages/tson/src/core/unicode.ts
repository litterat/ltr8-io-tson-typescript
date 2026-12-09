import { type Unicode, unicodeRuntime } from '@ltr8/unicode-identifier';

/**
 * The Unicode version this processor judges a name by ([TSON-DATA] §8.2): the version of
 * `Identifier_Status` and of the confusables map every name-hygiene mechanism reads, and the
 * version a refusal names.
 *
 * It is the version of the host's character data. Every other property a name is judged by is
 * asked of the host, so the two tables carried are the ones of the version the host holds, and a
 * processor answers as one Unicode version throughout. Two processors on hosts of different
 * versions can then differ, and each says which version it judged by.
 *
 * One function, so that the version is one decision and every reader, linker and schema loader
 * reads the same tables.
 */
export function unicode(): Unicode {
  return unicodeRuntime();
}
