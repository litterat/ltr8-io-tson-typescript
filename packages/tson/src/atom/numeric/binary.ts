/**
 * Parses and validates against meta.tn's `bytes_type` constructor's encoding-parameterised octet
 * value space ([TSON-SCHEMA] §5.5, RFC 4648). `!bytes` is Part 1's one binary annotation and its
 * spelling is base64 (§5.3): an alphabet is a *spelling* of an octet sequence, not a kind of
 * value, and a schemaless document has no schema to carry a selector, so `!bytes` fixes one
 * alphabet and offers no override. `base64url`/`base32`/`hex` are not Part 1 vocabulary and are
 * never registered as type annotations (`reader/schemaless/vocabulary.ts` registers `bytes`
 * alone) -- but this factory is parameterised over `constraints.encoding`, because the same
 * octet value space carries a schema-selectable `encoding` facet under a schema ([TSON-SCHEMA]
 * §5.5, §9): the other three alphabets are reachable by that explicit selector, for a
 * schema-governed read to hand one to.
 *
 * **The text, its alphabet and the length facets are the bytes library's to judge**
 * (`bytes/index.ts`), by a parser built once from the constraints, the alphabet read off the
 * type's own `encoding` selector. Padding is required (§5.3), so a text whose padding is left off
 * is refused for its length, and the bits of a final character beyond the last whole octet are
 * read and dropped, which RFC 4648 §3.5 lets a reader do. This module words the refusals.
 */

import {
  bytesParser,
  bytesText,
  type BytesConstraintRefusal,
  type BytesEncoding as Alphabet,
  type BytesParser,
  type BytesSyntaxRefusal,
} from '@ltr8/bytes';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import type { BytesEncoding, BytesType } from '../../schema/meta/atoms-bytes.js';
import type { AtomToken, AtomType } from '../contract.js';
import { quote } from '@ltr8/unicode-units';
import { libraryLimitRefusal } from '../../core/limits.js';

/** The library's name for each alphabet the `encoding` selector names: `HEX` is RFC 4648's base16. */
const ALPHABET: Readonly<Record<BytesEncoding, Alphabet>> = {
  BASE64: 'BASE64',
  BASE64URL: 'BASE64URL',
  BASE32: 'BASE32',
  HEX: 'BASE16',
};

/**
 * A length facet as the library's option. A facet is a `bigint` and an option a `number`: beyond
 * 2^53 the conversion rounds, to a number no count of octets reaches, and it never reorders two
 * facets, so the option judges every count, and its coherence with the others, as the facet does.
 */
function octets(facet: bigint): number {
  return Number(facet > BigInt(MOST_OCTETS) ? BigInt(MOST_OCTETS) : facet);
}

/**
 * TRIAL: the most octets the bytes library reads, its ceiling for `maxLength`; it reads 16 MiB
 * where it is given neither `maxLength` nor `length`, and exports neither figure. A facet above it
 * is held to it, which admits every text the library reads.
 */
const MOST_OCTETS = 134_217_728;

/** What reads a text's form in each alphabet, of any count of octets the library reads. */
const FORMS: Readonly<Record<BytesEncoding, BytesParser>> = {
  BASE64: bytesParser('BASE64', { maxLength: MOST_OCTETS }),
  BASE64URL: bytesParser('BASE64URL', { maxLength: MOST_OCTETS }),
  BASE32: bytesParser('BASE32', { maxLength: MOST_OCTETS }),
  HEX: bytesParser('BASE16', { maxLength: MOST_OCTETS }),
};

/**
 * The library's parser of the constraints' alphabet and length facets.
 *
 * @throws TsonInternalError where the length facets admit no number of octets, which the
 *   coherence check of a schema's atoms refuses before a reader of them is built
 */
function parserOf(typeRef: string, constraints: BytesType): BytesParser {
  const { length, minLength, maxLength } = constraints;
  try {
    return bytesParser(ALPHABET[constraints.encoding], {
      ...(length === undefined ? {} : { length: octets(length) }),
      ...(minLength === undefined ? {} : { minLength: octets(minLength) }),
      ...(maxLength === undefined
        ? length === undefined
          ? { maxLength: MOST_OCTETS }
          : {}
        : { maxLength: octets(maxLength) }),
    });
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new TsonInternalError(
      `'${typeRef}': a length facet reached a reader without its coherence check -- ${e.message}`,
      { cause: e },
    );
  }
}

/** The length of the run of `=` that ends the text. */
function trailingPadding(text: string): number {
  let padding = 0;
  while (padding < text.length && text.charAt(text.length - 1 - padding) === '=') {
    padding += 1;
  }
  return padding;
}

/**
 * What is wrong with a text that is not base64 or base64url. A run of more than two `=` ending
 * the text is named for its length, wherever in it the library stopped; and a `=` the library
 * refuses as padding out of place, or for what follows it, is named as the character it is, one
 * that is not of the alphabet. The index is of a character every one before which is ASCII, so
 * it is the same counted in code points.
 */
