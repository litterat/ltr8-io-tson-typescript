import { describe, expect, it } from 'vitest';
import {
  expandUriTemplate,
  IriSyntaxError,
  isValidUriTemplate,
  parseUriTemplate,
  tryParseUriTemplate,
  UriTemplateConstraintError,
  UriTemplateExpansionError,
  uriTemplateOptionViolations,
  uriTemplateParser,
  uriTemplateRefusal,
  UriTemplateSyntaxError,
  uriParser,
  type UriTemplate,
  type UriTemplateSyntaxReason,
  type UriTemplateValue,
} from '../../src/internet/index.js';

/** RFC 6570 section 3.2's variables. */
const VARIABLES = new Map<string, UriTemplateValue>([
  ['count', ['one', 'two', 'three']],
  ['dom', ['example', 'com']],
  ['dub', 'me/too'],
  ['hello', 'Hello World!'],
  ['half', '50%'],
  ['var', 'value'],
  ['who', 'fred'],
  ['base', 'http://example.com/home/'],
  ['path', '/foo/bar'],
  ['list', ['red', 'green', 'blue']],
  [
    'keys',
    new Map([
      ['semi', ';'],
      ['dot', '.'],
      ['comma', ','],
    ]),
  ],
  ['v', '6'],
  ['x', '1024'],
  ['y', '768'],
  ['empty', ''],
  ['empty_keys', new Map()],
  [
    'e',
    new Map([
      ['a', '1'],
      ['b', ''],
    ]),
  ],
]);

function expand(text: string, variables = VARIABLES): string {
  return expandUriTemplate(parseUriTemplate(text), variables);
}

function refused(text: string): { reason: UriTemplateSyntaxReason; index: number } {
  try {
    parseUriTemplate(text);
  } catch (error) {
    if (!(error instanceof UriTemplateSyntaxError)) throw error;
    expect(uriTemplateRefusal(text)).toEqual({ reason: error.reason, index: error.index });
    return { reason: error.reason, index: error.index };
  }
  throw new Error(`accepted: ${text}`);
}

describe('a URI Template (RFC 6570) read', () => {
  it('is its text, its level and its variables in order of first use', () => {
    const template = parseUriTemplate('/a/{b}{?c,b}{&d*}');
    expect(template).toEqual({ text: '/a/{b}{?c,b}{&d*}', level: 4, variables: ['b', 'c', 'd'] });
    expect(Object.isFrozen(template)).toBe(true);
    expect(Object.isFrozen(template.variables)).toBe(true);
  });

  it('is of the lowest level of section 1.2 that holds it', () => {
    expect(parseUriTemplate('').level).toBe(1);
    expect(parseUriTemplate('/static').level).toBe(1);
    expect(parseUriTemplate('{var}').level).toBe(1);
    expect(parseUriTemplate('{+var}').level).toBe(2);
    expect(parseUriTemplate('{#var}').level).toBe(2);
    expect(parseUriTemplate('{x,y}').level).toBe(3);
    expect(parseUriTemplate('{.var}').level).toBe(3);
    expect(parseUriTemplate('{?var}').level).toBe(3);
    expect(parseUriTemplate('{var:3}').level).toBe(4);
    expect(parseUriTemplate('{list*}').level).toBe(4);
  });

  it('reads a literal beyond ASCII that is ucschar or iprivate, and a varname with dots and percent-encoding', () => {
    expect(isValidUriTemplate('/café/{a.b}/{%41}//\u{1F600}')).toBe(true);
  });

  it.each<[string, UriTemplateSyntaxReason, number]>([
    ['a b', 'LITERAL', 1],
    ['a}', 'LITERAL', 1],
    ["'", 'LITERAL', 0],
    ['a|b', 'LITERAL', 1],
    ['￾', 'NOT_UCSCHAR', 0],
    ['x\uD800', 'NOT_UCSCHAR', 1],
    ['%2', 'PERCENT_ENCODING', 0],
    ['{%2x}', 'PERCENT_ENCODING', 1],
    ['/{var', 'UNCLOSED_EXPRESSION', 1],
    ['{!hello}', 'RESERVED_OPERATOR', 1],
    ['{,a}', 'RESERVED_OPERATOR', 1],
    ['{}', 'VARIABLE_NAME', 1],
    ['{a,}', 'VARIABLE_NAME', 3],
    ['{with space}', 'VARIABLE_NAME', 5],
    ['{..a}', 'VARIABLE_NAME', 2],
    ['{x.}', 'VARIABLE_NAME', 2],
    ['{a.b.}', 'VARIABLE_NAME', 4],
    ['{a.:3}', 'VARIABLE_NAME', 2],
    ['{x..y}', 'VARIABLE_NAME', 3],
    ['{a{b}', 'VARIABLE_NAME', 2],
    ['{var:0}', 'MODIFIER', 5],
    ['{var:01}', 'MODIFIER', 5],
    ['{var:}', 'MODIFIER', 5],
    ['{var:10000}', 'MODIFIER', 9],
    ['{hello:2*}', 'MODIFIER', 8],
    ['{a**}', 'MODIFIER', 3],
  ])('refuses %j as %s at index %i', (text, reason, index) => {
    expect(refused(text)).toEqual({ reason, index });
  });

  it('reads a max-length of 9999', () => {
    expect(isValidUriTemplate('{var:9999}')).toBe(true);
  });

  it('answers undefined and false, and throws nothing, for a text refused or a non-string', () => {
    expect(tryParseUriTemplate('{')).toBeUndefined();
    expect(isValidUriTemplate('{')).toBe(false);
    expect(tryParseUriTemplate(1 as unknown as string)).toBeUndefined();
    expect(isValidUriTemplate(1 as unknown as string)).toBe(false);
    expect(uriTemplateRefusal('{a}')).toBeUndefined();
  });
});

