import { describe, expect, it } from 'vitest';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonAtomTypeError,
  TsonError,
  TsonLexError,
  TsonParseError,
} from '../src/core/errors.js';
import { IRegexSyntaxError, parseRegex } from '../src/pattern/index.js';

const POSITION = { line: 3, column: 12, offset: 47 };

describe('atom errors carry a structured expected (§8.1)', () => {
  // `expected` is the machine-readable half of the failure and reaches Diagnostic.expected
  // verbatim. It is required rather than optional precisely so that thirty-three parsers cannot
  // each decide to skip it — a constraint recoverable only by re-reading the prose message is
  // one the reader would have to parse back out of a sentence.

  it('requires expected on a parse failure, as a grammar fragment', () => {
    const error = new TsonAtomParseError('base64', 'not a base64 encoding', 'a base64 encoding');
    expect(error.typeRef).toBe('base64');
    expect(error.expected).toBe('a base64 encoding');
    expect(error.message).toBe('not a base64 encoding');
  });

  it('requires expected on a validation failure, as an operator-form bound', () => {
    const error = new TsonAtomValidationError('int32', 'value overflows int32', '<= 2147483647');
    expect(error.typeRef).toBe('int32');
    expect(error.expected).toBe('<= 2147483647');
  });

  it('shares one base, so a reader can catch both and reach expected', () => {
    // AtomTypeReader catches the pair and builds a diagnostic from (message, expected, tokenText).
    // That is only possible if both reach `expected` through a common type.
    const errors: TsonAtomTypeError[] = [
      new TsonAtomParseError('uuid', 'malformed', 'an RFC 9562 UUID'),
      new TsonAtomValidationError('uuid', 'out of range', 'one of (v4, v7)'),
    ];
    for (const error of errors) {
      expect(error).toBeInstanceOf(TsonAtomTypeError);
      expect(error).toBeInstanceOf(TsonError);
      expect(typeof error.expected).toBe('string');
      expect(error.expected.length).toBeGreaterThan(0);
    }
  });

  it('keeps the two categories distinguishable, which the suite asserts separately', () => {
    const parse = new TsonAtomParseError('date', 'unparseable', 'an RFC 3339 date');
    const validation = new TsonAtomValidationError('date', 'before minimum', '>= 2020-01-01');
    expect(parse).not.toBeInstanceOf(TsonAtomValidationError);
    expect(validation).not.toBeInstanceOf(TsonAtomParseError);
    expect(parse.name).toBe('TsonAtomParseError');
    expect(validation.name).toBe('TsonAtomValidationError');
  });
});

describe('structural errors carry expected/actual (§8.1)', () => {
  it('carries the pair when the failure names a substitution', () => {
    // The four-argument shape the event stream uses: "expected X, found Y".
    const error = new TsonParseError('expected a value, found }', POSITION, {
      expected: 'a value',
      actual: '}',
    });
    expect(error.expected).toBe('a value');
    expect(error.actual).toBe('}');
    expect(error.position).toEqual(POSITION);
  });

  it('omits both when the failure states a rule rather than a substitution', () => {
    // An adjacency violation or a doubled separator has no substitution to name. The pair is
    // all-or-nothing: no throw site invents one to fill the other.
    const error = new TsonParseError(
      'adjacent values must be separated by whitespace, a comma, or both',
      POSITION,
    );
    expect(error.expected).toBeUndefined();
    expect(error.actual).toBeUndefined();
    expect(error.position).toEqual(POSITION);
  });

  it('leaves the lexer unchanged, which carries message and position only', () => {
    // The reference implementation's LexException carries no expected/actual, and this port
    // deliberately matches it rather than inventing a wider contract.
    const error = new TsonLexError('unterminated token', POSITION);
    expect(error.position).toEqual(POSITION);
    expect(error).toBeInstanceOf(TsonError);
  });
});

describe("the I-Regexp error is the library's own", () => {
  // `@ltr8/iregex` names no TSON type, so its error cannot extend TsonError. The schema layer
  // that compiles a pattern is what wraps it.

  it('is an Error but not a TsonError', () => {
    let caught: unknown;
    try {
      parseRegex('a{2,1}');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toBeInstanceOf(IRegexSyntaxError);
    expect(caught instanceof TsonError).toBe(false);
    expect((caught as IRegexSyntaxError).pattern).toBe('a{2,1}');
    expect((caught as IRegexSyntaxError).position).toBe(1);
  });
});
