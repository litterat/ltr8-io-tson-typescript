import { describe, expect, it } from 'vitest';
import {
  JSON_NUMBER_GRAMMAR,
  NumberSyntaxError,
  type NumberGrammar,
  type NumberSyntaxReason,
} from '../../src/number/index.js';
import { ALL_ON, fuzz, grammarOf, seeded } from './grammars.js';

/**
 * A scan reads the number that opens a text and answers where it ends, for a tokenizer reading
 * one out of a larger text.
 */

/** A scan's answer: the end, or the reason and the index it refuses with. */
function scanned(grammar: NumberGrammar, text: string, from?: number): string {
  try {
    return `ends at ${String(from === undefined ? grammar.scan(text) : grammar.scan(text, from))}`;
  } catch (error) {
    if (!(error instanceof NumberSyntaxError)) {
      throw error;
    }
    return `${error.reason} at ${String(error.index)}`;
  }
}

function refusedAs(reason: NumberSyntaxReason, index: number): string {
  return `${reason} at ${String(index)}`;
}

describe('a scan', () => {
  it('ends where a character, or the end, continues no number', () => {
    expect(JSON_NUMBER_GRAMMAR.scan('12,')).toBe(2);
    expect(JSON_NUMBER_GRAMMAR.scan('12')).toBe(2);
    expect(JSON_NUMBER_GRAMMAR.scan('-1.5e3]')).toBe(6);
    expect(JSON_NUMBER_GRAMMAR.scan('1 2')).toBe(1);
    expect(JSON_NUMBER_GRAMMAR.scan('1-2')).toBe(1);
    expect(JSON_NUMBER_GRAMMAR.scan('1.5.5')).toBe(3);
    expect(JSON_NUMBER_GRAMMAR.scan('1e5e5')).toBe(3);
    expect(JSON_NUMBER_GRAMMAR.scan('0x1F')).toBe(1);
    expect(ALL_ON.scan('0x1F')).toBe(4);
  });

  it('ends a leading zero at the zero', () => {
    expect(JSON_NUMBER_GRAMMAR.scan('01')).toBe(1);
    expect(JSON_NUMBER_GRAMMAR.scan('-007')).toBe(2);
    expect(JSON_NUMBER_GRAMMAR.scan('0.5')).toBe(3);
  });

  it('never gives back a point, an exponent or a separator it took', () => {
    expect(scanned(JSON_NUMBER_GRAMMAR, '1.x')).toBe(refusedAs('CHARACTER', 2));
    expect(scanned(JSON_NUMBER_GRAMMAR, '1.')).toBe(refusedAs('END', 2));
    expect(scanned(JSON_NUMBER_GRAMMAR, '1e,')).toBe(refusedAs('CHARACTER', 2));
    expect(scanned(JSON_NUMBER_GRAMMAR, '1e+')).toBe(refusedAs('END', 3));
    expect(scanned(ALL_ON, '1_,')).toBe(refusedAs('CHARACTER', 2));
    expect(scanned(ALL_ON, '0x')).toBe(refusedAs('END', 2));
    expect(JSON_NUMBER_GRAMMAR.scan('1_0')).toBe(1);
  });

  it('refuses a text that opens with no number', () => {
    expect(scanned(JSON_NUMBER_GRAMMAR, '')).toBe(refusedAs('END', 0));
    expect(scanned(JSON_NUMBER_GRAMMAR, '-')).toBe(refusedAs('END', 1));
    expect(scanned(JSON_NUMBER_GRAMMAR, 'x1')).toBe(refusedAs('CHARACTER', 0));
    expect(scanned(JSON_NUMBER_GRAMMAR, '+1')).toBe(refusedAs('CHARACTER', 0));
    expect(scanned(JSON_NUMBER_GRAMMAR, '.5')).toBe(refusedAs('CHARACTER', 0));
    expect(ALL_ON.scan('+1')).toBe(2);
    expect(ALL_ON.scan('.5')).toBe(2);
    expect(ALL_ON.scan('-.inf,')).toBe(5);
  });

  it('reads from a place in a larger text, and counts from the start of the text', () => {
    const text = '[1.5,-2e3,7.]';
    expect(JSON_NUMBER_GRAMMAR.scan(text, 1)).toBe(4);
    expect(JSON_NUMBER_GRAMMAR.scan(text, 5)).toBe(9);
    expect(scanned(JSON_NUMBER_GRAMMAR, text, 10)).toBe(refusedAs('CHARACTER', 12));
    expect(scanned(JSON_NUMBER_GRAMMAR, text, 0)).toBe(refusedAs('CHARACTER', 0));
    expect(scanned(JSON_NUMBER_GRAMMAR, text, text.length)).toBe(refusedAs('END', text.length));
    expect(scanned(JSON_NUMBER_GRAMMAR, 'ab1.', 2)).toBe(refusedAs('END', 4));
    expect(JSON_NUMBER_GRAMMAR.scan('\u{1F600}12,', 2)).toBe(4);
  });

  it('answers undefined from tryScan wherever scan throws, and throws nothing', () => {
    expect(JSON_NUMBER_GRAMMAR.tryScan('12,')).toBe(2);
    expect(JSON_NUMBER_GRAMMAR.tryScan('[12,', 1)).toBe(3);
    expect(JSON_NUMBER_GRAMMAR.tryScan('1.x')).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan('')).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan(12 as unknown as string)).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan('12', -1)).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan('12', 3)).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan('12', 0.5)).toBeUndefined();
    expect(JSON_NUMBER_GRAMMAR.tryScan('12', Number.NaN)).toBeUndefined();
  });

  it('refuses a text that is no string and a place that is not within it', () => {
    expect(() => JSON_NUMBER_GRAMMAR.scan(12 as unknown as string)).toThrow(
      new TypeError('text must be a string'),
    );
    expect(() => JSON_NUMBER_GRAMMAR.scan('12', 0.5)).toThrow(
      new TypeError('from must be an integer'),
    );
    expect(() => JSON_NUMBER_GRAMMAR.scan('12', -1)).toThrow(
      new RangeError('from must be within the text'),
    );
    expect(() => JSON_NUMBER_GRAMMAR.scan('12', 3)).toThrow(RangeError);
  });

  it('reads apart from its grammar', () => {
    const { scan, tryScan } = ALL_ON;
    expect(scan('1_000;')).toBe(5);
    expect(tryScan('1_000;')).toBe(5);
  });
});