describe('a URI Template expanded (RFC 6570 section 3.2)', () => {
  it.each([
    // Level 1 to 3 (section 1.2).
    ['{var}', 'value'],
    ['{hello}', 'Hello%20World%21'],
    ['{half}', '50%25'],
    ['O{empty}X', 'OX'],
    ['O{undef}X', 'OX'],
    ['{+path}/here', '/foo/bar/here'],
    ['{+half}', '50%25'],
    ['{base}index', 'http%3A%2F%2Fexample.com%2Fhome%2Findex'],
    ['{+base}index', 'http://example.com/home/index'],
    ['X{#var}', 'X#value'],
    ['map?{x,y}', 'map?1024,768'],
    ['{x,hello,y}', '1024,Hello%20World%21,768'],
    ['{+x,hello,y}', '1024,Hello%20World!,768'],
    ['{#path,x}/here', '#/foo/bar,1024/here'],
    ['X{.var}', 'X.value'],
    ['X{.x,y}', 'X.1024.768'],
    ['{/var,x}/here', '/value/1024/here'],
    ['{;x,y}', ';x=1024;y=768'],
    ['{;x,y,empty}', ';x=1024;y=768;empty'],
    ['{?x,y}', '?x=1024&y=768'],
    ['{?x,y,empty}', '?x=1024&y=768&empty='],
    ['?fixed=yes{&x}', '?fixed=yes&x=1024'],
    ['{&x,y,empty}', '&x=1024&y=768&empty='],
    // Level 4 (section 1.2).
    ['{var:3}', 'val'],
    ['{var:30}', 'value'],
    ['{list}', 'red,green,blue'],
    ['{list*}', 'red,green,blue'],
    ['{keys}', 'semi,%3B,dot,.,comma,%2C'],
    ['{keys*}', 'semi=%3B,dot=.,comma=%2C'],
    ['{+path:6}/here', '/foo/b/here'],
    ['{+keys*}', 'semi=;,dot=.,comma=,'],
    ['{#keys*}', '#semi=;,dot=.,comma=,'],
    ['X{.list*}', 'X.red.green.blue'],
    ['{/list*,path:4}', '/red/green/blue/%2Ffoo'],
    ['{;list}', ';list=red,green,blue'],
    ['{;list*}', ';list=red;list=green;list=blue'],
    ['{;keys*}', ';semi=%3B;dot=.;comma=%2C'],
    ['{?keys}', '?keys=semi,%3B,dot,.,comma,%2C'],
    ['{?keys*}', '?semi=%3B&dot=.&comma=%2C'],
    ['{&list*}', '&list=red&list=green&list=blue'],
    ['{?empty_keys}', ''],
    // Section 3.2.1: an exploded pair whose value is empty is its name alone but under ? and &.
    ['{e*}', 'a=1,b'],
    ['{+e*}', 'a=1,b'],
    ['{#e*}', '#a=1,b'],
    ['{.e*}', '.a=1.b'],
    ['{/e*}', '/a=1/b'],
    ['{;e*}', ';a=1;b'],
    ['{?e*}', '?a=1&b='],
    ['{&e*}', '&a=1&b='],
  ])('expands %j to %j', (text, expected) => {
    expect(expand(text)).toBe(expected);
  });

  it('percent-encodes a literal beyond ASCII and a value as UTF-8, and counts a prefix in code points', () => {
    const variables = { s: '\u{1F600}xé' };
    expect(expand('/café/{s}', new Map(Object.entries(variables)))).toBe(
      '/caf%C3%A9/%F0%9F%98%80x%C3%A9',
    );
    expect(expandUriTemplate(parseUriTemplate('{s:1}'), variables)).toBe('%F0%9F%98%80');
  });

  it('passes a pct-encoded triplet only under + and #', () => {
    const variables = { p: '%20a%2' };
    expect(expandUriTemplate(parseUriTemplate('{p}'), variables)).toBe('%2520a%252');
    expect(expandUriTemplate(parseUriTemplate('{+p}'), variables)).toBe('%20a%252');
    expect(expandUriTemplate(parseUriTemplate('{#p}'), variables)).toBe('#%20a%252');
  });

  it('reads variables from a Map, an object or a function, and an associative array in its Map order', () => {
    const template = parseUriTemplate('{?k*}');
    const k = new Map([
      ['z', '1'],
      ['a', undefined],
      ['m', '2'],
    ]);
    expect(expandUriTemplate(template, { k })).toBe('?z=1&m=2');
    expect(expandUriTemplate(template, (name) => (name === 'k' ? k : undefined))).toBe('?z=1&m=2');
    expect(expandUriTemplate(template, { k: new Map([['a', undefined]]) })).toBe('');
    expect(expandUriTemplate(parseUriTemplate('{toString}'), {})).toBe('');
  });

  it('refuses a prefix of a list or an associative array, naming the variable where it stands', () => {
    for (const text of ['{list:1}', '{+keys:1}']) {
      try {
        expand(text);
        throw new Error('expanded');
      } catch (error) {
        expect(error).toBeInstanceOf(UriTemplateExpansionError);
        expect(error).toMatchObject({
          reason: 'PREFIX_OF_COMPOSITE',
          index: text.indexOf('{') + (text.startsWith('{+') ? 2 : 1),
        });
      }
    }
  });

  it('refuses a surrogate standing alone only where the expansion holds it', () => {
    const lone = { v: 'a\uD800' };
    expect(expandUriTemplate(parseUriTemplate('{v:1}'), lone)).toBe('a');
    expect(() => expandUriTemplate(parseUriTemplate('{v:2}'), lone)).toThrow(
      UriTemplateExpansionError,
    );
  });

  it('refuses a value holding a surrogate standing alone', () => {
    expect(() => expandUriTemplate(parseUriTemplate('{a}{b}'), { b: ['x', 'y\uDC00'] })).toThrow(
      expect.objectContaining({
        name: 'UriTemplateExpansionError',
        reason: 'NOT_UNICODE',
        index: 4,
      }),
    );
  });

  it('refuses a value that is not a string, a list of strings or a Map of strings', () => {
    const template = parseUriTemplate('{a}');
    expect(() => expandUriTemplate(template, { a: 1 as unknown as string })).toThrow(TypeError);
    expect(() =>
      expandUriTemplate(template, { a: [undefined] as unknown as readonly string[] }),
    ).toThrow(TypeError);
  });

  it('judges the expansion by a reference parser given one', () => {
    const template = parseUriTemplate('http://example.com/{+p}');
    expect(expandUriTemplate(template, { p: 'a/b' }, uriParser())).toBe('http://example.com/a/b');
    expect(() =>
      expandUriTemplate(parseUriTemplate('http://[{+p}'), { p: 'x' }, uriParser()),
    ).toThrow(IriSyntaxError);
  });

  it('expands a template it did not read, reading its text', () => {
    const made: UriTemplate = { text: '{var}', level: 1, variables: ['var'] };
    expect(expandUriTemplate(made, VARIABLES)).toBe('value');
    const broken: UriTemplate = { text: '{', level: 1, variables: [] };
    expect(() => expandUriTemplate(broken, VARIABLES)).toThrow(UriTemplateSyntaxError);
  });
});

