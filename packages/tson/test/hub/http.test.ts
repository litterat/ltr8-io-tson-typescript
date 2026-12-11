import {
  isMediaTypeName,
  isValidMediaType,
  type MediaType,
  MediaTypeConstraintError,
  mediaTypeOptionViolations,
  mediaTypeParameter,
  mediaTypeParser,
  type MediaTypeParserOptions,
  type MediaTypeRefusal,
  mediaTypeRefusal,
  mediaTypesEqual,
  mediaTypeSuffix,
  MediaTypeSyntaxError,
  type MediaTypeSyntaxRefusal,
  mediaTypeText,
  parseMediaType,
  tryParseMediaType,
} from '../../src/http/index.js';
import {
  codePointIndex,
  describeHubSuite,
  describeThrown,
  type Format,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  outcomeOf,
  refusalText,
  type SyntaxRefusal,
} from './suite.js';

/**
 * ltr8-http's stated cases, each asked of every entry point of `src/http`: the three reads of a
 * text and the three of a parser, the refusal answered as data by each, the writer, a parser's
 * judgement of a media type, the two judges of a parser's options, and the judge of a name
 * alone.
 */

const OPTIONS = ['allow_parameters', 'types', 'suffixes'];

const FORMATS: Readonly<Record<string, Format>> = {
  'media-type': {
    options: OPTIONS,
    reasons: {
      NO_SLASH: false,
      MEDIA_RANGE: true,
      TYPE_LENGTH: true,
      TYPE_CHARACTER: true,
      SUBTYPE_LENGTH: true,
      SUBTYPE_CHARACTER: true,
      TRAILING_WHITESPACE: true,
      SEPARATOR: true,
      PARAMETER_NAME: true,
      UNCLOSED_QUOTE: true,
      QUOTED_PAIR: true,
      QUOTED_CHARACTER: true,
      NO_VALUE: true,
      DUPLICATE_PARAMETER: true,
    },
    constraints: OPTIONS,
    writes: true,
  },
  'restricted-name': {
    options: [],
    reasons: { LENGTH: false, CHARACTER: true },
    constraints: [],
    writes: false,
  },
};

/** The option a constraint of the library names, as a case names it. */
const OPTION_OF = { PARAMETERS: 'allow_parameters', TYPE: 'types', SUFFIX: 'suffixes' } as const;

function optionsOf(c: HubCase): MediaTypeParserOptions {
  const allowParameters = c.options?.allow_parameters;
  if (allowParameters !== undefined && typeof allowParameters !== 'boolean') {
    throw new TypeError('the option allow_parameters is no boolean');
  }
  const names = (option: string): readonly string[] | undefined => {
    const value = c.options?.[option];
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) {
      throw new TypeError(`the option ${option} is no array of names`);
    }
    return value;
  };
  const types = names('types');
  const suffixes = names('suffixes');
  return {
    ...(allowParameters === undefined ? {} : { allowParameters }),
    ...(types === undefined ? {} : { types }),
    ...(suffixes === undefined ? {} : { suffixes }),
  };
}

/**
 * A media type as a case states one. The parameters are made with `Object.fromEntries`, which
 * defines each as the object's own, whatever a name is.
 */
function valueOf(mediaType: MediaType): Json {
  const suffix = mediaTypeSuffix(mediaType);
  return {
    type: mediaType.type,
    subtype: mediaType.subtype,
    parameters: Object.fromEntries(mediaType.parameters.map(({ name, value }) => [name, value])),
    ...(suffix === undefined ? {} : { suffix }),
  };
}

/**
 * The library's media type made from a case's value. The library makes one by a parse alone, so
 * this is the test's: the type, the subtype and the parameters in the order of their names, as
 * a parse holds them. `suffix` is the subtype's own and is not taken.
 */
