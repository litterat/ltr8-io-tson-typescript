# internet: the questions, and what this port calls them

The library is `packages/tson/src/internet/`, the TypeScript counterpart of `io.ltr8.internet`
(`ltr8-internet` in `ltr8-io-tson-java`). Its one door is `index.ts`; it imports
`@ltr8/unicode-identifier` and nothing else. The Java names below are those of its sources at
the checkout in `/Users/david/github/ltr8-io-tson-java`.

The library is held to the hub's stated cases, `ltr8-internet`'s `conformance/cases/` at the
commit `scripts/fetch-references.sh` pins, by `packages/tson/test/hub/internet.test.ts`: 29
files, 3,721 cases, each asked of every way the library reads and writes, none listed as a
difference and no capability declared. "The hub" and "the cases" below are those, and "the
README" is that directory's.

A value here is a string under a branded type, the canonical text of what it names, so two are
the same value exactly when they are `===`. An EUI is its octets, and a URI Template frozen plain
data (below).

## Addresses

| Question                             | Java                                                                             | TypeScript                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| An IPv4 address, an IPv6 address     | `Inet4Address`, `Inet6Address`, the JDK's                                        | `Ipv4Address`, `Ipv6Address`: the text, RFC 5952's for IPv6                                        |
| An address from its text             | `InternetAddress.parseIpv4(text)`, `parseIpv6(text)`                             | `parseIpv4Address(text)`, `parseIpv6Address(text)`                                                 |
| The same, or nothing                 | `tryParseIpv4`, `tryParseIpv6` → `Optional`                                      | `tryParseIpv4Address`, `tryParseIpv6Address` → `undefined`                                         |
| Whether a text is one                | `isIpv4(text)`, `isIpv6(text)`                                                   | `isValidIpv4Address(text)`, `isValidIpv6Address(text)`                                             |
| Its text                             | `InternetAddress.text(address)`                                                  | the value itself                                                                                   |
| Its octets, and an address from them | `address.getAddress()`, `InetAddress.getByAddress(octets)`, the JDK's            | `ipv4AddressToBytes`, `ipv4AddressFromBytes`, `ipv6AddressToBytes`, `ipv6AddressFromBytes`         |
| An address narrowed by networks      | `InternetAddress.ipv4Parser()`, `ipv6Parser()` → builder: `within`, `excluding`  | `ipv4AddressParser({ within?, excluding? })`, `ipv6AddressParser(...)`                             |
| What is wrong with those options     | `build()` throws `IllegalArgumentException` at the first                         | `ipv4AddressOptionViolations(options)`, `ipv6AddressOptionViolations(options)`; the factory throws |
| An EUI-48, an EUI-64                 | `byte[]`                                                                         | `Uint8Array`                                                                                       |
| One from its text, in either case    | `MacAddress.parseEui48`, `tryParseEui48`, `isEui48`, and the three for EUI-64    | `parseEui48`, `tryParseEui48`, `isValidEui48`, `parseEui64`, `tryParseEui64`, `isValidEui64`       |
| Its text                             | `MacAddress.writeEui48(long, byte[], int)`, `writeEui64`                         | `eui48Text(octets)`, `eui64Text(octets)`                                                           |
| A refusal of a text                  | `InternetAddressSyntaxException`, `MacAddressSyntaxException`: `reason`, `index` | `InternetAddressSyntaxError`, `MacAddressSyntaxError`: `reason`, `index`                           |
| A refusal of an address by an option | `InternetAddressConstraintException`: `constraint` (`WITHIN`, `EXCLUDING`)       | `InternetAddressConstraintError`: `constraint`, `address`                                          |
| A refusal as data, nothing thrown    | a caller's `Inet4AddressRefusal`, `Inet6AddressRefusal`, `MacAddressRefusal`     | `ipv4AddressRefusal`, `ipv6AddressRefusal`, `eui48Refusal`, `eui64Refusal`, a parser's `refusal`   |

## Networks

| Question                                   | Java                                                                                   | TypeScript                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A network of one family, of either         | `CidrInet4Network`, `CidrInet6Network`, sealed under `CidrNetwork`                     | `Ipv4Network`, `Ipv6Network`, `CidrNetwork`: the text `prefix/length`                          |
| A network from its text                    | `CidrInet4Network.parse`, `tryParse`, `isWellFormed`, and the three for IPv6           | `parseIpv4Network`, `tryParseIpv4Network`, `isValidIpv4Network`, and the three for 6           |
| A network from a prefix and a length       | `new CidrInet4Network(prefix, length)`, `CidrNetwork.of(prefix, length)`               | `ipv4Network(prefix, length)`, `ipv6Network(prefix, length)`                                   |
| The whole of a family                      | `CidrNetwork.all(familyBits)`                                                          | `ALL_IPV4_NETWORK`, `ALL_IPV6_NETWORK`                                                         |
| Its prefix, its length, its family's width | `prefix()`, `prefixLength()`, `familyBits()`                                           | `networkPrefix(n)`, `networkPrefixLength(n)`, `networkFamilyBits(n)`                           |
| Its text                                   | `text()`                                                                               | the value itself                                                                               |
| Whether it holds an address or a network   | `contains(address)`, `contains(byte[])`, `contains(network)`                           | `networkContains(n, addressOrNetwork)`                                                         |
| Whether two share an address               | `overlaps(other)`                                                                      | `networkOverlaps(a, b)`                                                                        |
| Its two halves                             | `halves()`                                                                             | `networkHalves(n)`                                                                             |
| Whether no bit past the prefix is set      | `hostBitsAreZero()`                                                                    | `networkHostBitsAreZero(n)`                                                                    |
| A network narrowed by options              | `CidrInet4Network.parser()` → builder: `minPrefix`, `maxPrefix`, `within`, `excluding` | `ipv4NetworkParser({ minPrefix?, maxPrefix?, within?, excluding? })`, `ipv6NetworkParser(...)` |
| What is wrong with those options           | `build()` throws at the first                                                          | `ipv4NetworkOptionViolations(options)`, `ipv6NetworkOptionViolations(options)`                 |
| A refusal of a text                        | `CidrSyntaxException`: `reason`, `index`, the address's refusal as its cause           | `CidrSyntaxError`: `reason`, `index`, `cause`                                                  |
| A refusal of a network by an option        | `CidrConstraintException`: `constraint`                                                | `CidrConstraintError`: `constraint`, `network`                                                 |
| A refusal as data, nothing thrown          | a caller's `CidrInet4NetworkRefusal`, `CidrInet6NetworkRefusal`                        | `ipv4NetworkRefusal`, `ipv6NetworkRefusal`, a parser's `refusal`                               |