describe('a scan and a parse', () => {
  // The prefix a scan reads is a number in full; a prefix it refuses is refused in full for the
  // end, at the same index; and the character it stops at is one no number continues with.
  it('agree on every text, under every grammar', () => {
    const random = seeded(20261211);
    const texts: string[] = [];
    for (let i = 0; i < 1_500; i++) {
      texts.push(fuzz(random));
    }
    const wrong: string[] = [];
    for (let mask = 0; mask < 32; mask++) {
      const grammar = grammarOf(mask);
      for (const text of texts) {
        const answer = scanned(grammar, text);
        const [, kind, at] = /^(ends|CHARACTER|END) at (\d+)$/u.exec(answer) ?? [];
        const index = Number(at);
        const prefix = text.slice(0, index);
        let holds: boolean;
        if (kind === 'ends') {
          holds =
            grammar.isValid(prefix) &&
            (index === text.length ||
              parsed(grammar, text.slice(0, index + 1)) === refusedAs('CHARACTER', index));
        } else {
          holds =
            parsed(grammar, prefix) === refusedAs('END', index) &&
            (kind === 'END') === (index === text.length);
        }
        if (!holds) {
          wrong.push(`${String(mask)} "${text}" ${answer}`);
        }
        if ((grammar.tryScan(text) === undefined) !== (kind !== 'ends')) {
          wrong.push(`${String(mask)} "${text}" tryScan disagrees with ${answer}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

function parsed(grammar: NumberGrammar, text: string): string {
  try {
    grammar.parse(text);
    return 'a number';
  } catch (error) {
    if (!(error instanceof NumberSyntaxError)) {
      throw error;
    }
    return `${error.reason} at ${String(error.index)}`;
  }
}