function mediaTypeOf(value: Json): MediaType {
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('the value is no object');
  }
  const { type, subtype, parameters } = value as Readonly<Record<string, Json>>;
  if (typeof type !== 'string' || typeof subtype !== 'string') {
    throw new TypeError('the value holds no type and subtype');
  }
  if (typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new TypeError('the value holds no parameters');
  }
  const pairs = Object.entries(parameters as Readonly<Record<string, Json>>)
    .map(([name, held]) => {
      if (typeof held !== 'string') throw new TypeError(`the parameter ${name} is no string`);
      return Object.freeze({ name, value: held });
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return Object.freeze({ type, subtype, parameters: Object.freeze(pairs) }) as unknown as MediaType;
}

/**
 * The library's refusal of `text` as a case states one, its index restated in code points. An
 * index that is none of the text's, -1 or one inside a character, is no absent index:
 * `codePointIndex` throws, which fails the case.
 */
function syntaxOf(text: string, thrown: unknown): SyntaxRefusal | undefined {
  if (!(thrown instanceof MediaTypeSyntaxError)) return undefined;
  return {
    reason: thrown.reason,
    index: thrown.index === undefined ? undefined : codePointIndex(text, thrown.index),
  };
}

/** A refusal of `text` answered as data, as a case states one, its index restated likewise. */
function statedOf(text: string, answer: MediaTypeSyntaxRefusal): SyntaxRefusal {
  return {
    reason: answer.reason,
    index: answer.index === undefined ? undefined : codePointIndex(text, answer.index),
  };
}

function judgeMediaType(c: HubCase): string[] {
  const options = optionsOf(c);

  if (c.refused?.options === true) {
    const out: string[] = [];
    if (mediaTypeOptionViolations(options).length === 0) {
      out.push('mediaTypeOptionViolations found none, expected a refusal of the options');
    }
    const built = outcomeOf(() => mediaTypeParser(options));
    if ('value' in built) {
      out.push('mediaTypeParser built a parser, expected a refusal of the options');
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`mediaTypeParser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  if (c.value !== undefined) {
    const value = c.value;
    return judgeWrite(c, () => mediaTypeText(mediaTypeOf(value)));
  }

  const text = c.input;
  if (text === undefined) return ['the case holds octets, and the format reads a text'];
  const out: string[] = [];
  if (mediaTypeOptionViolations(options).length > 0) {
    out.push('mediaTypeOptionViolations found one, and the case builds a parser');
  }
  const parser = mediaTypeParser(options);
  // A case with no option is asked of the library's own reads too: they are the parser with no
  // option set.
  const plain = c.options === undefined;
  out.push(
    ...judgeRead<MediaType, MediaTypeRefusal>(c, {
      raising: {
        ...(plain ? { parseMediaType: () => parseMediaType(text) } : {}),
        'parser.parse': () => parser.parse(text),
      },
      optional: {
        ...(plain ? { tryParseMediaType: () => tryParseMediaType(text) } : {}),
        'parser.tryParse': () => parser.tryParse(text),
      },
      boolean: {
        ...(plain ? { isValidMediaType: () => isValidMediaType(text) } : {}),
        'parser.isValid': () => parser.isValid(text),
      },
      syntax: (thrown) => syntaxOf(text, thrown),
      constraint: (thrown) =>
        thrown instanceof MediaTypeConstraintError ? OPTION_OF[thrown.constraint] : undefined,
      differs: (value, accepted) => jsonDiffers(valueOf(value), accepted),
      write: mediaTypeText,
      refusal: {
        ...(plain ? { mediaTypeRefusal: () => mediaTypeRefusal(text) } : {}),
        'parser.refusal': () => parser.refusal(text),
      },
      refused: (answer) =>
        'constraint' in answer
          ? { constraint: OPTION_OF[answer.constraint] }
          : statedOf(text, answer),
    }),
  );

  // What the reads above do not ask: a parser's judgement of a media type already read, each
  // parameter by its name, the text read back, and the writer given the case's value alone.
  if (c.accepted !== undefined) {
    const read = parseMediaType(text);
    const broken = parser.violation(read);
    if (broken !== undefined) out.push(`parser.violation answered ${broken}, expected none`);
    for (const { name, value } of read.parameters) {
      const found = mediaTypeParameter(read, name.toUpperCase());
      if (found !== value) {
        out.push(
          `mediaTypeParameter answered ${JSON.stringify(found)} for ${name}, expected ${JSON.stringify(value)}`,
        );
      }
    }
    const again = tryParseMediaType(mediaTypeText(read));
    if (again === undefined || !mediaTypesEqual(read, again)) {
      out.push(
        `the text written reads to ${again === undefined ? 'nothing' : 'another media type'}`,
      );
    }
    const stated = c.accepted;
    out.push(
      ...judgeWrite(c, () => mediaTypeText(mediaTypeOf(stated))).map(
        (said) => `of the value the case states, ${said}`,
      ),
    );
  } else if (c.refused?.constraint !== undefined) {
    const read = outcomeOf(() => parseMediaType(text));
    if ('thrown' in read) {
      out.push(
        `parseMediaType threw ${describeThrown(read.thrown)}, and only an option refuses the text`,
      );
    } else {
      const broken = parser.violation(read.value);
      const named = broken === undefined ? undefined : OPTION_OF[broken];
      if (named !== c.refused.constraint) {
        out.push(
          `parser.violation answered ${broken ?? 'none'}, expected ${refusalText(c.refused)}`,
        );
      }
    }
  }
  return out;
}

/**
 * A name alone. The library's judge answers whether and no more, so it is held to the verdict,
 * as is each option that takes a name. The reason and the index are asked as the hub's README
 * says a port without a raising read may: of `NAME/x` read as a media type, where the name holds
 * no `/` and is not `*`, by the read that raises and by the refusal answered as data.
 */
function judgeName(c: HubCase): string[] {
  const name = c.input;
  if (name === undefined) return ['the case holds no input, and the format reads a text'];
  const accepts = c.refused === undefined;
  const out: string[] = [];
  if (accepts && c.accepted !== true) out.push('the case accepts, and its accepted is not true');

  const answered = outcomeOf(() => isMediaTypeName(name));
  if ('thrown' in answered) {
    out.push(`isMediaTypeName threw ${describeThrown(answered.thrown)}, and it raises nothing`);
  } else if (answered.value !== accepts) {
    out.push(`isMediaTypeName answered ${String(answered.value)}`);
  }

  // A type given to the options is the name; a suffix is the name that holds no `+`.
  const asOptions: [string, MediaTypeParserOptions, boolean][] = [
    ['types', { types: [name] }, accepts],
    ['suffixes', { suffixes: [name] }, accepts && !name.includes('+')],
  ];
  for (const [option, options, taken] of asOptions) {
    if ((mediaTypeOptionViolations(options).length === 0) !== taken) {
      out.push(`mediaTypeOptionViolations ${taken ? 'refused' : 'took'} the name in ${option}`);
    }
    const built = outcomeOf(() => mediaTypeParser(options));
    if ('value' in built !== taken) {
      out.push(`mediaTypeParser ${taken ? 'refused' : 'took'} the name in ${option}`);
    } else if ('thrown' in built && !(built.thrown instanceof RangeError)) {
      out.push(`mediaTypeParser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
  }

  if (name.includes('/') || name === '*') return out;
  const text = `${name}/x`;
  const read = outcomeOf(() => parseMediaType(text));
  if ('value' in read) {
    if (c.refused !== undefined) {
      out.push(`as a type it was accepted, expected ${refusalText(c.refused)}`);
    }
  } else {
    const syntax = syntaxOf(text, read.thrown);
    if (syntax === undefined) {
      out.push(`as a type it threw ${describeThrown(read.thrown)}`);
    } else {
      out.push(...judgeAsType(c, 'as a type it was refused with', syntax));
    }
  }

  const asked = outcomeOf(() => mediaTypeRefusal(text));
  if ('thrown' in asked) {
    out.push(`as a type, mediaTypeRefusal threw ${describeThrown(asked.thrown)}`);
  } else if (asked.value === undefined) {
    if (c.refused !== undefined) {
      out.push(`as a type, mediaTypeRefusal answered nothing, expected ${refusalText(c.refused)}`);
    }
  } else {
    if (!Object.isFrozen(asked.value)) {
      out.push('as a type, mediaTypeRefusal answered data that is not frozen');
    }
    out.push(
      ...judgeAsType(c, 'as a type, mediaTypeRefusal answered', statedOf(text, asked.value)),
    );
  }
  return out;
}

/**
 * Holds a refusal of `NAME/x` to a case of a name alone: the type's length is the name's, which
 * names no index, and the type's character the name's, at the same index.
 */
function judgeAsType(c: HubCase, how: string, syntax: SyntaxRefusal): string[] {
  const said: SyntaxRefusal =
    syntax.reason === 'TYPE_LENGTH'
      ? { reason: 'LENGTH', index: undefined }
      : syntax.reason === 'TYPE_CHARACTER'
        ? { reason: 'CHARACTER', index: syntax.index }
        : syntax;
  if (said.reason === c.refused?.reason && said.index === c.refused.index) return [];
  return [
    `${how} ${refusalText(said)}, expected ${c.refused === undefined ? 'a name' : refusalText(c.refused)}`,
  ];
}

function judge(c: HubCase): string[] {
  return c.format === 'restricted-name' ? judgeName(c) : judgeMediaType(c);
}

describeHubSuite('ltr8-http', FORMATS, judge);