## Host names and hosts

| Question                                   | Java                                                            | TypeScript                                                               |
| ------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A host name                                | `HostName`                                                      | `HostName`: its lower-case text, U-labels as written                     |
| A host name from its text                  | `HostName.parse`, `tryParse`, `isValid`                         | `parseHostName`, `tryParseHostName`, `isValidHostName`                   |
| Its text with U-labels, with A-labels      | `unicode()` and `text()`, `ascii()`                             | the value itself, `hostNameAscii(name)`                                  |
| Whether it holds a label that is not ASCII | `isIdn()`                                                       | `isIdnHostName(name)`                                                    |
| A host name narrowed by options            | `HostName.parser()` → builder: `allowIdn`; `HostNameParser.ANY` | `hostNameParser({ allowIdn? })`                                          |
| A host: a name or an address               | `Host`, sealed: `HostName`, `Host.Address`                      | `Host`, the union of `HostName`, `Ipv4Address` and `Ipv6Address`         |
| A host from its text                       | `Host.parse`, `tryParse`, `isValid`                             | `parseHost`, `tryParseHost`, `isValidHost`                               |
| Which of the three a host is               | a pattern match on the sealed type                              | `hostKind(host)` → `HOST_NAME`, `IPV4`, `IPV6`                           |
| A refusal of a text                        | `HostSyntaxException`: `reason`, `index`, the IDNA violation    | `HostSyntaxError`: `reason`, `index?`, `idnaViolation`, `detail`, `text` |
| A refusal of a name by an option           | `HostNameConstraintException`: `constraint` (`ALLOW_IDN`)       | `HostNameConstraintError`: `constraint`, `hostName`                      |
| A refusal as data, nothing thrown          | a caller's `HostNameRefusal`, `HostRefusal`                     | `hostNameRefusal`, `hostRefusal`, a parser's `refusal`                   |

## IDNA2008 over one label

| Question                                             | Java                                           | TypeScript                                                  |
| ---------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------- |
| RFC 5892's derived property of a code point          | `Idna.property(codePoint)` → `Idna.Property`   | `idnaProperty(codePoint)` → one of five strings             |
| Whether the character at an index is permitted       | `Idna.permitted(label, index)`                 | `idnaPermitted(label, index)`                               |
| The first character a label may not hold             | `Idna.characterViolation(label)` → `Violation` | `idnaCharacterViolation(label)` → `IdnaCharacterViolation`  |
| Whether RFC 5893's rule applies, and what it refuses | `Idna.hasRightToLeft`, `Idna.bidiViolation`    | `idnaHasRightToLeft`, `idnaBidiViolation`                   |
| Punycode, RFC 3492, read and written                 | `Idna.encodePunycode`, `Idna.decodePunycode`   | `encodePunycode`, `decodePunycode`, `parsePunycode`         |
| A refusal of Punycode, thrown and as data            | none                                           | `PunycodeSyntaxError`: `reason`, `index`; `punycodeRefusal` |
| The Unicode version the answers are of               | the runtime's, `Character` data                | `IDNA_UNICODE_VERSION`, the tables', but for NFC            |

## References and mailboxes

| Question                                     | Java                                                                                               | TypeScript                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A reference                                  | `Iri`, a record of its text, grammar and components                                                | `Iri`, and `Uri`, an `Iri` of RFC 3986's grammar: the text as written            |
| A reference from its text                    | `Iri.parse(text, Grammar.URI \| IRI)`, `tryParse`, `isValid`                                       | `parseUri`, `tryParseUri`, `isValidUri`, `parseIri`, `tryParseIri`, `isValidIri` |
| Its components                               | `scheme()`, `authority()`, `path()`, `query()`, `fragment()`; `Authority`, `Iri.Host`              | `iriComponents(iri)` → a frozen `IriComponents`                                  |
| Whether it has no scheme                     | `isRelative()`                                                                                     | `isRelativeIri(iri)`                                                             |
| Whether a code point is RFC 3987's `ucschar` | `Iri.isUcschar(codePoint)`                                                                         | `isUcschar(codePoint)`                                                           |
| A reference narrowed by options              | `Iri.uriParser()`, `Iri.iriParser()` → builder: `schemes`, `allowRelative`, `allowFragment`        | `uriParser({ schemes?, allowRelative?, allowFragment? })`, `iriParser(...)`      |
| What is wrong with those options             | `build()` throws at the first                                                                      | `uriOptionViolations(options)`, `iriOptionViolations(options)`                   |
| A reference as the platform's type           | `toJavaUri()`, `tryToJavaUri()`, `fromJavaUri`, `tryFromJavaUri`                                   | none                                                                             |
| A refusal of a text                          | `IriSyntaxException`: `reason`, `index`                                                            | `IriSyntaxError`: `reason`, `index`, `detail`, `text`                            |
| A refusal of a reference by an option        | `IriConstraintException`: `constraint` (`ALLOW_RELATIVE`, `SCHEMES`, `ALLOW_FRAGMENT`)             | `IriConstraintError`: `constraint`, `iri`                                        |
| A refusal as data, nothing thrown            | a caller's `IriRefusal`                                                                            | `uriRefusal`, `iriRefusal`, a parser's `refusal`                                 |
| A mailbox                                    | `Mailbox`, a record of local part and domain                                                       | `Mailbox`: the text as written                                                   |
| A mailbox from its text                      | `Mailbox.parse`, `tryParse`, `isValid`                                                             | `parseMailbox`, `tryParseMailbox`, `isValidMailbox`                              |
| Its local part, its domain                   | `localPart()`, `domain()`                                                                          | `mailboxLocalPart(m)`, `mailboxDomain(m)`                                        |
| A mailbox widened by options                 | `Mailbox.parser()` → builder: `allowDotAtomDomain`, `allowInternationalized`; `MailboxParser.SMTP` | `mailboxParser({ allowDotAtomDomain?, allowInternationalized? })`                |
| A refusal of a text                          | `MailboxSyntaxException`: `reason`, `index`                                                        | `MailboxSyntaxError`: `reason`, `index?`, the domain's refusal as `cause`        |
| A refusal as data, nothing thrown            | a caller's `MailboxRefusal`                                                                        | `mailboxRefusal`, a parser's `refusal`                                           |

