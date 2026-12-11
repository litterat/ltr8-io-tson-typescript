import { describe, expect, it } from 'vitest';
import {
  BYTES_ENCODINGS,
  BytesSyntaxError,
  bytesText,
  isValidBytes,
  parseBytes,
  tryParseBytes,
  type BytesEncoding,
} from '../../src/bytes/index.js';
import {
  ALPHABET,
  below,
  characters,
  drawnOctets,
  drawnText,
  hex,
  POOL,
  QUANTUM,
  reference,
  referenceText,
  seeded,
  shown,
} from './support.js';

/**
 * Every text reads as a second reading of RFC 4648 reads it, in every encoding: the same octets
 * where that accepts the text, and a refusal where it does not, whose reason and index are those
 * the text bears out. Over a hand table, every length to 40 in every character the four
 * alphabets use and more, every count of padding, padding moved into the middle, each character
 * replaced by one of another alphabet, by another case, by whitespace or by a character beyond
 * ASCII, and every final character's trailing bits.
 */
const HAND: readonly string[] = [
  '',
  'TWFu',
  'TWE=',
  'TQ==',
  'TWE',
  'TQ=',
  'T',
  '====',
  'T===',
  'TW=A',
  'TW=$',
  'TWE=TWFu',
  'TQ==TWFu',
  'TQ==TQ==',
  'TR==',
  'TWF=',
  'TWFuTQ==',
  '+/+/',
  '-_-_',
  '+/==',
  '-_==',
  'TW\u00e9=',
  'TW\u{1f600}',
  'AA=\u{1f600}AAA',
  '=\u{1f600}=',
  '\u{1f600}==',
  'MY======',
  'MZXQ====',
  'MZXW6===',
  'MZXW6YQ=',
  'MZXW6YTB',
  'MZXW6YTBOI======',
  'MY=====',
  'MZXW6Y==',
  '========',
  'M=======',
  'MZ=W6YTB',
  'my======',
  'Mz======',
  'MZXW6YT=',
  'MZXW6YTBMY======',
  'MY======MZXW6YTB',
  'MZXW6YTBOI',
  'MZXW6YT1',
  'MZXW6YT8',
  'MZXW6YT0',
  'deadbeef',
  'DEADBEEF',
  'DeAdBeEf',
  'abc',
  'zz',
  'ab==',
  '0x12',
  '\uff10\uff11',
  'a\u00e9',
  '\u{1f600}',
  ' TWFu',
  'TWFu ',
  'TW\nFu',
  'TWFu\r\n',
  '\u00e9\u00e9\u00e9\u00e9',
  '\u0100\u0100\u0100\u0100',
  '\ufeffTWFu',
  'TWFu\u2028',
];

const EVERY_ALPHABET = characters(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/-_',
);

/**
 * Holds the library's read of `text` to the second reading's, and its three forms to each
 * other; a refusal's reason and index to what the text shows at that index.
 */
function assertSameRead(encoding: BytesEncoding, text: string): void {
  const expected = reference(text, encoding);
  const label = `${encoding} "${shown(text)}"`;
  let read: Uint8Array | undefined;
  let refused: BytesSyntaxError | undefined;
  try {
    read = parseBytes(text, encoding);
  } catch (e) {
    if (!(e instanceof BytesSyntaxError)) {
      throw e;
    }
    refused = e;
  }
  const tried = tryParseBytes(text, encoding);
  if (expected === undefined) {
    if (read !== undefined || tried !== undefined || isValidBytes(text, encoding)) {
      expect.fail(`${label} is read, and is not of the encoding`);
    }
    if (refused !== undefined && !bornOut(encoding, text, refused)) {
      expect.fail(`${label} is refused for ${refused.reason} at ${String(refused.index)}`);
    }
    return;
  }
  if (read === undefined || tried === undefined || !isValidBytes(text, encoding)) {
    expect.fail(`${label} is refused, and is of the encoding`);
  }
  if (hex(read) !== hex(expected) || hex(tried) !== hex(expected)) {
    expect.fail(`${label} is read as ${hex(read)}, and is ${hex(expected)}`);
  }
}

/** Whether the text shows what the reason says of the index, and nothing refusable before it. */
function bornOut(encoding: BytesEncoding, text: string, refused: BytesSyntaxError): boolean {
  const { reason, index } = refused;
  // A length counts code points; before the index every character is ASCII, so the rest is
  // read in the units the index counts.
  const whole = characters(text).length % QUANTUM[encoding] === 0;
  if (reason === 'LENGTH') {
    return !whole && index === undefined;
  }
  if (!whole || index === undefined || index >= text.length) {
    return false;
  }
  const alphabet = ALPHABET[encoding];
  const before = characters(text.slice(0, index));
  const at = text.charAt(index);
  const base64 = encoding === 'BASE64' || encoding === 'BASE64URL';
  switch (reason) {
    case 'CHARACTER':
      return (
        before.every((character) => alphabet.includes(character)) &&
        !alphabet.includes(at) &&
        !(base64 && at === '=')
      );
    case 'PADDING': {
      const data = before.every((character) => alphabet.includes(character));
      if (base64) {
        const held = index % 4;
        return data && at === '=' && (held < 2 || (held === 2 && text.charAt(index + 1) !== '='));
      }
      const pads = text.length - index;
      return (
        encoding === 'BASE32' &&
        (index === 0 || text.charAt(index - 1) !== '=') &&
        text.slice(index) === '='.repeat(pads) &&
        ![0, 1, 3, 4, 6].includes(pads)
      );
    }
    case 'TRAILING': {
      const pad = text.indexOf('=');
      return (
        base64 &&
        index % 4 === 0 &&
        text.charAt(index - 1) === '=' &&
        pad === (text.charAt(index - 2) === '=' ? index - 2 : index - 1) &&
        characters(text.slice(0, pad)).every((character) => alphabet.includes(character))
      );
    }
  }
}