function base64Fault(text: string, scheme: string, refused: BytesSyntaxRefusal): string {
  if (refused.reason === 'LENGTH') {
    return 'length must be a multiple of 4 once padded (RFC 4648, §5.3)';
  }
  const padding = trailingPadding(text);
  if (padding > 2) {
    return `${String(padding)} trailing padding characters is not a legal count (RFC 4648)`;
  }
  const character = refused.reason === 'CHARACTER' ? characterAt(text, refused) : '=';
  return `${quote(character)} is not in the ${scheme} alphabet (RFC 4648)`;
}

/** The character a refusal names, whole where it is beyond the Basic Multilingual Plane. */
function characterAt(text: string, refused: BytesSyntaxRefusal): string {
  const point = refused.index === undefined ? undefined : text.codePointAt(refused.index);
  return point === undefined ? '' : String.fromCodePoint(point);
}

/** What is wrong with a text that is not base32: its length, then its padding, then a character. */
function base32Fault(text: string, refused: BytesSyntaxRefusal): string {
  switch (refused.reason) {
    case 'LENGTH':
      return 'length must be a multiple of 8 once padded (RFC 4648 §6, §5.3)';
    case 'PADDING':
      return `${String(text.length - (refused.index ?? text.length))} padding characters is not a legal count (RFC 4648 §6)`;
    case 'CHARACTER':
      return `${quote(characterAt(text, refused))} is not in the base32 alphabet (RFC 4648 §6)`;
    case 'TRAILING':
      throw new TsonInternalError('base32 has no character after its padding to refuse');
  }
}

function syntax(
  typeRef: string,
  encoding: BytesEncoding,
  text: string,
  refused: BytesSyntaxRefusal,
): TsonAtomParseError {
  switch (encoding) {
    case 'BASE64':
    case 'BASE64URL': {
      const scheme = encoding === 'BASE64' ? 'base64' : 'base64url';
      return new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid ${scheme} encoding -- ${base64Fault(text, scheme, refused)}`,
        `a ${scheme} encoding`,
      );
    }
    case 'BASE32':
      return new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid base32 encoding -- ${base32Fault(text, refused)}`,
        'a base32 encoding',
      );
    case 'HEX':
      return new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not valid hex (RFC 4648 §8, §5.3) -- ${
          refused.reason === 'LENGTH'
            ? "an odd number of hex digits can't encode a whole number of bytes"
            : 'contains a character outside 0-9/a-f/A-F'
        }`,
        'a hex encoding',
      );
  }
}

/**
 * Decoded octets, never characters of the spelling: four characters are three octets in base64
 * and two in hex. The bound is stated as the facet states it.
 */
function length(
  typeRef: string,
  constraints: BytesType,
  text: string,
  refused: Pick<BytesConstraintRefusal, 'constraint' | 'count'>,
): TsonAtomValidationError {
  const decodes = `${quote(text)} decodes to ${String(refused.count)} bytes, `;
  const outside = (
    facet: bigint | undefined,
    relation: string,
    expected: string,
  ): TsonAtomValidationError => {
    const bound = (facet ?? 0n).toString();
    return new TsonAtomValidationError(
      typeRef,
      `${decodes}${relation} ${bound}`,
      `${expected} ${bound} bytes`,
    );
  };
  switch (refused.constraint) {
    case 'MIN_LENGTH':
      return outside(constraints.minLength, 'less than the minimum', 'at least');
    case 'MAX_LENGTH':
      return outside(constraints.maxLength, 'more than the maximum', 'at most');
    case 'LENGTH':
      return outside(constraints.length, 'not the required', 'exactly');
  }
}

/**
 * Builds the `AtomType` for one fully-parameterised `bytes_type` instance -- e.g. Part 1's `bytes`
 * is `createBinaryParser('bytes', { kind: 'bytes_type', encoding: 'BASE64' })`, the only instance
 * `reader/schemaless/vocabulary.ts` registers. `typeRef` names the type for error reporting.
 *
 * `read` returns a new array, the caller's to change. `write` reads the array it is given and
 * keeps nothing of it, and writes with padding, always: the inverse of `read`'s own requirement.
 *
 * @throws TsonInternalError where the length facets admit no number of octets: a negative one,
 *   a minimum above the maximum, an exact length outside them
 */
export function createBinaryParser(typeRef: string, constraints: BytesType): AtomType<Uint8Array> {
  const parser = parserOf(typeRef, constraints);
  return {
    read(token: AtomToken) {
      const text = token.text;
      // The form is judged before the count: the library judges the count first, from the
      // text's size, and TSON names a text not of the alphabet as such whatever its count.
      const form = FORMS[constraints.encoding];
      const octets = form.tryParse(text);
      if (octets === undefined) {
        // The library is asked why only once it has refused, and makes no error of its own.
        const refused = form.refusal(text);
        if (refused === undefined) {
          throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
        }
        if ('constraint' in refused) {
          throw libraryLimitRefusal('bytes', refused.constraint, MOST_OCTETS, typeRef);
        }
        throw syntax(typeRef, constraints.encoding, text, refused);
      }
      const broken = parser.violation(octets);
      if (broken !== undefined) {
        throw length(typeRef, constraints, text, { constraint: broken, count: octets.length });
      }
      return octets;
    },
    write(value) {
      return bytesText(value, parser.encoding);
    },
  };
}