A configured parser is a frozen object of `parse`, `tryParse`, `isValid`, `refusal`,
`violation(value)` and `options`; a reference's also states its `grammar`, and a mailbox's has no
`violation` (below).
Every reason and constraint is the Java constant's name as a string. An `index?` is absent where
the reason names no place.

## Hosts and ports, and URI Templates

Both are written to `proposal/ltr8-internet-uri-template-and-host-port.md` in
`ltr8-io-tson-java`, approved with its ten recommendations; the Java has not written them yet,
so its column is the proposal's names.

| Question                          | Java (proposed)                                                                  | TypeScript                                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A host and port                   | `record HostPort(Host host, OptionalInt port)`, `text()`                         | `HostPort`: its canonical text, IPv6 bracketed                                                |
| One from its text                 | `HostPort.parse`, `tryParse`, `isValid`                                          | `parseHostPort`, `tryParseHostPort`, `isValidHostPort`, `hostPortRefusal`                     |
| One from its parts, and its parts | the record's constructor and accessors                                           | `hostPort(host, port?)`, `hostPortHost(value)`, `hostPortPort(value)`                         |
| One narrowed by options           | `HostPort.parser()`: `allowIdn`, `allowNoPort`, `minPort`, `maxPort`             | `hostPortParser({ allowIdn?, allowNoPort?, minPort?, maxPort? })`, `hostPortOptionViolations` |
| A refusal of a text               | `HostPortSyntaxException`: `reason`, `index`, `detail()`                         | `HostPortSyntaxError`: `reason`, `index?`, the host's refusal as `cause`                      |
| A refusal by an option            | `ALLOW_IDN`, `ALLOW_NO_PORT`, `MIN_PORT`, `MAX_PORT`                             | `HostPortConstraintError`: `constraint`, `hostPort`                                           |
| A URI Template                    | `UriTemplate`, equal by text: `level()`, `variables()`                           | `UriTemplate`: frozen `{ text, level, variables }`                                            |
| One from its text                 | `UriTemplate.parse`, `tryParse`, `isValid`                                       | `parseUriTemplate`, `tryParseUriTemplate`, `isValidUriTemplate`, `uriTemplateRefusal`         |
| One narrowed by its level         | a parser with `maxLevel(n)`: `MAX_LEVEL`                                         | `uriTemplateParser({ maxLevel? })`, `uriTemplateOptionViolations`                             |
| Its expansion                     | `expand(Function)`, `expand(Map)`, `expand(…, StringBuilder)`                    | `expandUriTemplate(template, variables)`: a `Map`, an object or a function                    |
| Its expansion, judged             | `expand(variables, IriReferenceParser)` → `Iri`                                  | `expandUriTemplate(template, variables, parser)` → the parser's reference                     |
| A value                           | sealed `UriTemplate.Value`: a `String`, a `List`, a `SequencedMap`               | `UriTemplateValue`: a string, an array of strings, a `Map` of strings                         |
| A refusal of an expansion         | `UriTemplateExpansionException`: `PREFIX_OF_COMPOSITE`, `NOT_UNICODE`, `index()` | `UriTemplateExpansionError` (a `RangeError`): `reason`, `index`, `variable`                   |

## What the proposal left to a port, and what this one chose

- **A template is frozen plain data, not its text.** Every other value of the library is its
  canonical text; a template is `{ text, level, variables }`, equal where `text` is, so that an
  expansion, the hot path, reads parts kept beside the value made (a `WeakMap`, not the value's
  own fields) rather than the text again. A template made by hand is read from its text.
- **The variables may be an object** as well as a `Map` or a function, its own properties alone;
  an associative array must be a `Map`, an object reordering integer-like keys. A list's member,
  a name or a value that is not a string is a `TypeError`, as the Java's `Value.of` refuses a null
  member; a `Map`'s `undefined` value is an undefined pair.
- **Reason names the proposal does not give**, each to be settled against the Java's when it is
  written: a host and port's `HOST` with the host's refusal as `cause`, and `UNCLOSED_IP_LITERAL`,
  `AFTER_IP_LITERAL`, `PORT` and `PORT_RANGE` as proposed; a bare IPv6 address, any text not
  beginning `[` with two or more colons, is `IPV6_UNBRACKETED` at index 0, where the `[` belongs.
  `HOST`'s index is absent where the host's names none (`NAME_TOO_LONG`).
- **Where a template's reasons point.** A `{` is `UNCLOSED_EXPRESSION` when no `}` follows it
  anywhere, before what is between is judged, so `{a b` is that and `{a b}` is `VARIABLE_NAME` at
  the space. A name's dots: `VARIABLE_NAME` at a `.` that begins it, and otherwise at the first
  character after a `.` that is not `varchar` (`{x.}` at the `}`, `{x..y}` at the second `.`).
  `MODIFIER` is at the first character out of place: the digit or end after `:`, the fifth digit,
  or what follows a complete modifier.
- **The corpus reads `'` as a literal, and RFC 6570 does not.** Section 2.1's ABNF leaves out
  `%x27` and its prose lists `"'"` among the characters no literal is, and the proposal refuses it
  as `LITERAL`; two of uritemplate-test's 270 cases (`'{var}'`, `'{count}'`) expect it read. Every
  other case passes here, the 36 negative ones refused (`{keys:1}` and `{+keys:1}` at expansion).
- **No writer into a caller's buffer and no caller's functions** for either, as for every format
  here (below).

## What is not done

- No conversion to or from the host's `URL` (see below). `JavaUriConversionException` and
  `IriConversionException` have no counterpart.
- No `(text, from, to)` reading of a range, no read through a caller's value and refusal
  functions, no bound reader, and no writer into a caller's buffer, by the port's rules. Of the Java's
  writers only the EUI's had no counterpart here, a value being its text, and it has one now.
- The Bidi table is not regenerated or checked against its source here: `check:unicode` holds
  only its recorded version, as before. `idna-tables.ts` was regenerated on this host, Unicode
  16.0, by a generator that now also writes the five scripts RFC 5892 Appendix A names; its
  derived property did not change.
- The joining type and the virama class the rules for ZWNJ and ZWJ read are still the identifier
  library's (below), not columns of the 16.0 table.
- Run on one host only, Node 24.3.0 with Unicode 16.0. No test, the hub's cases included, was
  run on a later Unicode version.

