import {
  CidrConstraintError,
  CidrSyntaxError,
  eui48Refusal,
  eui48Text,
  eui64Refusal,
  eui64Text,
  HostNameConstraintError,
  hostKind,
  hostNameAscii,
  hostNameParser,
  hostNameRefusal,
  hostRefusal,
  HostSyntaxError,
  InternetAddressConstraintError,
  InternetAddressSyntaxError,
  ipv4AddressFromBytes,
  ipv4AddressOptionViolations,
  ipv4AddressParser,
  ipv4AddressRefusal,
  ipv4AddressToBytes,
  ipv4Network,
  ipv4NetworkOptionViolations,
  ipv4NetworkParser,
  ipv4NetworkRefusal,
  ipv6AddressFromBytes,
  ipv6AddressOptionViolations,
  ipv6AddressParser,
  ipv6AddressRefusal,
  ipv6AddressToBytes,
  ipv6Network,
  ipv6NetworkOptionViolations,
  ipv6NetworkParser,
  ipv6NetworkRefusal,
  IriConstraintError,
  iriComponents,
  iriOptionViolations,
  iriParser,
  iriRefusal,
  IriSyntaxError,
  isRelativeIri,
  isValidEui48,
  isValidEui64,
  isValidHost,
  isValidHostName,
  isValidIpv4Address,
  isValidIpv4Network,
  isValidIpv6Address,
  isValidIpv6Network,
  isValidIri,
  isValidMailbox,
  isValidUri,
  MacAddressSyntaxError,
  mailboxDomain,
  mailboxLocalPart,
  mailboxParser,
  mailboxRefusal,
  MailboxSyntaxError,
  networkPrefix,
  networkPrefixLength,
  parseEui48,
  parseEui64,
  parseHost,
  parseHostName,
  parseIpv4Address,
  parseIpv4Network,
  parseIpv6Address,
  parseIpv6Network,
  parseIri,
  parseMailbox,
  parsePunycode,
  parseUri,
  punycodeRefusal,
  PunycodeSyntaxError,
  tryParseEui48,
  tryParseEui64,
  tryParseHost,
  tryParseHostName,
  tryParseIpv4Address,
  tryParseIpv4Network,
  tryParseIpv6Address,
  tryParseIpv6Network,
  tryParseIri,
  tryParseMailbox,
  tryParseUri,
  uriOptionViolations,
  uriParser,
  uriRefusal,
  decodePunycode,
  encodePunycode,
  expandUriTemplate,
  hostPortHost,
  HostPortConstraintError,
  hostPortOptionViolations,
  hostPortParser,
  hostPortPort,
  hostPortRefusal,
  HostPortSyntaxError,
  isValidHostPort,
  isValidUriTemplate,
  parseHostPort,
  parseUriTemplate,
  tryParseHostPort,
  tryParseUriTemplate,
  UriTemplateConstraintError,
  UriTemplateExpansionError,
  uriTemplateOptionViolations,
  uriTemplateParser,
  uriTemplateRefusal,
  UriTemplateSyntaxError,
  type CidrNetwork,
  type CidrNetworkParserOptions,
  type CidrRefusal,
  type Host,
  type HostName,
  type HostNameRefusal,
  type HostPort,
  type HostPortParserOptions,
  type HostPortRefusal,
  type InternetAddress,
  type InternetAddressParserOptions,
  type InternetAddressRefusal,
  type Ipv4Address,
  type Ipv4Network,
  type Ipv6Address,
  type Ipv6Network,
  type Iri,
  type IriParserOptions,
  type IriRefusal,
  type MacAddressSyntaxRefusal,
  type Mailbox,
  type MailboxSyntaxRefusal,
  type PunycodeSyntaxRefusal,
  type UriTemplate,
  type UriTemplateRefusal,
  type UriTemplateValue,
} from '../../src/internet/index.js';
import {
  base16,
  type CaseRefusal,
  codePointIndex,
  describeHubSuite,
  describeThrown,
  type Format,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  namesConstraint,
  octetsOf,
  outcomeOf,
  type OwnCapabilities,
  type Question,
  type SyntaxRefusal,
} from './suite.js';

/**
 * ltr8-internet's stated cases, each asked of every entry point `src/internet` gives its format:
 * the three reads of a text and the three of a configured parser, the refusal answered as data
 * by each, the parser's `violation` of the value read, the writer, and the judges of a parser's
 * options beside its factory. This port declares no capability it lacks: a network of the other
 * family is written in an option by a type assertion, and the factory refuses it.
 */

// ── the formats, as the hub's README lists them ─────────────────────────────────────────────

/** `reasons`, each naming a position but for those in `unplaced`. */
function reasons(
  names: readonly string[],
  unplaced: readonly string[] = [],
): Readonly<Record<string, boolean>> {
  return Object.fromEntries(names.map((name) => [name, !unplaced.includes(name)]));
}

