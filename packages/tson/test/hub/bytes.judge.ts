import {
  BytesConstraintError,
  bytesOptionViolations,
  bytesParser,
  type BytesEncoding,
  type BytesParserOptions,
  type BytesRefusal,
  bytesRefusal,
  BytesSyntaxError,
  bytesText,
  isValidBytes,
  parseBytes,
  tryParseBytes,
} from '../../src/bytes/index.js';
import {
  base16,
  codePointIndex,
  describeThrown,
  type Format,
  type HubCase,
  judgeRead,
  outcomeOf,
} from './suite.js';

/**
 * The judge of ltr8-bytes' stated cases: each is asked of every entry point of `src/bytes`, the
 * three reads of a text and the three of a parser, the refusal answered as data by each, the
 * writer, and the two judges of a parser's options.
 */

const FORMAT: Format = {
  options: ['min_length', 'max_length', 'length'],
  reasons: { LENGTH: false, CHARACTER: true, PADDING: true, TRAILING: true },
  constraints: ['min_length', 'max_length', 'length'],
  writes: true,
};

const ENCODINGS: Readonly<Record<string, BytesEncoding>> = {
  base64: 'BASE64',
  base64url: 'BASE64URL',
  base32: 'BASE32',
  base16: 'BASE16',
};

function optionsOf(c: HubCase): BytesParserOptions {
  const read = (name: string): number | undefined => {
    const value = c.options?.[name];
    if (value !== undefined && typeof value !== 'number') {
      throw new TypeError(`the option ${name} is no integer`);
    }
    return value;
  };
  const length = read('length');
  const minLength = read('min_length');
  const maxLength = read('max_length');
  return {
    ...(length === undefined ? {} : { length }),
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
  };
}

/** What differs between the library's answers and the case's, empty where the case holds. */
export function judgeBytes(c: HubCase): string[] {
  const encoding = ENCODINGS[c.format];
  if (encoding === undefined) return [`no encoding of the library is the format ${c.format}`];
  const options = optionsOf(c);

  if (c.refused?.options === true) {
    const out: string[] = [];
    if (bytesOptionViolations(options).length === 0) {
      out.push('bytesOptionViolations found none, expected a refusal of the options');
    }
    const built = outcomeOf(() => bytesParser(encoding, options));
    if ('value' in built) {
      out.push('bytesParser built a parser, expected a refusal of the options');
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`bytesParser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  const text = c.input;
  if (text === undefined)
    return ['the case holds no input, and every format of the hub reads a text'];
  const out: string[] = [];
  if (bytesOptionViolations(options).length > 0) {
    out.push('bytesOptionViolations found one, and the case builds a parser');
  }
  const parser = bytesParser(encoding, options);
  // A case with no option is asked of the library's own reads too: they are the parser with no
  // option set.
  const plain = c.options === undefined;
  return [
    ...out,
    ...judgeRead<Uint8Array, BytesRefusal>(c, {
      raising: {
        ...(plain ? { parseBytes: () => parseBytes(text, encoding) } : {}),
        'parser.parse': () => parser.parse(text),
      },
      optional: {
        ...(plain ? { tryParseBytes: () => tryParseBytes(text, encoding) } : {}),
        'parser.tryParse': () => parser.tryParse(text),
      },
      boolean: {
        ...(plain ? { isValidBytes: () => isValidBytes(text, encoding) } : {}),
        'parser.isValid': () => parser.isValid(text),
      },
      syntax: (thrown) =>
        thrown instanceof BytesSyntaxError
          ? {
              reason: thrown.reason,
              index: thrown.index === undefined ? undefined : codePointIndex(text, thrown.index),
            }
          : undefined,
      constraint: (thrown) =>
        thrown instanceof BytesConstraintError ? thrown.constraint.toLowerCase() : undefined,
      differs: (value, accepted) =>
        base16(value) === accepted
          ? undefined
          : `${base16(value)}, expected ${JSON.stringify(accepted)}`,
      write: (value) => bytesText(value, encoding),
      refusal: {
        ...(plain ? { bytesRefusal: () => bytesRefusal(text, encoding) } : {}),
        'parser.refusal': () => parser.refusal(text),
      },
      refused: (answer) =>
        'constraint' in answer
          ? { constraint: answer.constraint.toLowerCase() }
          : {
              reason: answer.reason,
              index: answer.index === undefined ? undefined : codePointIndex(text, answer.index),
            },
    }),
  ];
}

/** What the hub's README lists, by format. */
export const BYTES_FORMATS: Readonly<Record<string, Format>> = {
  base64: FORMAT,
  base64url: FORMAT,
  base32: FORMAT,
  base16: FORMAT,
};