## Is a value its canonical text, or an object?

- **Java:** `Inet4Address`/`Inet6Address` from the JDK; records `CidrInet4Network`,
  `CidrInet6Network`, `HostName`, `Iri`, `Mailbox`; `byte[]` for an EUI.
- **Here:** a branded string for each: an IPv4 address in dotted decimal, an IPv6 address in RFC
  5952's form, a network as `prefix/length` with its host bits as written, a host name in lower
  case with U-labels kept, a reference and a mailbox as written. An EUI is a fresh `Uint8Array`.
  Components are computed on request (`iriComponents`, `networkPrefix`, `mailboxDomain`).
- **Why:** the port's rules ask for host built-ins or frozen plain data, never a class, and JavaScript
  has no address or URI type that keeps the text. Text gives `===` equality, `Map` keys and JSON
  for free; the cost is that a component is read by parsing the value again. A network's text
  keeps the host bits, as the Java record does, so `10.1.2.3/8` and `10.0.0.0/8` are two values.
- **The cases:** every value the README shapes is stated from a text value by the library's own
  functions, with nothing lost: an address's octets by `ipv4AddressToBytes`, a network's
  `{address, prefix_length}` by `networkPrefix` and `networkPrefixLength`, a host name's `{ascii,
unicode}` by `hostNameAscii` and the value, a host's `kind` by `hostKind`, a reference's
  components by `iriComponents` and `isRelativeIri`, a mailbox's sides by `mailboxLocalPart` and
  `mailboxDomain`. A written case's `value` is made by `...FromBytes` and `ipv4Network(prefix,
length)`. The hub's rule is "the ports agree in their answers, not in their types".
- **Needs:** confirm text values, or ask for frozen records with a `text` field.

## An EUI is written in RFC 9542's form

- **Java:** `MacAddress.writeEui48(long address, byte[] destination, int offset)` and
  `writeEui64` write RFC 9542 section 1.1's notation, two upper-case hexadecimal digits an octet
  separated by hyphens, into a caller's buffer.
- **Here:** `eui48Text(octets)` and `eui64Text(octets)` return the same text for a `Uint8Array`
  of 6 or 8 octets, a `RangeError` for another count and a `TypeError` for what is no
  `Uint8Array`. TSON's `!mac` keeps its own lower-case colon form in `atom/network/mac.ts`.
- **The cases:** the owner's ruling made `eui48` and `eui64` formats that write, and
  `eui-written` and `choice-eui-colon` state the text, a value case by its octets and a read case
  by what it writes. The hub test holds `eui48Text` and `eui64Text` to both.
- **Needs:** none.

## A mailbox is SMTP's by default, and TSON's `!email` reads through an option

- **Java:** `Mailbox.parse` is RFC 5321's mailbox by the owner's ruling: the local part RFC
  5322's `dot-atom-text` of at most 64 octets of UTF-8, the domain a host name of ASCII.
  `Mailbox.parser()` builds a wider one: `allowDotAtomDomain(true)` reads any `dot-atom-text` as
  the domain and judges no length on either side; `allowInternationalized(true)` admits RFC
  6531's characters beyond ASCII in the local part and U-labels in the domain. Quoted local
  parts, comments, obsolete forms and address literals are refused in every mode. Reasons added:
  `LOCAL_PART_TOO_LONG`, `DOMAIN`, `DOMAIN_TOO_LONG`. `tson-atom`'s `EmailParser` reads through
  `Mailbox.parser().allowDotAtomDomain(true).build()`.
- **Here:** the same. `parseMailbox`, `tryParseMailbox` and `isValidMailbox` are the SMTP
  mailbox; `mailboxParser({ allowDotAtomDomain?, allowInternationalized? })` is the wider one,
  frozen, with `options` as resolved. **Before:** the library read `dot-atom-text` on both sides
  with no length judged, so `a@-example.com`, `a@_dmarc.example.com`, `a@192.0.2.1` and a local
  part of 65 octets were mailboxes, and a domain's fault was `EMPTY_ATOM` or `CHARACTER`.
  **After:** each is refused by the plain reads, a domain that is no host name as `DOMAIN` at the
  host name's own index, and each is read under `allowDotAtomDomain`. A `DOMAIN` or
  `DOMAIN_TOO_LONG` refusal carries the host name's `HostSyntaxError` as its `cause`.
- **TSON:** unchanged. `atom/network/email.ts` reads through
  `mailboxParser({ allowDotAtomDomain: true })`, as the Java's atom does. Checked: over 400,000
  generated texts and three long ones, that parser answers as the library's mailbox did before.
- **Why:** the ruling, and the hub's `mailbox`, `mailbox-options` and `choice-mailbox` families
  (313 cases) state it.
- **Needs:** none for the answers. The names are the next entry's question.

## A constraint is named as the option that refuses

- **Java:** the builder's options are `allowDotAtomDomain`, `allowInternationalized`,
  `allowIdn`, `minPrefix`, `maxPrefix`, `allowRelative`, `allowFragment`, `schemes`, `within`,
  `excluding`, and a constraint refusal names a constant: `WITHIN`, `EXCLUDING`,
  `ZERO_HOST_BITS`, `MIN_PREFIX`, `MAX_PREFIX`, `ALLOW_IDN`, `ALLOW_RELATIVE`, `SCHEMES`,
  `ALLOW_FRAGMENT`.
- **Here:** the same option names and the same constants as strings: each the option's name in
  upper snake case, and `ZERO_HOST_BITS` the rule every network parser holds a network to, which
  no option sets.
- **The cases:** an option is `allow_dot_atom_domain`, `allow_internationalized`, `allow_idn`,
  `min_prefix`, `allow_relative` and so on, and a constraint is the name of the option the value
  read breaks, or the rule `zero_host_bits`. The reader compares a port's constraint with the
  case's as either casing of one name, so the hub test holds no map of its own.
- **Why:** the owner's ruling: a constraint is named as its option.
- **Needs:** none.

## A mailbox parser has no `violation`, and no judge of its options

- **Java:** `MailboxParser` has no constraint exception: its two options widen what is read.
- **Here:** `MailboxParser` is `parse`, `tryParse`, `isValid`, `refusal` and `options`, with no
  `violation(value)`, and there is no `mailboxOptionViolations`: an option is a boolean, and one
  that is not is a `TypeError`, as for the host-name and reference parsers.
- **Why:** the family's parser has `violation(value)` for the options that refuse a value of the
  form; here none can. The README says the same: the two options "break no constraint".
- **Needs:** confirm, or ask for a `violation` that always answers `undefined` for the sake of
  one shape.

## A network held to zero host bits is the configured parser, and a plain read judges none

- **Java:** `CidrInet4Network.parse` keeps host bits; a parser built by
  `CidrInet4Network.parser()` refuses them with `ZERO_HOST_BITS` before any option, and
  `CidrNetworkParser.IPV4` and `IPV6` are the ones of no option.
- **Here:** the same: `parseIpv4Network` judges no host bits, and `ipv4NetworkParser(options)`
  holds every network to the rule, with `ipv4NetworkParser()` the one of no option.
- **The cases:** `cidr4` and `cidr6` are the plain reads; `cidr4-network` and `cidr6-network`
  are the parser's, whose constraints are its four options and the rule `zero_host_bits`. The
  hub test asks a `-network` case with no options of `ipv4NetworkParser({})` and of
  `ipv4NetworkParser()`, there being no plain function of that format.
- **Why:** the hub's merged contract: zero host bits is the network parser's rule, not an
  option.
- **Needs:** none.

## An option list is the set it holds

- **Java:** a builder's `within` is unset until given, and an empty one is refused by `build()`;
  an empty `schemes` likewise. An empty `excluding` is read as written.
- **Here:** the same. An empty `within` of any of the four address and network parsers, and an
  empty `schemes` of either reference parser, makes no parser: the option-violation functions
  name it and the factory throws a `RangeError` with it. An unset `within` or `schemes` admits
  every value; an empty `excluding` excludes nothing. A resolved `within` or `schemes` is `[]`
  where it was unset, so `[]` in `options` means unset, no parser holding an empty one.
- **TSON:** the same reading, by Part 2 §5.5. `within` is optional in the schema model of
  `!ipv4`, `!ipv6`, `!cidr4` and `!cidr6`, and an empty one is a resolver error at schema load
  ("'within' is empty, so the body admits no value"), as an empty `schemes` on `!uri` and `!iri`
  already was. The corpus states it (`class2/schema/invalid/an-empty-within-list-on-*`).
- **The cases:** `address-options`, `cidr-options` and `reference-options` refuse the options of
  an empty `within` and an empty `schemes`, and read an empty `excluding` as written.
- **Why:** the owner's ruling.
- **Needs:** none.

## Punycode is a format

- **Java:** `Idna.decodePunycode(text)` and `Idna.encodePunycode(text)`, each an `Optional`;
  `Punycode` is package-private and states no reason.
- **Here:** `decodePunycode(text)` and `encodePunycode(text)`, each `undefined` where it refuses,
  and beside them `parsePunycode(text)`, which throws a `PunycodeSyntaxError` with `reason` and
  `index`, and `punycodeRefusal(text)`, the same refusal as frozen data. The reasons are the
  README's: `NOT_BASIC`, `DIGIT`, `TRUNCATED`, `OVERFLOW` and `CODE_POINT`. `encodePunycode`
  answers `undefined` where section 6.3's delta passes 2^31 - 1, the writer's `OVERFLOW`.
- **The cases:** `punycode` and `rfc3492`, read and written. The writer's refusal is asked by
  `punycode.maxint.2`, which the README marks with the capability `OVERFLOW`; this port answers
  it and declares nothing.
- **Why:** the owner's ruling. A reason and an index are what the cases hold, and the hub's
  `docs/surface.md` lists only the reads that answer nothing, its row "Read Punycode, raising a
  refusal" empty in both ports.
- **Needs:** the hub's `docs/surface.md` to name `parsePunycode`, `punycodeRefusal` and
  `PunycodeSyntaxError`, or to say they are not the contract.

## What the cases do not ask

Each of these is part of the surface of both ports and no case states an answer for it, so the
ports are held to each other here only by their own tests:

- a text in `within` or `excluding` that is no network. Here the hub test would fail to make the
  option; the factory itself takes networks, not texts;
- the functions over one label, `idnaProperty`, `idnaPermitted`, `idnaCharacterViolation` and
  `idnaBidiViolation`, which are asked only through a host name;
- the network algebra, `networkContains`, `networkOverlaps`, `networkHalves`, other than through
  `within` and `excluding`;
- `isUcschar`, other than through an IRI reference.

**Needs:** decide which of these are formats of the hub.

## Where the cases read as the Java module's

Nothing here fails; these are the places a second implementer has to read the Java to pass, or
where the suite's confidence rests on it.

- **The reasons and indexes are one scan's.** The README says so: "the reason and the index are
  the scans', by the rules above; no RFC names them." The rules are an order of judging: an EUI's
  "each character up to the form's length is judged from the left, then the length"; in an IPv6
  address "a dotted quad's first dec-octet is read as a group until its `.`, so every refusal of
  that dec-octet ... is at the `.`"; a host name's "the whole text is judged first, then each
  label from the left, then the name", with a U-label's checks "in the order listed". A port that
  parses another way (a split on `.`, a regular expression, a length check first) gets every
  verdict right and many indexes wrong. This port passes because its scans follow the Java's.
- **`module-tables` is the Java's own tests**, 53 cases: "the texts the Java module's own tests
  state answers for".
- **The suite is confirmed against one port.** "Passes the Java module on the JDK's Unicode
  16.0", and of disputes "the Java module answers every case as stated".
- **A `LAST_LABEL_DIGIT` is General_Category Nd and a leading mark General_Category M**, of
  whichever Unicode version the port's host has: stated by property, not by version.
- **`within` of the other family.** A case that refuses its options lists an IPv6 network for an
  IPv4 parser. Both ports type the factory by family and refuse the other at run time, so each
  reader defeats its own compiler to ask the case: the Java's by a raw type, this one by a type
  assertion. The README makes it the hub's own capability, `other_family_network` (14 cases),
  which a port whose types make the other family unwritable declares; the hub test passes its
  marker to the reader and this port declares nothing.
- **Not biased, though it looks it:** `min_prefix` of 9007199254740991
  (`cidr-options.cidr4.refused.6`, `cidr-options.cidr6.refused.6`) is the format's largest
  integer, not a JVM `int`'s edge; the Java's reader clamps it to an `int` and this one passes
  it as it is.

## There is no conversion to the host's `URL`

- **Java:** `Iri.toJavaUri()`, `tryToJavaUri()`, `fromJavaUri(uri, grammar)`,
  `tryFromJavaUri`, with `JavaUriConversionException` and `IriConversionException`.
- **Here:** none.
- **Why:** `URL` is the WHATWG parser: it accepts only absolute references, lower-cases and
  IDNA-maps the host (UTS #46, not IDNA2008), resolves dot segments and rewrites the path, so the
  round trip is not the identity and a relative reference has no `URL` at all. The port's rules say not
  to port JDK conversions.
- **Needs:** none: recorded as a difference. A `toUrl(iri)` could be added for absolute
  references if a caller wants one.

## IDNA is judged by one Unicode version, and NFC by a host at least that new

- **Java:** `IdnaDerivation` derives RFC 5892's property from the JVM's `Character` data, so the
  answer is of the runtime's Unicode version; `HostName` says "which is not assigned in Unicode
  %s, this processor's version".
- **Here:** every property a host name's verdict reads but NFC is of `IDNA_UNICODE_VERSION`,
  16.0: the derived property, the general categories `LAST_LABEL_DIGIT`,
  `LEADING_COMBINING_MARK` and a capital's wording read, and the five scripts RFC 5892 Appendix
  A's rules name (Greek, Hebrew, Hiragana, Katakana, Han) are `idna-tables.ts`'s, and
  `Bidi_Class` is `bidi-tables.ts`'s. A U-label is asked first whether 16.0 assigns each of its
  code points, before NFC or anything the host answers, and the first it does not is
  `CHARACTER_NOT_PERMITTED` at that code point ("which is not assigned in Unicode 16.0, the
  version a host name is judged by"). NFC is the host's, so a label beyond ASCII is not judged on
  a host whose Unicode data is older than 16.0: every read of one, `tryParseHostName` and
  `isValidHostName` among them, throws an `Error` saying so. The host's version is
  `@ltr8/unicode-identifier`'s `hostUnicodeVersion()`, asked once, at the first such label.
- **An older host is not supported**, by the owner's ruling: the library cannot know every
  behaviour of an earlier host, so the throw stands, `tryParse...` and `isValid...` included,
  and the README states the runtimes supported, those of Unicode 16.0: Node 24, Chrome or Edge
  143 (ICU 77), Firefox 134 (ICU 76), and Safari on macOS 15.4 or iOS 18.4, whose data is the
  system's. The module's TSDoc says so, and each `tryParse...` and `isValid...` reading a host
  name throws nothing on a supported runtime.
- **Not of 16.0:** the joining type and the virama class the rules for ZWNJ and ZWJ read are
  `@ltr8/unicode-identifier`'s tables, of Unicode 18.0, read only for a code point the host
  assigns, the joining type's Transparent default read from the host's General_Category. A code
  point reaching them is assigned in 16.0 and the host is at least 16.0, so a later host can
  differ only where a later version changed one of them for an assigned character.
- **Why:** the owner's ruling. ECMAScript has no property escape for `Bidi_Class` or the joining
  type, and RFC 5892's property needs data no host answers directly, so a verdict that must be
  the same on every host is the tables'. NFC is left to the host because a table of it would be
  the normalization data itself, which the host carries.
- **The cases:** the README states a floor of 6.0 and a ceiling of 15.1 between which every answer
  is the same, and that unassigned is asked only of U+0378 and U+2FFFD
  (`host-name-idna.u0378.1` to `.3`, `host-name-idna.u2fffd.1` to `.3`,
  `module-tables.host-name.20`). All 3,721 pass on the 16.0 tables and a Unicode 16.0 host. Not
  run: a host of a later version.
- **Needs:** whether the joining type and the virama class should also be columns of the 16.0
  table; the ruling named the scripts, `Nd` and the marks, and this port's `Nd` and marks were
  already the table's classes.

## A capital letter in a label is told by the Uppercase class, not by lower-casing

- **Java:** `HostName` words a DISALLOWED character as a capital when
  `Character.toString(cp).toLowerCase(Locale.ROOT)` differs from it.
- **Here:** by the table's record of the character's class. Only the message's wording depends
  on it; the verdict and the index do not.
- **Why:** the table already holds the class and no host call is needed.
- **Needs:** none: recorded as a difference.

## An index is a UTF-16 index, and a refusal that names no place has none

- **Java:** every `index()` is a `char` index into the text, and `-1` where the reason names no
  place: `NAME_TOO_LONG` of a host name, `LOCAL_PART_TOO_LONG` and `DOMAIN_TOO_LONG` of a
  mailbox, and `Idna.Violation`'s `index` and `codePoint` for rule 4 of RFC 5893 and its rule 1
  on an empty label.
- **Here:** a string index, what `String.prototype.charAt` takes, and **absent** where the Java
  has `-1`: `HostSyntaxError.index`, `MailboxSyntaxError.index`, `IdnaViolation.index` and
  `IdnaViolation.codePoint` are optional, and the object has no such property (`'index' in