const IPV4_REASONS = [
  'UNEXPECTED_CHARACTER',
  'UNEXPECTED_END',
  'LEADING_ZERO',
  'OCTET_ABOVE_255',
  'OCTET_COUNT',
];
const IPV6_REASONS = [...IPV4_REASONS, 'GROUP_TOO_LONG', 'GROUP_COUNT', 'SECOND_COMPRESSION'];
const CIDR_REASONS = reasons(['SLASH', 'PREFIX_LENGTH', 'PREFIX_ABOVE_WIDTH', 'ADDRESS']);
const EUI_REASONS = reasons(['DIGIT', 'SEPARATOR', 'LENGTH']);
const HOST_NAME_REASONS = [
  'EMPTY',
  'PERCENT_ENCODED',
  'TRAILING_DOT',
  'EMPTY_LABEL',
  'NOT_AN_A_LABEL',
  'LABEL_CHARACTER',
  'LABEL_HYPHEN',
  'RESERVED_HYPHENS',
  'NOT_NFC',
  'LEADING_COMBINING_MARK',
  'CHARACTER_NOT_PERMITTED',
  'LABEL_TOO_LONG',
  'LAST_LABEL_DIGIT',
  'BIDI_RULE',
  'NAME_TOO_LONG',
];
const REFERENCE_REASONS = reasons([
  'NON_ASCII',
  'CHARACTER',
  'PERCENT_ENCODING',
  'PRIVATE_USE',
  'NOT_UCSCHAR',
  'UNCLOSED_IP_LITERAL',
  'AFTER_IP_LITERAL',
  'IPV6_ADDRESS',
  'IP_FUTURE',
  'PORT',
  'COLON_IN_FIRST_SEGMENT',
]);

const HOST_PORT_OPTIONS = ['allow_idn', 'allow_no_port', 'min_port', 'max_port'];

const ADDRESS_OPTIONS = ['within', 'excluding'];
const NETWORK_OPTIONS = ['min_prefix', 'max_prefix', 'within', 'excluding'];
const REFERENCE_OPTIONS = ['allow_relative', 'schemes', 'allow_fragment'];

const ADDRESS = (names: readonly string[]): Format => ({
  options: ADDRESS_OPTIONS,
  reasons: reasons(names),
  constraints: ADDRESS_OPTIONS,
  writes: true,
});
const CIDR: Format = { options: [], reasons: CIDR_REASONS, constraints: [], writes: true };
/** The network parser's constraints: its options, and the rule it holds every network to. */
const CIDR_NETWORK: Format = {
  options: NETWORK_OPTIONS,
  reasons: CIDR_REASONS,
  constraints: ['zero_host_bits', ...NETWORK_OPTIONS],
  writes: true,
};
const EUI: Format = { options: [], reasons: EUI_REASONS, constraints: [], writes: true };
const REFERENCE: Format = {
  options: REFERENCE_OPTIONS,
  reasons: REFERENCE_REASONS,
  constraints: REFERENCE_OPTIONS,
  writes: false,
};

const FORMATS: Readonly<Record<string, Format>> = {
  ipv4: ADDRESS(IPV4_REASONS),
  ipv6: ADDRESS(IPV6_REASONS),
  cidr4: CIDR,
  cidr6: CIDR,
  'cidr4-network': CIDR_NETWORK,
  'cidr6-network': CIDR_NETWORK,
  eui48: EUI,
  eui64: EUI,
  'host-name': {
    options: ['allow_idn'],
    reasons: reasons(HOST_NAME_REASONS, ['NAME_TOO_LONG']),
    constraints: ['allow_idn'],
    writes: true,
  },
  host: {
    options: [],
    reasons: reasons(
      [...HOST_NAME_REASONS, 'ZONE_IDENTIFIER', 'NOT_IPV6', 'NOT_IPV4'],
      ['NAME_TOO_LONG'],
    ),
    constraints: [],
    writes: true,
  },
  mailbox: {
    options: ['allow_dot_atom_domain', 'allow_internationalized'],
    reasons: reasons(
      [
        'MISSING_AT',
        'SECOND_AT',
        'EMPTY_LOCAL_PART',
        'EMPTY_DOMAIN',
        'EMPTY_ATOM',
        'CHARACTER',
        'LOCAL_PART_TOO_LONG',
        'DOMAIN',
        'DOMAIN_TOO_LONG',
      ],
      ['LOCAL_PART_TOO_LONG', 'DOMAIN_TOO_LONG'],
    ),
    constraints: [],
    writes: false,
  },
  'uri-reference': REFERENCE,
  'iri-reference': REFERENCE,
  punycode: {
    options: [],
    reasons: reasons(['NOT_BASIC', 'DIGIT', 'TRUNCATED', 'OVERFLOW', 'CODE_POINT']),
    constraints: [],
    writes: true,
    writerReasons: ['OVERFLOW'],
  },
  'uri-template': {
    options: ['max_level'],
    reasons: reasons([
      'LITERAL',
      'NOT_UCSCHAR',
      'PERCENT_ENCODING',
      'UNCLOSED_EXPRESSION',
      'RESERVED_OPERATOR',
      'VARIABLE_NAME',
      'MODIFIER',
    ]),
    constraints: ['max_level'],
    writes: false,
  },
  'uri-template-expansion': {
    options: [],
    reasons: {},
    constraints: [],
    writes: true,
    writerReasons: ['PREFIX_OF_COMPOSITE', 'NOT_UNICODE'],
  },
  'host-port': {
    options: HOST_PORT_OPTIONS,
    reasons: reasons(
      [
        'UNCLOSED_IP_LITERAL',
        'AFTER_IP_LITERAL',
        'UNBRACKETED_IPV6',
        'HOST',
        'HOST_TOO_LONG',
        'PORT',
        'PORT_RANGE',
      ],
      ['HOST_TOO_LONG'],
    ),
    constraints: HOST_PORT_OPTIONS,
    writes: true,
  },
};

/**
 * The constraint a case states that the library's `named` names, in the library's casing, or
 * `undefined` where it names none the format lists.
 */