/** A valid text, then every single-character change of it. */
function variants(valid: string, replacements: readonly string[], random: () => number): string[] {
  const texts = new Set<string>([valid]);
  for (let at = 0; at <= valid.length; at++) {
    const before = valid.slice(0, at);
    const after = valid.slice(at);
    for (const inserted of ['=', ' ', '\n', '\r\n', '==']) {
      texts.add(before + inserted + after);
    }
    if (at < valid.length) {
      const rest = valid.slice(at + 1);
      texts.add(before + rest);
      for (let n = 0; n < 6; n++) {
        texts.add(before + (replacements[below(random, replacements.length)] ?? '') + rest);
      }
      texts.add(before + valid.charAt(at).toLowerCase() + rest);
      texts.add(before + valid.charAt(at).toUpperCase() + rest);
    }
  }
  // The last data character with each value its alphabet has, so that every trailing bit is set.
  let last = valid.length - 1;
  while (last >= 0 && valid.charAt(last) === '=') {
    last--;
  }
  if (last >= 0) {
    for (const character of EVERY_ALPHABET) {
      texts.add(valid.slice(0, last) + character + valid.slice(last + 1));
    }
  }
  return [...texts];
}

describe('a read of any text', () => {
  it.each(BYTES_ENCODINGS)('in %s, the hand table reads as RFC 4648 lays it', (encoding) => {
    for (const text of HAND) {
      assertSameRead(encoding, text);
    }
  });

  it.each(BYTES_ENCODINGS)('in %s, every length to 40 in every character', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding) + 11);
    const alphabet = characters(ALPHABET[encoding]);
    for (let length = 0; length <= 40; length++) {
      for (let n = 0; n < 400; n++) {
        assertSameRead(encoding, drawnText(random, length, POOL));
        assertSameRead(encoding, drawnText(random, length, alphabet));
      }
    }
  });

  it.each(BYTES_ENCODINGS)('in %s, every change to a valid text', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding) + 23);
    const replacements = [
      ...POOL,
      ...characters(ALPHABET[encoding].toLowerCase()),
      ...characters(ALPHABET[encoding].toUpperCase()),
    ];
    for (let count = 0; count <= 30; count++) {
      const valid = referenceText(drawnOctets(random, count), encoding);
      for (const text of variants(valid, replacements, random)) {
        assertSameRead(encoding, text);
      }
    }
  });

  /** Every count of padding after every count of data characters, legal and not, and before. */
  it.each(BYTES_ENCODINGS)('in %s, every count of padding at every length to 40', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding) + 31);
    const alphabet = characters(ALPHABET[encoding]);
    for (let length = 0; length <= 40; length++) {
      for (let pads = 0; pads <= length; pads++) {
        for (let n = 0; n < 8; n++) {
          const data = drawnText(random, length - pads, alphabet);
          assertSameRead(encoding, data + '='.repeat(pads));
          assertSameRead(encoding, '='.repeat(pads) + data);
          const half = data.length >> 1;
          assertSameRead(encoding, data.slice(0, half) + '='.repeat(pads) + data.slice(half));
        }
      }
    }
  });

  /** Each alphabet meets the others' characters, and its own in the other case. */
  it("each encoding's texts read in the others", () => {
    const random = seeded(41);
    for (const writer of BYTES_ENCODINGS) {
      for (let count = 0; count <= 40; count++) {
        const text = referenceText(drawnOctets(random, count), writer);
        for (const reader of BYTES_ENCODINGS) {
          assertSameRead(reader, text);
          assertSameRead(reader, text.toLowerCase());
          assertSameRead(reader, text.toUpperCase());
        }
      }
    }
  });

  it.each(BYTES_ENCODINGS)('in %s, twenty thousand drawn texts', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding) + 53);
    const alphabet = [...characters(ALPHABET[encoding]), '='];
    for (let n = 0; n < 20_000; n++) {
      const length =
        below(random, 4) === 0 ? below(random, 200) : QUANTUM[encoding] * below(random, 24);
      let text =
        below(random, 3) === 0
          ? drawnText(random, length, POOL)
          : drawnText(random, length, alphabet);
      // A valid text ends in padding far more often than a drawn one does.
      if (random() < 0.5 && length >= 8) {
        const pads = below(random, 7);
        text = text.slice(0, length - pads).replaceAll('=', 'A') + '='.repeat(pads);
      }
      assertSameRead(encoding, text);
    }
  });
});

describe('a write of any octets', () => {
  it.each(BYTES_ENCODINGS)('in %s, is the text RFC 4648 lays out', (encoding) => {
    const random = seeded(BYTES_ENCODINGS.indexOf(encoding) + 61);
    for (let count = 0; count <= 64; count++) {
      for (let n = 0; n < 50; n++) {
        const octets = drawnOctets(random, count);
        expect(bytesText(octets, encoding)).toBe(referenceText(octets, encoding));
      }
    }
  });
});
