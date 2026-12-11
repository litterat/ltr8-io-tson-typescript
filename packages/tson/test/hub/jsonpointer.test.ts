import {
  EMPTY_JSON_POINTER,
  isJsonPointerAfterLast,
  isJsonPointerArrayIndex,
  isValidJsonPointer,
  isValidJsonPointerFragment,
  type JsonPointer,
  jsonPointerArrayIndex,
  jsonPointerChild,
  jsonPointerFragment,
  jsonPointerFragmentRefusal,
  jsonPointerFromTokens,
  jsonPointerParent,
  jsonPointerRefusal,
  JsonPointerSyntaxError,
  type JsonPointerSyntaxRefusal,
  jsonPointerTokens,
  parseJsonPointer,
  parseJsonPointerFragment,
  tryParseJsonPointer,
  tryParseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';
import {
  codePointIndex,
  describeHubSuite,
  type Format,
  hasLoneSurrogate,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  type Question,
  utf8Index,
} from './suite.js';

/**
 * ltr8-jsonpointer's stated cases, each asked of every entry point of `src/jsonpointer`: the
 * three reads of a pointer's text and the three of a fragment and the refusal answered as data
 * by each form, each of a string and of octets, the two writers over the value read and over
 * the value made from its tokens, each way of making a pointer, and the three questions of a
 * token against an array.
 *
 * A case's `input` is read as a string and, where it holds no lone surrogate, as its UTF-8
 * octets too, where a refusal's index counts octets. A case's `octets` are read as octets alone:
 * they are the UTF-8 of no string.
 *
 * Every pointer a case accepts or states is asked the questions the hub's README asks of every
 * accepted case: the text written read back, the tokens of the pointer made from them, the
 * parent and its child, the pointer of no token, and the fragment's pointer read against the one
 * made.
 */

const POINTER_REASONS = { START: true, ESCAPE: true, ENCODING: true };

/** A token holding a lone surrogate is no token, and the writer is refused it. */
const WRITER_REASONS = ['ENCODING'];

const FORMATS: Readonly<Record<string, Format>> = {
  pointer: {
    options: [],
    reasons: POINTER_REASONS,
    constraints: [],
    writes: true,
    writerReasons: WRITER_REASONS,
  },
  fragment: {
    options: [],
    reasons: { CHARACTER: true, PERCENT: true, ...POINTER_REASONS },
    constraints: [],
    writes: true,
    writerReasons: WRITER_REASONS,
  },
  'array-index': { options: [], reasons: {}, constraints: [], writes: false },
};

/** The three reads of one form, and its refusal answered as data. */
interface Reads {
  readonly name: string;
  readonly parse: (text: string | Uint8Array) => JsonPointer;
  readonly tryParse: (text: string | Uint8Array) => JsonPointer | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  /** The name of {@link refusal}. */
  readonly refusalName: string;
  readonly refusal: (text: string | Uint8Array) => JsonPointerSyntaxRefusal | undefined;
  /** The form's writer. */
  readonly write: (pointer: JsonPointer) => string;
}

const TEXT: Reads = {
  name: 'JsonPointer',
  parse: parseJsonPointer,
  tryParse: tryParseJsonPointer,
  isValid: isValidJsonPointer,
  refusalName: 'jsonPointerRefusal',
  refusal: jsonPointerRefusal,
  // The value is its text, which `question` holds to the case; this is the writer from tokens.
  write: (pointer) => jsonPointerFromTokens(jsonPointerTokens(pointer)),
};

const FRAGMENT: Reads = {
  name: 'JsonPointerFragment',
  parse: parseJsonPointerFragment,
  tryParse: tryParseJsonPointerFragment,
  isValid: isValidJsonPointerFragment,
  refusalName: 'jsonPointerFragmentRefusal',
  refusal: jsonPointerFragmentRefusal,
  write: jsonPointerFragment,
};

/** The tokens a case states, or `undefined` where the value is no array of strings. */
function tokensOf(value: Json): readonly string[] | undefined {
  return Array.isArray(value) && value.every((token) => typeof token === 'string')
    ? value
    : undefined;
}

/**
 * The entry points of one form over one text, held to `c`. `index` turns the library's index
 * into the unit `c` states.
 */
function question(
  c: HubCase,
  reads: Reads,
  text: string | Uint8Array,
  kind: string,
  index: (index: number) => number | undefined,
): Question<JsonPointer, JsonPointerSyntaxRefusal> {
  return {
    raising: { [`parse${reads.name}(${kind})`]: () => reads.parse(text) },
    optional: { [`tryParse${reads.name}(${kind})`]: () => reads.tryParse(text) },
    boolean: { [`isValid${reads.name}(${kind})`]: () => reads.isValid(text) },
    syntax: (thrown) =>
      thrown instanceof JsonPointerSyntaxError
        ? { reason: thrown.reason, index: index(thrown.index) }
        : undefined,
    differs: (pointer, accepted) =>
      jsonDiffers(jsonPointerTokens(pointer), accepted) ??
      // A pointer has one text, so the pointer read is the text the case writes.
      (reads === TEXT && pointer !== c.written
        ? `the pointer ${JSON.stringify(pointer)}, expected ${JSON.stringify(c.written)}`
        : undefined),
    write: reads.write,
    refusal: { [`${reads.refusalName}(${kind})`]: () => reads.refusal(text) },
    refused: (answer) => ({ reason: answer.reason, index: index(answer.index) }),
  };
}

/**
 * The pointer of `tokens`, as each way of making one makes it: at once, and from the pointer of
 * no token a child at a time.
 */
function madeEachWay(tokens: readonly string[]): Readonly<Record<string, () => JsonPointer>> {
  return {
    jsonPointerFromTokens: () => jsonPointerFromTokens(tokens),
    jsonPointerChild: () =>
      tokens.reduce<JsonPointer>(
        (pointer, token) => jsonPointerChild(pointer, token),
        EMPTY_JSON_POINTER,
      ),
  };
}

/** Whether what was thrown is the library's refusal of a token to write. */
function isTokenRefusal(thrown: unknown): boolean {
  return thrown instanceof RangeError;
}

/**
 * The questions the hub's README asks of every pointer a case accepts or states: `pointer` the
 * pointer read, or made where the case states a value; `tokens` its tokens as the case states
 * them.
 */
function derived(
  c: HubCase,
  reads: Reads,
  pointer: JsonPointer,
  tokens: readonly string[],
): string[] {
  const out: string[] = [];
  for (const [name, make] of Object.entries(madeEachWay(tokens))) {
    const made = make();
    const read = jsonDiffers(jsonPointerTokens(made), tokens);
    if (read !== undefined) out.push(`jsonPointerTokens of the pointer ${name} made read ${read}`);
    // A pointer has one text, so the pointer read from either form is the pointer made.
    if (made !== pointer) {
      out.push(
        `${name} made ${JSON.stringify(made)}, and the pointer is ${JSON.stringify(pointer)}`,
      );
    }
  }
  out.push(...judgeWrite(c, () => reads.write(pointer)));
  if (c.written !== undefined) {
    const back = reads.tryParse(c.written);
    if (back !== pointer) {
      out.push(`tryParse${reads.name} of the text written read ${JSON.stringify(back)}`);
    }
  }
  const parent = jsonPointerParent(pointer);
  const last = tokens.at(-1);
  if (last === undefined) {
    if (parent !== undefined) out.push(`jsonPointerParent answered ${JSON.stringify(parent)}`);
  } else {
    const expected = jsonPointerFromTokens(tokens.slice(0, -1));
    if (parent !== expected) {
      out.push(
        `jsonPointerParent answered ${JSON.stringify(parent)}, expected ${JSON.stringify(expected)}`,
      );
    } else if (jsonPointerChild(parent, last) !== pointer) {
      out.push('the parent with the last token as its child is not the pointer');
    }
  }
  if (EMPTY_JSON_POINTER !== '' || jsonPointerFromTokens([]) !== '') {
    out.push('the pointer of no token has a text that is not empty');
  }
  return out;
}

/** A value the case states: written, or refused by each way of making the pointer. */
function judgeValue(c: HubCase, reads: Reads, tokens: readonly string[]): string[] {
  if (c.refused !== undefined) {
    return Object.entries(madeEachWay(tokens)).flatMap(([name, make]) =>
      judgeWrite(c, () => reads.write(make()), isTokenRefusal).map((said) => `${name}: ${said}`),
    );
  }
  return derived(c, reads, jsonPointerFromTokens(tokens), tokens);
}

function judgeArrayIndex(c: HubCase): string[] {
  const token = c.input;
  const answer = c.accepted;
  if (token === undefined || typeof answer !== 'object' || Array.isArray(answer)) {
    return ['a case of array-index holds a token and an object accepted'];
  }
  const value = jsonPointerArrayIndex(token);
  const actual = {
    array_index: isJsonPointerArrayIndex(token),
    ...(value === undefined ? {} : { value }),
    after_last: isJsonPointerAfterLast(token),
  };
  const differs = jsonDiffers(actual, answer);
  return differs === undefined ? [] : [`the token was answered ${differs}`];
}

function judge(c: HubCase): string[] {
  if (c.format === 'array-index') return judgeArrayIndex(c);
  const reads = c.format === 'fragment' ? FRAGMENT : TEXT;

  if (c.value !== undefined) {
    const tokens = tokensOf(c.value);
    if (tokens === undefined) return ['the value is no array of strings'];
    return judgeValue(c, reads, tokens);
  }

  const out: string[] = [];
  const text = c.input;
  if (text !== undefined) {
    out.push(
      ...judgeRead(
        c,
        question(c, reads, text, 'string', (index) => codePointIndex(text, index)),
      ),
    );
    if (!hasLoneSurrogate(text)) {
      // The case states a code-point index, and a read of octets answers an octet's.
      const refused = c.refused;
      const inOctets: HubCase =
        refused?.index === undefined
          ? c
          : { ...c, refused: { ...refused, index: utf8Index(text, refused.index) } };
      out.push(
        ...judgeRead(
          inOctets,
          question(c, reads, new TextEncoder().encode(text), 'UTF-8', (index) => index),
        ),
      );
    }
  } else if (c.octets !== undefined) {
    out.push(
      ...judgeRead(
        c,
        question(c, reads, c.octets, 'octets', (index) => index),
      ),
    );
  } else {
    return ['the case holds no input, no octets and no value'];
  }

  if (c.accepted !== undefined) {
    const tokens = tokensOf(c.accepted);
    if (tokens === undefined) return [...out, 'accepted is no array of strings'];
    const read = reads.tryParse(text ?? c.octets ?? '');
    if (read === undefined) return out;
    out.push(...derived(c, reads, read, tokens));
  }
  return out;
}

describeHubSuite('ltr8-jsonpointer', FORMATS, judge);