function stated(format: string, named: string): string | undefined {
  return FORMATS[format]?.constraints.find((constraint) => namesConstraint(named, constraint));
}

/**
 * The hub's own capability, as its README states what marks it: a `within` or `excluding` that
 * names a network of the other family than the format's. This port asks every such case.
 */
const OWN: OwnCapabilities = {
  other_family_network: (c) => {
    const ipv4 = c.format === 'ipv4' || c.format === 'cidr4-network';
    const ipv6 = c.format === 'ipv6' || c.format === 'cidr6-network';
    if (!ipv4 && !ipv6) return false;
    return ['within', 'excluding'].some((name) => {
      const listed = c.options?.[name];
      return (
        Array.isArray(listed) &&
        listed.some((text) => typeof text === 'string' && text.includes(':') === ipv4)
      );
    });
  },
};

// ── reading a case's options ────────────────────────────────────────────────────────────────

function option<T extends 'boolean' | 'number'>(
  c: HubCase,
  name: string,
  type: T,
): (T extends 'boolean' ? boolean : number) | undefined {
  const value = c.options?.[name];
  if (value !== undefined && typeof value !== type) {
    throw new TypeError(`the option ${name} is no ${type}`);
  }
  return value as (T extends 'boolean' ? boolean : number) | undefined;
}

function strings(c: HubCase, name: string): readonly string[] | undefined {
  const value = c.options?.[name];
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every((member) => typeof member === 'string')) {
    throw new TypeError(`the option ${name} is no array of strings`);
  }
  return value;
}

/**
 * The networks an option lists: one holding a `:` is IPv6's, as the README says, and any other
 * IPv4's. A network of the other family is given to the factory as it stands, which refuses it.
 */
function networks(c: HubCase, name: string): readonly CidrNetwork[] | undefined {
  return strings(c, name)?.map((text) =>
    text.includes(':') ? parseIpv6Network(text) : parseIpv4Network(text),
  );
}

/** The lists of an address parser's options, of whichever family the case writes them in. */
interface Listed {
  readonly within?: readonly CidrNetwork[];
  readonly excluding?: readonly CidrNetwork[];
}

/** A network parser's options, its lists of whichever family the case writes them in. */
interface NetworkOptions extends Listed {
  readonly minPrefix?: number;
  readonly maxPrefix?: number;
}

function listed(c: HubCase): Listed {
  const within = networks(c, 'within');
  const excluding = networks(c, 'excluding');
  return {
    ...(within === undefined ? {} : { within }),
    ...(excluding === undefined ? {} : { excluding }),
  };
}

function networkOptions(c: HubCase): NetworkOptions {
  const minPrefix = option(c, 'min_prefix', 'number');
  const maxPrefix = option(c, 'max_prefix', 'number');
  return {
    ...(minPrefix === undefined ? {} : { minPrefix }),
    ...(maxPrefix === undefined ? {} : { maxPrefix }),
    ...listed(c),
  };
}

function referenceOptions(c: HubCase): IriParserOptions {
  const schemes = strings(c, 'schemes');
  const allowRelative = option(c, 'allow_relative', 'boolean');
  const allowFragment = option(c, 'allow_fragment', 'boolean');
  return {
    ...(schemes === undefined ? {} : { schemes }),
    ...(allowRelative === undefined ? {} : { allowRelative }),
    ...(allowFragment === undefined ? {} : { allowFragment }),
  };
}

// ── a refusal, as a case states one ─────────────────────────────────────────────────────────

/** What a writer that answers `undefined` for a value it refuses throws, for the reader. */
class WriterRefused extends Error {}

/** The library's syntax refusal in what was thrown, its index restated in code points. */
function syntaxOf(text: string): (thrown: unknown) => SyntaxRefusal | undefined {
  return (thrown) => {
    if (
      thrown instanceof InternetAddressSyntaxError ||
      thrown instanceof CidrSyntaxError ||
      thrown instanceof MacAddressSyntaxError ||
      thrown instanceof HostSyntaxError ||
      thrown instanceof MailboxSyntaxError ||
      thrown instanceof IriSyntaxError ||
      thrown instanceof PunycodeSyntaxError ||
      thrown instanceof HostPortSyntaxError ||
      thrown instanceof UriTemplateSyntaxError
    ) {
      const index: number | undefined = thrown.index;
      // An index outside the text is never read as a refusal that names no place.
      if (index !== undefined && (!Number.isInteger(index) || index < 0 || index > text.length)) {
        throw new RangeError(`the index ${String(index)} is outside the text`);
      }
      return {
        reason: thrown.reason,
        index: index === undefined ? undefined : codePointIndex(text, index),
      };
    }
    return undefined;
  };
}

/** The constraint the library's constraint refusal in what was thrown names, as `c` states it. */
function constraintOf(c: HubCase): (thrown: unknown) => string | undefined {
  return (thrown) => {
    if (
      thrown instanceof InternetAddressConstraintError ||
      thrown instanceof CidrConstraintError ||
      thrown instanceof HostNameConstraintError ||
      thrown instanceof IriConstraintError ||
      thrown instanceof HostPortConstraintError ||
      thrown instanceof UriTemplateConstraintError
    ) {
      return stated(c.format, thrown.constraint) ?? `unlisted ${thrown.constraint}`;
    }
    return undefined;
  };
}