error` is false). **Before:** `-1` in each of those places but the mailbox's, which had no such
  reason. `idnaCharacterViolation` returns an `IdnaCharacterViolation`, whose two are always
  present.
- **Why:** the family's rule, `src/bytes` being its model, and the cases': "`index` is absent
  exactly where this README says the reason names no position". The hub counts an index in code
  points; the library's stays in UTF-16 units and the hub test restates it before comparing. No
  network atom surfaces a library index, so no TSON diagnostic changed.
- **Needs:** none here. The Java's `-1` is its own spelling of the same answer.

## A refusal is answered as data, with no exception made

- **Java:** a read takes the caller's two functions, one for the value and one for the refusal
  (`Inet4AddressRefusal<T>`, `Inet6AddressRefusal<T>`, `CidrInet4NetworkRefusal<T>`,
  `CidrInet6NetworkRefusal<T>`, `MacAddressRefusal<T>`, `HostRefusal<T>`, `HostNameRefusal<T>`,
  `IriRefusal<T>`, `MailboxRefusal<T>`), per call or bound once in a reader. The refusal
  function is handed `syntax(text, from, to, reason, index)`, or, of a configured parser,
  `constraint(text, from, to, constraint, ...)` with the value's bits, and answers the read's
  result, so a refused read makes no exception. It is handed no detail, IDNA violation or cause.
- **Here:** a function beside each `parse...`, with its argument: `ipv4AddressRefusal`,
  `ipv6AddressRefusal`, `ipv4NetworkRefusal`, `ipv6NetworkRefusal`, `eui48Refusal`,
  `eui64Refusal`, `hostNameRefusal`, `hostRefusal`, `uriRefusal`, `iriRefusal` and
  `mailboxRefusal`; and `refusal(text)` on every configured parser. What is no text is a
  `TypeError`, as of `parse...`. A `parse...` and its refusal come from the one scan, and a
  host's, a reference's and a mailbox's error is made from the refusal, so the two cannot
  disagree. The caller's two functions and the reader bound to them are not ported. A refusal
  function answers `undefined` where the read would return a value, and otherwise frozen plain
  data holding every field the error states and no message:
  - a syntax refusal, `reason` and `index`, the `index` absent where the reason names no place
    (`InternetAddressSyntaxRefusal`, `CidrSyntaxRefusal`, `MacAddressSyntaxRefusal`,
    `HostSyntaxRefusal`, `IriSyntaxRefusal`, `MailboxSyntaxRefusal`). A host's and a
    reference's also hold `text` and `detail`, a host's its `idnaViolation`, frozen; a
    network's and a mailbox's hold as `cause` the address's and the domain's own refusal, which
    is that data and no error;
  - from a parser, where the text is of the form and is refused, a constraint refusal,
    `constraint` and the value the text names (`InternetAddressConstraintRefusal` with
    `address`, `CidrConstraintRefusal` with `network`, `HostNameConstraintRefusal` with
    `hostName`, `IriConstraintRefusal` with `iri`). A parser's answer is the union of the two
    (`InternetAddressRefusal`, `CidrRefusal`, `HostNameRefusal`, `IriRefusal`), told apart by
    `'reason' in refusal`; a mailbox parser's is a `MailboxSyntaxRefusal` alone, its options
    refusing no mailbox.
- **TSON:** `!hostname`, `!host`, `!uri`, `!iri`, `!cidr4` and `!cidr6` ask `tryParse...` and,
  only where it answers `undefined`, the refusal, and build their one error from that data: no
  error of the library is made or caught. No message or code changed. `!ipv4`, `!ipv6`, `!mac`
  and `!email` state nothing of a library refusal and are as they were.
- **The cases:** the hub test asks every case that states a text of the parser's `refusal`, and
  of the format's refusal function where the case names no option, and holds the reason and
  index, or the constraint, to the case's `refused`: nothing where the case accepts.
- **Why:** the owner's ruling for the seven libraries, `src/bytes` its model. What the Java's
  functions give a caller is the reason and the place without a throw, and a JavaScript caller
  has it as a value.
- **Needs:** none for the shape. Confirm that a host's and a reference's refusal hold `text`,
  and a constraint refusal the value, as their errors do: the Java's functions are handed the
  text and the value's bits.

## Ranges, ready-made parsers and bound readers are not ported

- **Java:** every read has a `(CharSequence text, int from, int to)` overload, and one of a
  `byte[]` of UTF-8 through a caller's value and refusal functions, with a reader bound to both;
  `InternetAddressParser.IPV4`/`IPV6`, `CidrNetworkParser.IPV4`/`IPV6`, `HostNameParser.ANY`,
  `IriReferenceParser.URI_REFERENCE`/`IRI_REFERENCE` and `MailboxParser.SMTP` are constants;
  addresses, networks and EUIs are written into a caller's buffer; the tests assert no allocation
  on a refused read.
- **Here:** a read takes a string and a value is its text. A parser with no options is
  `ipv4AddressParser()`, `ipv4NetworkParser()`, `hostNameParser()`, `uriParser()`,
  `iriParser()`, `mailboxParser()`.
- **Why:** the port's rules. A JavaScript caller slices.
- **Needs:** none: recorded as a difference.

## Option violations are listed as well as thrown

- **Java:** a builder's `build()` throws `IllegalArgumentException` at the first bad option.
- **Here:** `ipv4AddressOptionViolations`, `ipv6AddressOptionViolations`,
  `ipv4NetworkOptionViolations`, `ipv6NetworkOptionViolations`, `uriOptionViolations` and
  `iriOptionViolations` return every violation, in the order the Java checks them, and the
  factory throws a `RangeError` with the first. Each is the seven libraries' one shape,
  `OptionViolation<Option>`: `EMPTY` for an empty `within` or `schemes`; `OUT_OF_RANGE` for a
  `minPrefix` or `maxPrefix` outside the family's prefix lengths, and for a `within` or
  `excluding` entry of the other family, with its `index`; `CONFLICT` for `minPrefix` above
  `maxPrefix`, with `other`. A reference's one violation is an empty `schemes`. The host-name and mailbox parsers have no option that can be wrong in value, only
  in type (`TypeError`).
- **Why:** the port's idiom for a configured parser. The hub test asks a reference case that
  refuses its options of `uriOptionViolations` or `iriOptionViolations` and of the factory.
- **Needs:** the hub's `docs/surface.md` has no row "What is wrong with the options" for the
  references; confirm `uriOptionViolations` and `iriOptionViolations` as its TypeScript
  entries.

## A refusal's message quotes the text safely, and the Java's wording is a field

- **Java:** `HostSyntaxException` and `IriSyntaxException` build their message as the quoted
  text followed by the detail, raw.
- **Here:** every message is `not <a thing>: <words> at index N in "<text>"`, the text cut to 40
  UTF-16 units with every character outside printable ASCII written `\uXXXX`. `HostSyntaxError`
  and `IriSyntaxError` also carry `detail`, the Java's sentence unescaped, and `text`.
- **Why:** the port's rules require a message safe to log. TSON's diagnostics are built from `detail`,
  which is why TSON's messages did not change.
- **Needs:** decide whether `detail` and `text` are part of the contract for both ports. They are
  the only fields here the Java's exceptions do not have.

## A percent-encoding in a port is refused by `!uri` and `!iri`

- **Java:** `IriGrammar` refuses it, reason `PORT`; RFC 3986: `port = *DIGIT`.
- **Here:** the same, and `http://a:%0b/` and `//:%80` are parse errors in TSON, held by
  `atom-uri.test.ts`.