describe('a URI Template parser', () => {
  it('refuses a template above its maxLevel', () => {
    const parser = uriTemplateParser({ maxLevel: 2 });
    expect(parser.parse('{+a}').level).toBe(2);
    expect(parser.refusal('{a,b}')).toMatchObject({
      constraint: 'MAX_LEVEL',
      template: { text: '{a,b}', level: 3 },
    });
    expect(() => parser.parse('{a*}')).toThrow(UriTemplateConstraintError);
    expect(parser.isValid('{a:1}')).toBe(false);
    expect(parser.tryParse('{a:1}')).toBeUndefined();
    expect(parser.violation(parseUriTemplate('{a*}'))).toBe('MAX_LEVEL');
    expect(parser.refusal('{')).toEqual({ reason: 'UNCLOSED_EXPRESSION', index: 0 });
    expect(parser.options).toEqual({ maxLevel: 2 });
    expect(uriTemplateParser().options).toEqual({ maxLevel: 4 });
  });

  it('makes no parser of a maxLevel outside 1 to 4', () => {
    expect(uriTemplateOptionViolations({ maxLevel: 0 })).toEqual([
      expect.objectContaining({ rule: 'OUT_OF_RANGE', option: 'maxLevel' }),
    ]);
    expect(uriTemplateOptionViolations({ maxLevel: 2.5 })).toHaveLength(1);
    expect(uriTemplateOptionViolations({ maxLevel: 4 })).toEqual([]);
    expect(() => uriTemplateParser({ maxLevel: 5 })).toThrow(RangeError);
    expect(() => uriTemplateParser({ maxLevel: '2' as unknown as number })).toThrow(TypeError);
  });
});