/** The library's refusal of a text answered as data, of whichever format. */
type Answered =
  | InternetAddressRefusal
  | CidrRefusal
  | MacAddressSyntaxRefusal
  | HostNameRefusal
  | IriRefusal
  | MailboxSyntaxRefusal
  | PunycodeSyntaxRefusal
  | HostPortRefusal
  | UriTemplateRefusal;

/**
 * A refusal answered as data, as a case states one: the constraint by the suite's name of it,
 * or the reason and the index restated in code points.
 */
function refusedAs(c: HubCase, text: string): (answer: Answered) => CaseRefusal | undefined {
  return (answer) => {
    if ('constraint' in answer) {
      const constraint = stated(c.format, answer.constraint);
      return constraint === undefined ? undefined : { constraint };
    }
    const index: number | undefined = answer.index;
    // An index outside the text is never read as a refusal that names no place.
    if (index !== undefined && (!Number.isInteger(index) || index < 0 || index > text.length)) {
      throw new RangeError(`the index ${String(index)} is outside the text`);
    }
    return {
      reason: answer.reason,
      index: index === undefined ? undefined : codePointIndex(text, index),
    };
  };
}

/** A read's entry points: `plain` those of the library's own functions, the parser with no option. */
interface Reads<V> {
  readonly parse: (text: string) => V;
  readonly tryParse: (text: string) => V | undefined;
  readonly isValid: (text: string) => boolean;
  readonly refusal: (text: string) => Answered | undefined;
}

/** A configured parser, and its judgement of a value where its options can refuse one. */
interface Configured<V> extends Reads<V> {
  readonly violation?: (value: V) => string | undefined;
}

/** The value a constraint refusal carries: the value read, which the options then refused. */
function refusedValue(thrown: unknown): unknown {
  if (thrown instanceof InternetAddressConstraintError) return thrown.address;
  if (thrown instanceof CidrConstraintError) return thrown.network;
  if (thrown instanceof HostNameConstraintError) return thrown.hostName;
  if (thrown instanceof IriConstraintError) return thrown.iri;
  if (thrown instanceof HostPortConstraintError) return thrown.hostPort;
  if (thrown instanceof UriTemplateConstraintError) return thrown.template;
  return undefined;
}

/**
 * Holds every entry point of a format to a case that states a text: the parser built with the
 * case's options, and, where the case names no option, the library's own three reads beside it,
 * which are that parser.
 */
function judgeText<V>(
  c: HubCase,
  text: string,
  names: Readonly<Record<keyof Reads<V>, string>>,
  plain: Reads<V>,
  parser: Configured<V>,
  differs: (value: V, accepted: Json) => string | undefined,
  write?: (value: V) => string,
): string[] {
  const own = c.options === undefined;
  const question: Question<V, Answered> = {
    raising: {
      ...(own ? { [names.parse]: () => plain.parse(text) } : {}),
      'parser.parse': () => parser.parse(text),
    },
    optional: {
      ...(own ? { [names.tryParse]: () => plain.tryParse(text) } : {}),
      'parser.tryParse': () => parser.tryParse(text),
    },
    boolean: {
      ...(own ? { [names.isValid]: () => plain.isValid(text) } : {}),
      'parser.isValid': () => parser.isValid(text),
    },
    syntax: syntaxOf(text),
    constraint: constraintOf(c),
    differs,
    ...(write === undefined ? {} : { write }),
    refusal: {
      ...(own ? { [names.refusal]: () => plain.refusal(text) } : {}),
      'parser.refusal': () => parser.refusal(text),
    },
    refused: refusedAs(c, text),
  };
  const out = judgeRead(c, question);
  // The parser's own judgement of the value read is held to the case too: none for a value
  // accepted, and the case's constraint for the value its refusal carries.
  const violation = parser.violation;
  if (violation !== undefined) {
    const read = outcomeOf(() => parser.parse(text));
    const value = 'value' in read ? read.value : (refusedValue(read.thrown) as V | undefined);
    if (value !== undefined) {
      const said = outcomeOf(() => violation(value));
      const expected = c.refused?.constraint;
      if ('thrown' in said) {
        out.push(`parser.violation threw ${describeThrown(said.thrown)}`);
      } else if (
        expected === undefined
          ? said.value !== undefined
          : said.value === undefined || !namesConstraint(said.value, expected)
      ) {
        out.push(`parser.violation answered ${String(said.value)}, expected ${String(expected)}`);
      }
    }
  }
  return out;
}

/** Holds the factory and the judge of its options to a case that refuses its options. */
function judgeOptions(violations: () => readonly unknown[], build: () => unknown): string[] {
  const out: string[] = [];
  const found = outcomeOf(violations);
  if ('thrown' in found) {
    out.push(`the judge of the options threw ${describeThrown(found.thrown)}`);
  } else if (found.value.length === 0) {
    out.push('the judge of the options found none, expected a refusal of the options');
  }
  const built = outcomeOf(build);
  if ('value' in built) {
    out.push('the factory built a parser, expected a refusal of the options');
  } else if (!(built.thrown instanceof RangeError)) {
    out.push(`the factory threw ${describeThrown(built.thrown)}, expected a RangeError`);
  }
  return out;
}

/** What a case that builds a parser says where the judge of its options finds a violation. */
function noViolations(violations: readonly unknown[]): string[] {
  return violations.length === 0
    ? []
    : ['the judge of the options found a violation, and the case builds a parser'];
}

// ── each format ─────────────────────────────────────────────────────────────────────────────