- **Why:** the cases state it: `uri-characters.port.6`, `s://h:1%/p?q#f`, is `PORT` at the `%`,
  and the README's table gives `PORT` "a port holding other than digits" and sets `%` apart from
  `CHARACTER` alone.
- **Needs:** none: settled by the cases.

## A host name's suggested spelling is its lower-case NFC form

- **Java:** `HostName.suggestion`: `Unicode.nfc(text.toLowerCase(Locale.ROOT))`, offered only
  when that form is itself a host name.
- **Here:** the same. **Before:** TSON suggested `nfc(nfkcCasefold(text))`, so `ẞ.example` got
  "write 'ss.example'" and a full-width `ａ.example` got "write 'a.example'". **After:**
  "write 'ß.example'" for the first and no suggestion for the second, nor for a name whose only
  fault is a joiner. The verdict is unchanged; only the message's last clause differs.
- **Why:** the library's answer, the same as the Java's. NFKC case folding is a mapping IDNA2008
  leaves to the application (RFC 5895) and suggests a different name than was written.
- **Needs:** none: recorded as a change, held by `atom-hostname.test.ts`.

## A label's form is judged before its length

- **Java:** `HostName.judge` checks an ASCII label's form (LDH, hyphens, `xn--`) before the
  63-octet limit.
- **Here:** the same. **Before:** TSON judged the length first, so a 64-character `xn--` label
  or a long label holding `/` was reported as too long. **After:** it is reported for its form.
  Still an error of the same category either way.
- **Why:** the library's order, the same as the Java's.
- **Needs:** none: recorded as a change, held by `atom-hostname.test.ts`.

## The unassigned-character message names the version

- **Java:** "which is not assigned in Unicode %s, this processor's version".
- **Here:** "which is not assigned in Unicode 16.0, the version a host name is judged by", asked
  before NFC (above).
- **Why:** the version is the table's, so the Java's "this processor's version" would be false
  on a host of another version.
- **Needs:** none beyond the decision on the Unicode arrangement above.

## An over-long prefix on a malformed address is still a parse error in TSON

- **Java:** `AddressGrammar` judges the prefix length before the address, so `999.0.0.0/33` is
  `PREFIX_ABOVE_WIDTH`.
- **Here:** the library answers as the Java. TSON keeps its own answer by a step in
  `cidrParsing.readNetworkText`: `PREFIX_ABOVE_WIDTH` is a validation error ("has prefix length
  N, outside the family range 0-32") only when the address before the slash is one; otherwise it
  is the parse error it was. `atom-cidr4.test.ts` holds both.
- **Why:** TSON's category for a token that is no network at all must not change.
- **Needs:** none: kept by a step of TSON's own.

## TSON's network atoms write the library's forms, and keep their own order of checks

- **Java:** the library writes IPv6 in RFC 5952's form and has one order for a configured
  reference parser: relative, scheme, fragment. The Java TSON's `!ipv6` writes
  `InternetAddress.text(value)`, that form.
- **Here:** `!ipv6` writes RFC 5952's form through `ipv6AddressFromBytes`, as `!host` writes an
  IPv6 literal; `!cidr6` writes its network's address in that form and `!cidr4` its dotted
  quad, so a network has one written text however it was spelt, and the host value `Cidr` holds
  the octets and the prefix length alone. **Before:** `!ipv6` wrote eight uncompressed groups and
  `!cidr4`/`!cidr6` the address as authored. Kept as TSON's: `!mac` writes lower-case colon form;
  `!uri`/`!iri` check relative, then length, then schemes, then fragment, with TSON's own
  messages.
- **The cases:** the library's form is RFC 5952 section 4's with a dotted quad under
  `::ffff:0:0/96` alone (`ipv6`, `ipv6-written`, `choice-ipv6-mixed`). The corpus states it of
  `!cidr6` (`class1/vocabulary/valid/cidr6-uncompressed-written-in-rfc-5952-form`).
- **Why:** the owner's ruling.
- **Needs:** none.

## The atoms do not use the configured parsers, and their network containment is the library's

- **Java:** `InternetAddressParser` and `CidrNetworkParser` hold `within`/`excluding`.
- **Here:** the atoms call the plain `parse...` functions and apply their constraints
  themselves, over the library's algebra: `cidrParsing.ts` reads each `within`/`excluding` entry
  once into an `Ipv4Network` or `Ipv6Network`, `checkNetworkAdmitted` asks `networkContains` of
  an address and `networkOverlaps` of a network, and `admitsSomeValue` and `whyNoValue` walk
  `networkHalves` from each `within` network, or from `ALL_IPV4_NETWORK`/`ALL_IPV6_NETWORK` where
  it is absent.
- **Why:** an atom's constraints may be incoherent and are reported by the compiler, where a
  factory would throw, and the compiler names the cause §5.5 asks for.
- **Needs:** none.

## Atom modules lost and gained exports

- **Java:** not applicable.
- **Here:** removed, as code the library replaces: `tryParsePrefixLength`, `NetworkRead`,
  `NetworkBlock`, `parseNetworkBlock`, `addressBlock`, `networkBlock`, `isSubnetOf` and
  `overlaps` (`cidrParsing.ts`), `formatIpv6` (`ipv6.ts`), and `UriGrammar`, `isIprivateCode`
  and `tryParseUri` (`uriGrammar.ts`, which is now only `isUcscharCode` and `UriShape`); and
  `Cidr.addressText` from the host value. Added: `readNetworkText` and `parseNetwork`
  (`cidrParsing.ts`), `hostnameValue` (`hostName.ts`). `parseNetworkList`, `checkNetworkAdmitted`,
  `admitsSomeValue`, `whyNoValue` and `validateNetwork` take the library's networks, and
  `compiler/atomChecks.ts` and `atom-network-coverage.test.ts` with them.
- **Why:** the port's rules ask that replaced code be deleted.
- **Needs:** none unless `atom/network/index.ts` should re-export differently.

## The IDNA 12.0 comparison needs the pinned reference

- **Java:** `ltr8-unicode`'s test resource `idna-tables-12.0.0-properties.csv`.
- **Here:** `test/internet/idna.test.ts` reads it from `.references/ltr8-io-tson-java` and skips
  when it is absent, as the test it replaces did.
- **Why:** the file is IANA's registry at 12.0, the last it published; copying it into the
  repository was not in my area.
- **Needs:** decide whether the fixture is vendored when the library leaves this repository.

## Integration

- `scripts/gen-idna-tables.mjs`, `scripts/gen-bidi-tables.mjs` and
  `scripts/check-unicode-tables.mjs` write and read `src/internet/`.
- `test/net-idna.test.ts` is replaced by `test/internet/idna.test.ts`.
- `atom/network/index.ts` was not edited.