function octetsDiffer(octets: Uint8Array, accepted: Json): string | undefined {
  return base16(octets) === accepted
    ? undefined
    : `${base16(octets)}, expected ${JSON.stringify(accepted)}`;
}

/** An address family's entry points, the two families alike but for their types. */
interface Family<A extends InternetAddress, N extends CidrNetwork> {
  readonly name: string;
  readonly address: Reads<A>;
  readonly toBytes: (address: A) => Uint8Array;
  readonly fromBytes: (octets: Uint8Array) => A;
  readonly addressParser: (options: Listed) => Configured<A>;
  readonly addressOptionViolations: (options: Listed) => readonly unknown[];
  readonly network: Reads<N>;
  readonly networkOf: (prefix: A, prefixLength: number) => N;
  readonly prefix: (network: N) => A;
  readonly networkParser: (options: NetworkOptions) => Configured<N>;
  readonly networkOptionViolations: (options: NetworkOptions) => readonly unknown[];
}

/*
 * Each family's adapter asserts a case's options to be its family's: the type is the family's by
 * assertion alone, since a case that refuses its options may list a network of the other family,
 * and it is the factory and the judge of its options that must refuse it, not the compiler.
 */
const IPV4: Family<Ipv4Address, Ipv4Network> = {
  name: 'Ipv4',
  address: {
    parse: parseIpv4Address,
    tryParse: tryParseIpv4Address,
    isValid: isValidIpv4Address,
    refusal: ipv4AddressRefusal,
  },
  toBytes: ipv4AddressToBytes,
  fromBytes: ipv4AddressFromBytes,
  addressParser: (options) => {
    const parser = ipv4AddressParser(options as InternetAddressParserOptions<Ipv4Network>);
    return parser;
  },
  addressOptionViolations: (options) =>
    ipv4AddressOptionViolations(options as InternetAddressParserOptions<Ipv4Network>),
  network: {
    parse: parseIpv4Network,
    tryParse: tryParseIpv4Network,
    isValid: isValidIpv4Network,
    refusal: ipv4NetworkRefusal,
  },
  networkOf: ipv4Network,
  prefix: (network) => networkPrefix(network),
  networkParser: (options) => {
    const parser = ipv4NetworkParser(options as CidrNetworkParserOptions<Ipv4Network>);
    return parser;
  },
  networkOptionViolations: (options) =>
    ipv4NetworkOptionViolations(options as CidrNetworkParserOptions<Ipv4Network>),
};

const IPV6: Family<Ipv6Address, Ipv6Network> = {
  name: 'Ipv6',
  address: {
    parse: parseIpv6Address,
    tryParse: tryParseIpv6Address,
    isValid: isValidIpv6Address,
    refusal: ipv6AddressRefusal,
  },
  toBytes: ipv6AddressToBytes,
  fromBytes: ipv6AddressFromBytes,
  addressParser: (options) => {
    const parser = ipv6AddressParser(options as InternetAddressParserOptions<Ipv6Network>);
    return parser;
  },
  addressOptionViolations: (options) =>
    ipv6AddressOptionViolations(options as InternetAddressParserOptions<Ipv6Network>),
  network: {
    parse: parseIpv6Network,
    tryParse: tryParseIpv6Network,
    isValid: isValidIpv6Network,
    refusal: ipv6NetworkRefusal,
  },
  networkOf: ipv6Network,
  prefix: (network) => networkPrefix(network),
  networkParser: (options) => {
    const parser = ipv6NetworkParser(options as CidrNetworkParserOptions<Ipv6Network>);
    return parser;
  },
  networkOptionViolations: (options) =>
    ipv6NetworkOptionViolations(options as CidrNetworkParserOptions<Ipv6Network>),
};

function judgeAddress<A extends InternetAddress, N extends CidrNetwork>(
  c: HubCase,
  family: Family<A, N>,
): string[] {
  if (c.value !== undefined) {
    const value = c.value;
    if (typeof value !== 'string') return ['the value is no string of base16 digits'];
    return judgeWrite(c, () => family.fromBytes(octetsOf(value)));
  }
  const options = outcomeOf(() => listed(c));
  if ('thrown' in options) return [`the options threw ${describeThrown(options.thrown)}`];
  if (c.refused?.options === true) {
    return judgeOptions(
      () => family.addressOptionViolations(options.value),
      () => family.addressParser(options.value),
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const out = noViolations(family.addressOptionViolations(options.value));
  return [
    ...out,
    ...judgeText<A>(
      c,
      text,
      {
        parse: `parse${family.name}Address`,
        tryParse: `tryParse${family.name}Address`,
        isValid: `isValid${family.name}Address`,
        refusal: `${family.name.toLowerCase()}AddressRefusal`,
      },
      family.address,
      family.addressParser(options.value),
      (value, accepted) =>
        octetsDiffer(family.toBytes(value), accepted) ??
        // The value is its text, and its octets name it again.
        (family.fromBytes(family.toBytes(value)) === value
          ? undefined
          : `${value}, which its own octets write as ${family.fromBytes(family.toBytes(value))}`),
      (value) => value,
    ),
  ];
}

function networkValue<A extends InternetAddress, N extends CidrNetwork>(
  family: Family<A, N>,
  network: N,
): Json {
  return {
    address: base16(family.toBytes(family.prefix(network))),
    prefix_length: networkPrefixLength(network),
  };
}

function judgeNetwork<A extends InternetAddress, N extends CidrNetwork>(
  c: HubCase,
  family: Family<A, N>,
): string[] {
  const differs = (value: N, accepted: Json): string | undefined =>
    jsonDiffers(networkValue(family, value), accepted);
  if (c.value !== undefined) {
    if (typeof c.value !== 'object' || Array.isArray(c.value)) return ['the value is no object'];
    const value = c.value as Readonly<Record<string, Json>>;
    const address = value.address;
    const prefixLength = value.prefix_length;
    if (typeof address !== 'string' || typeof prefixLength !== 'number') {
      return ['the value holds no address of base16 digits and prefix length'];
    }
    return judgeWrite(c, () => family.networkOf(family.fromBytes(octetsOf(address)), prefixLength));
  }
  if (!c.format.endsWith('-network')) {
    // The format takes no option and judges no host bits: the library's own three reads.
    const text = c.input;
    if (text === undefined) return ['the case holds no input'];
    return judgeRead<N, Answered>(c, {
      raising: { [`parse${family.name}Network`]: () => family.network.parse(text) },
      optional: { [`tryParse${family.name}Network`]: () => family.network.tryParse(text) },
      boolean: { [`isValid${family.name}Network`]: () => family.network.isValid(text) },
      syntax: syntaxOf(text),
      differs,
      write: (value) => value,
      refusal: {
        [`${family.name.toLowerCase()}NetworkRefusal`]: () => family.network.refusal(text),
      },
      refused: refusedAs(c, text),
    });
  }
  const options = outcomeOf(() => networkOptions(c));
  if ('thrown' in options) return [`the options threw ${describeThrown(options.thrown)}`];
  if (c.refused?.options === true) {
    return judgeOptions(
      () => family.networkOptionViolations(options.value),
      () => family.networkParser(options.value),
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const out = noViolations(family.networkOptionViolations(options.value));
  const parser = family.networkParser(options.value);
  // The network parser has no reads of the library's own beside it: with no option set, it is
  // the factory's parser of no argument, asked here as the plain reads are elsewhere.
  const standard = family.networkParser({});
  return [
    ...out,
    ...judgeText<N>(
      c,
      text,
      {
        parse: `${family.name.toLowerCase()}NetworkParser().parse`,
        tryParse: `${family.name.toLowerCase()}NetworkParser().tryParse`,
        isValid: `${family.name.toLowerCase()}NetworkParser().isValid`,
        refusal: `${family.name.toLowerCase()}NetworkParser().refusal`,
      },
      standard,
      parser,
      differs,
      (value) => value,
    ),
  ];
}

function judgeEui(c: HubCase, octets: 6 | 8): string[] {
  const [parse, tryParse, isValid, write, refusal] =
    octets === 6
      ? [parseEui48, tryParseEui48, isValidEui48, eui48Text, eui48Refusal]
      : [parseEui64, tryParseEui64, isValidEui64, eui64Text, eui64Refusal];
  if (c.value !== undefined) {
    const value = c.value;
    if (typeof value !== 'string') return ['the value is no string of base16 digits'];
    return judgeWrite(c, () => write(octetsOf(value)));
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const width = String(octets * 8);
  return judgeRead<Uint8Array, Answered>(c, {
    raising: { [`parseEui${width}`]: () => parse(text) },
    optional: { [`tryParseEui${width}`]: () => tryParse(text) },
    boolean: { [`isValidEui${width}`]: () => isValid(text) },
    syntax: syntaxOf(text),
    differs: octetsDiffer,
    write,
    refusal: { [`eui${width}Refusal`]: () => refusal(text) },
    refused: refusedAs(c, text),
  });
}

/** The library's Punycode writer, which answers `undefined` for a text whose arithmetic overflows. */
function writePunycode(text: string): string {
  const written = encodePunycode(text);
  if (written === undefined) throw new WriterRefused('encodePunycode answered nothing');
  return written;
}

function judgePunycode(c: HubCase): string[] {
  if (c.value !== undefined) {
    const value = c.value;
    if (typeof value !== 'string') return ['the value is no text'];
    return judgeWrite(
      c,
      () => writePunycode(value),
      (thrown) => thrown instanceof WriterRefused,
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  return judgeRead<string, Answered>(c, {
    raising: { parsePunycode: () => parsePunycode(text) },
    optional: { decodePunycode: () => decodePunycode(text) },
    syntax: syntaxOf(text),
    differs: (value, accepted) =>
      value === accepted
        ? undefined
        : `${JSON.stringify(value)}, expected ${JSON.stringify(accepted)}`,
    write: writePunycode,
    refusal: { punycodeRefusal: () => punycodeRefusal(text) },
    refused: refusedAs(c, text),
  });
}

function nameValue(name: HostName): { readonly ascii: string; readonly unicode: string } {
  return { ascii: hostNameAscii(name), unicode: name };
}

function judgeHostName(c: HubCase): string[] {
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const allowIdn = option(c, 'allow_idn', 'boolean');
  const parser = hostNameParser(allowIdn === undefined ? {} : { allowIdn });
  return judgeText<HostName>(
    c,
    text,
    {
      parse: 'parseHostName',
      tryParse: 'tryParseHostName',
      isValid: 'isValidHostName',
      refusal: 'hostNameRefusal',
    },
    {
      parse: parseHostName,
      tryParse: tryParseHostName,
      isValid: isValidHostName,
      refusal: hostNameRefusal,
    },
    parser,
    (value, accepted) => jsonDiffers(nameValue(value), accepted),
    (value) => value,
  );
}

function hostValue(host: Host): Json {
  switch (hostKind(host)) {
    case 'IPV4':
      return { kind: 'ipv4', octets: base16(ipv4AddressToBytes(host as Ipv4Address)) };
    case 'IPV6':
      return { kind: 'ipv6', octets: base16(ipv6AddressToBytes(host as Ipv6Address)) };
    case 'HOST_NAME':
      return { kind: 'name', ...nameValue(host as HostName) };
  }
}

function judgeHost(c: HubCase): string[] {
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  return judgeRead<Host, Answered>(c, {
    raising: { parseHost: () => parseHost(text) },
    optional: { tryParseHost: () => tryParseHost(text) },
    boolean: { isValidHost: () => isValidHost(text) },
    syntax: syntaxOf(text),
    differs: (value, accepted) => jsonDiffers(hostValue(value), accepted),
    write: (value) => value,
    refusal: { hostRefusal: () => hostRefusal(text) },
    refused: refusedAs(c, text),
  });
}

function judgeMailbox(c: HubCase): string[] {
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const allowDotAtomDomain = option(c, 'allow_dot_atom_domain', 'boolean');
  const allowInternationalized = option(c, 'allow_internationalized', 'boolean');
  const parser = mailboxParser({
    ...(allowDotAtomDomain === undefined ? {} : { allowDotAtomDomain }),
    ...(allowInternationalized === undefined ? {} : { allowInternationalized }),
  });
  return judgeText<Mailbox>(
    c,
    text,
    {
      parse: 'parseMailbox',
      tryParse: 'tryParseMailbox',
      isValid: 'isValidMailbox',
      refusal: 'mailboxRefusal',
    },
    {
      parse: parseMailbox,
      tryParse: tryParseMailbox,
      isValid: isValidMailbox,
      refusal: mailboxRefusal,
    },
    parser,
    (value, accepted) =>
      jsonDiffers(
        { domain: mailboxDomain(value), local_part: mailboxLocalPart(value) },
        accepted,
      ) ??
      // A mailbox is its text as written.
      (value === text ? undefined : `${value}, and a mailbox is its text as written`),
  );
}

const HOST_KINDS = {
  REG_NAME: 'reg-name',
  IPV4: 'ipv4',
  IPV6: 'ipv6',
  IP_FUTURE: 'ip-future',
} as const;

function referenceValue(iri: Iri): Json {
  const { scheme, authority, path, query, fragment } = iriComponents(iri);
  return {
    ...(scheme === undefined ? {} : { scheme }),
    ...(authority?.userinfo === undefined ? {} : { userinfo: authority.userinfo }),
    ...(authority === undefined
      ? {}
      : { host: authority.host.text, host_kind: HOST_KINDS[authority.host.kind] }),
    ...(authority?.port === undefined ? {} : { port: authority.port }),
    path,
    ...(query === undefined ? {} : { query }),
    ...(fragment === undefined ? {} : { fragment }),
    relative: isRelativeIri(iri),
  };
}

function judgeReference(c: HubCase, uri: boolean): string[] {
  const options = outcomeOf(() => referenceOptions(c));
  if ('thrown' in options) return [`the options threw ${describeThrown(options.thrown)}`];
  const [violations, factory] = uri
    ? [uriOptionViolations, uriParser]
    : [iriOptionViolations, iriParser];
  if (c.refused?.options === true) {
    return judgeOptions(
      () => violations(options.value),
      () => factory(options.value),
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const out = noViolations(violations(options.value));
  const parser = factory(options.value);
  const name = uri ? 'Uri' : 'Iri';
  return judgeText<Iri>(
    c,
    text,
    {
      parse: `parse${name}`,
      tryParse: `tryParse${name}`,
      isValid: `isValid${name}`,
      refusal: `${name.toLowerCase()}Refusal`,
    },
    uri
      ? { parse: parseUri, tryParse: tryParseUri, isValid: isValidUri, refusal: uriRefusal }
      : { parse: parseIri, tryParse: tryParseIri, isValid: isValidIri, refusal: iriRefusal },
    parser,
    (value, accepted) =>
      jsonDiffers(referenceValue(value), accepted) ??
      // A reference is its text as written.
      (value === text ? undefined : `${value}, and a reference is its text as written`),
  ).concat(out);
}

function hostPortOptions(c: HubCase): HostPortParserOptions {
  const allowIdn = option(c, 'allow_idn', 'boolean');
  const allowNoPort = option(c, 'allow_no_port', 'boolean');
  const minPort = option(c, 'min_port', 'number');
  const maxPort = option(c, 'max_port', 'number');
  return {
    ...(allowIdn === undefined ? {} : { allowIdn }),
    ...(allowNoPort === undefined ? {} : { allowNoPort }),
    ...(minPort === undefined ? {} : { minPort }),
    ...(maxPort === undefined ? {} : { maxPort }),
  };
}

function judgeHostPort(c: HubCase): string[] {
  const options = outcomeOf(() => hostPortOptions(c));
  if ('thrown' in options) return [`the options threw ${describeThrown(options.thrown)}`];
  if (c.refused?.options === true) {
    return judgeOptions(
      () => hostPortOptionViolations(options.value),
      () => hostPortParser(options.value),
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const out = noViolations(hostPortOptionViolations(options.value));
  return [
    ...out,
    ...judgeText<HostPort>(
      c,
      text,
      {
        parse: 'parseHostPort',
        tryParse: 'tryParseHostPort',
        isValid: 'isValidHostPort',
        refusal: 'hostPortRefusal',
      },
      {
        parse: parseHostPort,
        tryParse: tryParseHostPort,
        isValid: isValidHostPort,
        refusal: hostPortRefusal,
      },
      hostPortParser(options.value),
      (value, accepted) => {
        const port = hostPortPort(value);
        return jsonDiffers(
          { host: hostValue(hostPortHost(value)), ...(port === undefined ? {} : { port }) },
          accepted,
        );
      },
      (value) => value,
    ),
  ];
}

function judgeUriTemplate(c: HubCase): string[] {
  const maxLevel = outcomeOf(() => option(c, 'max_level', 'number'));
  if ('thrown' in maxLevel) return [`the options threw ${describeThrown(maxLevel.thrown)}`];
  const options = maxLevel.value === undefined ? {} : { maxLevel: maxLevel.value };
  if (c.refused?.options === true) {
    return judgeOptions(
      () => uriTemplateOptionViolations(options),
      () => uriTemplateParser(options),
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input'];
  const out = noViolations(uriTemplateOptionViolations(options));
  return [
    ...out,
    ...judgeText<UriTemplate>(
      c,
      text,
      {
        parse: 'parseUriTemplate',
        tryParse: 'tryParseUriTemplate',
        isValid: 'isValidUriTemplate',
        refusal: 'uriTemplateRefusal',
      },
      {
        parse: parseUriTemplate,
        tryParse: tryParseUriTemplate,
        isValid: isValidUriTemplate,
        refusal: uriTemplateRefusal,
      },
      uriTemplateParser(options),
      (value, accepted) =>
        jsonDiffers({ level: value.level, variables: [...value.variables] }, accepted) ??
        // A template is its text as written.
        (value.text === text ? undefined : `${value.text}, and a template is its text as written`),
    ),
  ];
}

/**
 * A variable's value as the README writes one: a text, an array of texts for a list, or an
 * array of pairs of texts for a map, in the order it expands in. `[]` is undefined either way,
 * and is given as an empty list.
 */
function variableValue(raw: Json): UriTemplateValue | string {
  if (typeof raw === 'string') return raw;
  if (!Array.isArray(raw)) return 'is neither a text nor an array';
  const members = raw as readonly Json[];
  if (members.every((member) => typeof member === 'string')) return members;
  const pairs: [string, string][] = [];
  for (const member of members) {
    if (
      !Array.isArray(member) ||
      member.length !== 2 ||
      typeof member[0] !== 'string' ||
      typeof member[1] !== 'string'
    ) {
      return 'is neither a list of texts nor a map of pairs of texts';
    }
    pairs.push([member[0], member[1]]);
  }
  return new Map(pairs);
}

function judgeExpansion(c: HubCase): string[] {
  const value = c.value;
  if (typeof value !== 'object' || Array.isArray(value)) {
    return ['the value is no object'];
  }
  const { template, variables } = value as Readonly<Record<string, Json>>;
  if (typeof template !== 'string') return ['the value holds no template'];
  if (typeof variables !== 'object' || Array.isArray(variables)) {
    return ['the value holds no object of variables'];
  }
  const read = new Map<string, UriTemplateValue>();
  for (const [name, raw] of Object.entries(variables)) {
    const given = variableValue(raw);
    if (typeof given === 'string' && typeof raw !== 'string') {
      return [`the variable ${name} ${given}`];
    }
    read.set(name, given);
  }
  const parsed = outcomeOf(() => parseUriTemplate(template));
  if ('thrown' in parsed) {
    return [`the template threw ${describeThrown(parsed.thrown)}, and the case reads it`];
  }
  const out = judgeWrite(
    c,
    () => expandUriTemplate(parsed.value, read),
    (thrown) => thrown instanceof UriTemplateExpansionError,
  );
  // The README lets a reader hold a refusal's reason too, which this port carries.
  const reason = c.refused?.reason;
  if (reason !== undefined && out.length === 0) {
    const thrown = outcomeOf(() => expandUriTemplate(parsed.value, read));
    if ('thrown' in thrown && (thrown.thrown as UriTemplateExpansionError).reason !== reason) {
      out.push(
        `the expansion was refused as ${(thrown.thrown as UriTemplateExpansionError).reason}, ` +
          `expected ${reason}`,
      );
    }
  }
  return out;
}

function judge(c: HubCase): string[] {
  switch (c.format) {
    case 'ipv4':
      return judgeAddress(c, IPV4);
    case 'ipv6':
      return judgeAddress(c, IPV6);
    case 'cidr4':
    case 'cidr4-network':
      return judgeNetwork(c, IPV4);
    case 'cidr6':
    case 'cidr6-network':
      return judgeNetwork(c, IPV6);
    case 'eui48':
      return judgeEui(c, 6);
    case 'eui64':
      return judgeEui(c, 8);
    case 'host-name':
      return judgeHostName(c);
    case 'host':
      return judgeHost(c);
    case 'mailbox':
      return judgeMailbox(c);
    case 'uri-reference':
      return judgeReference(c, true);
    case 'iri-reference':
      return judgeReference(c, false);
    case 'punycode':
      return judgePunycode(c);
    case 'host-port':
      return judgeHostPort(c);
    case 'uri-template':
      return judgeUriTemplate(c);
    case 'uri-template-expansion':
      return judgeExpansion(c);
    default:
      return [`no format of the library is ${c.format}`];
  }
}

describeHubSuite('ltr8-internet', FORMATS, judge, {}, {}, OWN);
