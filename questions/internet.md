# internet: the questions, and what this port calls them

The library is `packages/tson/src/internet/`, the TypeScript counterpart of `io.ltr8.internet`
(`ltr8-internet` in `ltr8-io-tson-java`). Its one door is `index.ts`; it imports
`@ltr8/unicode-identifier` and nothing else. The Java names below are those of its sources at
the checkout in `/Users/david/github/ltr8-io-tson-java`.

A value here is a string under a branded type, the canonical text of what it names, so two are
the same value exactly when they are `===`. An EUI is its octets.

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
| A refusal of a text                  | `InternetAddressSyntaxException`, `MacAddressSyntaxException`: `reason`, `index` | `InternetAddressSyntaxError`, `MacAddressSyntaxError`: `reason`, `index`                           |
| A refusal of an address by an option | `InternetAddressConstraintException`: `constraint` (`WITHIN`, `EXCLUDING`)       | `InternetAddressConstraintError`: `constraint`, `address`                                          |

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

## Host names and hosts

| Question                                   | Java                                                            | TypeScript                                                              |
| ------------------------------------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A host name                                | `HostName`                                                      | `HostName`: its lower-case text, U-labels as written                    |
| A host name from its text                  | `HostName.parse`, `tryParse`, `isValid`                         | `parseHostName`, `tryParseHostName`, `isValidHostName`                  |
| Its text with U-labels, with A-labels      | `unicode()` and `text()`, `ascii()`                             | the value itself, `hostNameAscii(name)`                                 |
| Whether it holds a label that is not ASCII | `isIdn()`                                                       | `isIdnHostName(name)`                                                   |
| A host name narrowed by options            | `HostName.parser()` → builder: `allowIdn`; `HostNameParser.ANY` | `hostNameParser({ allowIdn? })`                                         |
| A host: a name or an address               | `Host`, sealed: `HostName`, `Host.Address`                      | `Host`, the union of `HostName`, `Ipv4Address` and `Ipv6Address`        |
| A host from its text                       | `Host.parse`, `tryParse`, `isValid`                             | `parseHost`, `tryParseHost`, `isValidHost`                              |
| Which of the three a host is               | a pattern match on the sealed type                              | `hostKind(host)` → `HOST_NAME`, `IPV4`, `IPV6`                          |
| A refusal of a text                        | `HostSyntaxException`: `reason`, `index`, the IDNA violation    | `HostSyntaxError`: `reason`, `index`, `idnaViolation`, `detail`, `text` |
| A refusal of a name by an option           | `HostNameConstraintException`: `constraint` (`IDN`)             | `HostNameConstraintError`: `constraint`, `hostName`                     |

## IDNA2008 over one label

| Question                                             | Java                                           | TypeScript                                                     |
| ---------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| RFC 5892's derived property of a code point          | `Idna.property(codePoint)` → `Idna.Property`   | `idnaProperty(codePoint)` → one of five strings                |
| Whether the character at an index is permitted       | `Idna.permitted(label, index)`                 | `idnaPermitted(label, index)`                                  |
| The first character a label may not hold             | `Idna.characterViolation(label)` → `Violation` | `idnaCharacterViolation(label)` → `{ rule, index, codePoint }` |
| Whether RFC 5893's rule applies, and what it refuses | `Idna.hasRightToLeft`, `Idna.bidiViolation`    | `idnaHasRightToLeft`, `idnaBidiViolation`                      |
| Punycode, RFC 3492                                   | `Idna.encodePunycode`, `Idna.decodePunycode`   | `encodePunycode`, `decodePunycode`                             |
| The Unicode version the answers are of               | the runtime's, `Character` data                | `IDNA_UNICODE_VERSION`, the tables'                            |

## References and mailboxes

| Question                                     | Java                                                                                        | TypeScript                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A reference                                  | `Iri`, a record of its text, grammar and components                                         | `Iri`, and `Uri`, an `Iri` of RFC 3986's grammar: the text as written            |
| A reference from its text                    | `Iri.parse(text, Grammar.URI \| IRI)`, `tryParse`, `isValid`                                | `parseUri`, `tryParseUri`, `isValidUri`, `parseIri`, `tryParseIri`, `isValidIri` |
| Its components                               | `scheme()`, `authority()`, `path()`, `query()`, `fragment()`; `Authority`, `Iri.Host`       | `iriComponents(iri)` → a frozen `IriComponents`                                  |
| Whether it has no scheme                     | `isRelative()`                                                                              | `isRelativeIri(iri)`                                                             |
| Whether a code point is RFC 3987's `ucschar` | `Iri.isUcschar(codePoint)`                                                                  | `isUcschar(codePoint)`                                                           |
| A reference narrowed by options              | `Iri.uriParser()`, `Iri.iriParser()` → builder: `schemes`, `allowRelative`, `allowFragment` | `uriParser({ schemes?, allowRelative?, allowFragment? })`, `iriParser(...)`      |
| A reference as the platform's type           | `toJavaUri()`, `tryToJavaUri()`, `fromJavaUri`, `tryFromJavaUri`                            | none                                                                             |
| A refusal of a text                          | `IriSyntaxException`: `reason`, `index`                                                     | `IriSyntaxError`: `reason`, `index`, `detail`, `text`                            |
| A refusal of a reference by an option        | `IriConstraintException`: `constraint` (`RELATIVE`, `SCHEME`, `FRAGMENT`)                   | `IriConstraintError`: `constraint`, `iri`                                        |
| A mailbox                                    | `Mailbox`, a record of local part and domain                                                | `Mailbox`: the text as written                                                   |
| A mailbox from its text                      | `Mailbox.parse`, `tryParse`, `isValid`                                                      | `parseMailbox`, `tryParseMailbox`, `isValidMailbox`                              |
| Its local part, its domain                   | `localPart()`, `domain()`                                                                   | `mailboxLocalPart(m)`, `mailboxDomain(m)`                                        |
| A refusal of a text                          | `MailboxSyntaxException`: `reason`, `index`                                                 | `MailboxSyntaxError`: `reason`, `index`                                          |

A configured parser is a frozen object of `parse`, `tryParse`, `isValid`, `violation(value)` and
`options`; a reference's also states its `grammar`. Every reason and constraint is the Java
constant's name as a string.

## What is not done

- No conversion to or from the host's `URL` (see below). `JavaUriConversionException` and
  `IriConversionException` have no counterpart.
- No `(text, from, to)` reading of a range, by the brief.
- The network atoms' `within` and `excluding` checks, and the check that a constraint admits some
  value, still run on TSON's own `bigint` `NetworkBlock` in `atom/network/cidrParsing.ts`, not on
  the library's `networkContains`, `networkOverlaps` and `networkHalves` (see below).
- The Bidi table is not regenerated or checked against its source here: `check:unicode` holds
  only its recorded version, as before. `idna-tables.ts` was regenerated by `check:unicode` on
  this host, Unicode 16.0, and only its header comment changed.
- Run on one host only, Node 24.3.0 with Unicode 16.0. No test was run on a later Unicode
  version.
- `eslint.config.js`, `CLAUDE.md` and `STATUS.md` still name `src/net` (see Integration).

## Is a value its canonical text, or an object?

- **Java:** `Inet4Address`/`Inet6Address` from the JDK; records `CidrInet4Network`,
  `CidrInet6Network`, `HostName`, `Iri`, `Mailbox`; `byte[]` for an EUI.
- **Here:** a branded string for each: an IPv4 address in dotted decimal, an IPv6 address in RFC
  5952's form, a network as `prefix/length` with its host bits as written, a host name in lower
  case with U-labels kept, a reference and a mailbox as written. An EUI is a fresh `Uint8Array`.
  Components are computed on request (`iriComponents`, `networkPrefix`, `mailboxDomain`).
- **Why:** the brief asks for host built-ins or frozen plain data, never a class, and JavaScript
  has no address or URI type that keeps the text. Text gives `===` equality, `Map` keys and JSON
  for free; the cost is that a component is read by parsing the value again. A network's text
  keeps the host bits, as the Java record does, so `10.1.2.3/8` and `10.0.0.0/8` are two values.
- **Needs:** confirm text values, or ask for frozen records with a `text` field.

## An EUI is read and not written

- **Java:** `MacAddress` reads to `byte[]` and has no writer.
- **Here:** the same; `parseEui48` and `parseEui64` return octets and there is no `...FromBytes`.
  TSON's `!mac` writes its own lower-case colon form in `atom/network/mac.ts`.
- **Why:** RFC 9542 section 1.1 separates octets by a hyphen; both ports also read `:` in its
  place, and digits of either case. A writer would have to choose a separator and a case.
- **Needs:** decide whether the library writes an EUI, and in which case, for both ports.

## There is no conversion to the host's `URL`

- **Java:** `Iri.toJavaUri()`, `tryToJavaUri()`, `fromJavaUri(uri, grammar)`,
  `tryFromJavaUri`, with `JavaUriConversionException` and `IriConversionException`.
- **Here:** none.
- **Why:** `URL` is the WHATWG parser: it accepts only absolute references, lower-cases and
  IDNA-maps the host (UTS #46, not IDNA2008), resolves dot segments and rewrites the path, so the
  round trip is not the identity and a relative reference has no `URL` at all. The brief says not
  to port JDK conversions.
- **Needs:** none: recorded as a difference. A `toUrl(iri)` could be added for absolute
  references if a caller wants one.

## IDNA is judged at the tables' Unicode version, not the host's

- **Java:** `IdnaDerivation` derives RFC 5892's property from the JVM's `Character` data, so the
  answer is of the runtime's Unicode version; `HostName` says "which is not assigned in Unicode
  %s, this processor's version".
- **Here:** the derived property and `Bidi_Class` are the checked-in tables `idna-tables.ts` and
  `bidi-tables.ts`, both of Unicode 16.0, exported as `IDNA_UNICODE_VERSION`. A host name is
  judged the same on every host. The message says "which is not assigned in Unicode 16.0, the
  version a host name is judged by". Three things are not of that version but the host's, through
  `@ltr8/unicode-identifier`: NFC, and the script, joining type and virama that RFC 5892
  Appendix A's contextual rules read.
- **Why:** the repository's arrangement, which the brief keeps: ECMAScript has no property escape
  for `Bidi_Class`, and RFC 5892's property needs data no host answers directly. The two ports
  therefore agree only where their Unicode versions do. A host name with a character assigned
  after 16.0 is refused here and accepted by a newer JVM.
- **Needs:** decide whether the library should follow the host (as `@ltr8/unicode-identifier`
  does) or stay pinned; and if pinned, whether NFC and the contextual rules' properties being
  the host's is acceptable.

## A capital letter in a label is told by the Uppercase class, not by lower-casing

- **Java:** `HostName` words a DISALLOWED character as a capital when
  `Character.toString(cp).toLowerCase(Locale.ROOT)` differs from it.
- **Here:** by the table's record of the character's class. Only the message's wording depends
  on it; the verdict and the index do not.
- **Why:** the table already holds the class and no host call is needed.
- **Needs:** none: recorded as a difference.

## An index is a UTF-16 index

- **Java:** every `index()` is a `char` index into the text.
- **Here:** the same number: a string index, what `String.prototype.charAt` takes.
  `IdnaViolation.index` likewise, with `codePoint` beside it.
- **Why:** parity with the Java, and it is what a caller slices with. TSON reports positions in
  code points elsewhere; no network atom surfaces a library index today, so nothing converts.
- **Needs:** none unless TSON starts to report these indices.

## Ranges, ready-made parsers and bound readers are not ported

- **Java:** every read has a `(CharSequence text, int from, int to)` overload;
  `CidrNetworkParser.IPV4`/`IPV6`, `HostNameParser.ANY`, `IriReferenceParser.URI_REFERENCE`/
  `IRI_REFERENCE` are constants; the tests assert no allocation on a refused read.
- **Here:** a read takes a string. A parser with no options is `ipv4NetworkParser()`,
  `hostNameParser()`, `uriParser()`, `iriParser()`.
- **Why:** the brief. A JavaScript caller slices.
- **Needs:** none: recorded as a difference.

## Option violations are listed as well as thrown

- **Java:** a builder's `build()` throws `IllegalArgumentException` at the first bad option.
- **Here:** `ipv4AddressOptionViolations`, `ipv6AddressOptionViolations`,
  `ipv4NetworkOptionViolations` and `ipv6NetworkOptionViolations` return every violation, in the
  order the Java checks them, and the factory throws a `RangeError` with the first. The host-name
  and reference parsers have no option that can be wrong in value, only in type (`TypeError`).
- **Why:** the brief's idiom for a configured parser.
- **Needs:** confirm the Java gains the same list, or that it stays a TypeScript addition.

## A refusal's message quotes the text safely, and the Java's wording is a field

- **Java:** `HostSyntaxException` and `IriSyntaxException` build their message as the quoted
  text followed by the detail, raw.
- **Here:** every message is `not <a thing>: <words> at index N in "<text>"`, the text cut to 40
  UTF-16 units with every character outside printable ASCII written `\uXXXX`. `HostSyntaxError`
  and `IriSyntaxError` also carry `detail`, the Java's sentence unescaped, and `text`.
- **Why:** the brief requires a message safe to log. TSON's diagnostics are built from `detail`,
  which is why TSON's messages did not change.
- **Needs:** decide whether `detail` and `text` are part of the contract for both ports. They are
  the only fields here the Java's exceptions do not have.

## A percent-encoding in a port is now refused by `!uri` and `!iri`

- **Java:** `IriGrammar` refuses it, reason `PORT`; RFC 3986: `port = *DIGIT`.
- **Here:** refused. **Before:** `http://a:%0b/` and `//:%80` were accepted by TSON's own
  grammar. **After:** a parse error.
- **Why:** the old grammar was wrong and the library replaces it. `atom-uri.test.ts` holds it.
- **Needs:** none: a bug fixed; say so if a changelog entry is wanted.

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
- **Here:** **Before:** "which is not assigned in this processor's Unicode version". **After:**
  "which is not assigned in Unicode 16.0, the version a host name is judged by".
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

## TSON's atoms keep their own written forms and their own order of checks

- **Java:** the library writes IPv6 in RFC 5952's form and has one order for a configured
  reference parser: relative, scheme, fragment.
- **Here:** kept in the atom modules, unchanged: `!ipv6` writes eight uncompressed groups
  (`formatIpv6`); `!mac` writes lower-case colon form; `!cidr4`/`!cidr6` write the address as
  authored; `!uri`/`!iri` check relative, then length, then schemes, then fragment, with TSON's
  own messages; an empty `schemes` list on the atom refuses every reference, where the library's
  empty `schemes` admits every scheme, as the Java builder's does.
- **Why:** the brief: TSON's observable behaviour does not change. Each is a step in the atom
  after the library has read the text.
- **Needs:** decide, when the Java TSON settles, whether `!ipv6` should write RFC 5952 as the
  library does.

## The atoms do not use the configured parsers, and network containment is still TSON's

- **Java:** `InternetAddressParser` and `CidrNetworkParser` hold `within`/`excluding`.
- **Here:** the atoms call the plain `parse...` functions and apply their constraints
  themselves. `cidrParsing.ts` keeps `NetworkBlock`, `isSubnetOf`, `overlaps`,
  `admitsSomeValue` and `whyNoValue` on `bigint`.
- **Why:** an atom's constraints may be incoherent and are reported by the compiler, where a
  factory would throw; and `compiler/atomChecks.ts` and `atom-network-coverage.test.ts` use those
  exported signatures, which the brief says not to change. `parseNetworkBlock` itself now reads
  through the library.
- **Needs:** permission to change those signatures, after which the algebra can move onto
  `networkContains`, `networkOverlaps` and `networkHalves` and the `bigint` code be deleted.

## Atom modules lost and gained exports

- **Java:** not applicable.
- **Here:** removed, as code the library replaces: `tryParsePrefixLength` (`cidrParsing.ts`),
  and `UriGrammar`, `isIprivateCode` and `tryParseUri` (`uriGrammar.ts`, which is now only
  `isUcscharCode` and `UriShape`). Added: `readNetworkText` and `NetworkRead` (`cidrParsing.ts`),
  `hostnameValue` (`hostName.ts`). No signature that remains changed, and nothing outside
  `atom/network` imported what was removed.
- **Why:** the brief asks that replaced code be deleted.
- **Needs:** none unless `atom/network/index.ts` should re-export differently.

## The IDNA 12.0 comparison needs the pinned reference

- **Java:** `ltr8-unicode`'s test resource `idna-tables-12.0.0-properties.csv`.
- **Here:** `test/internet/idna.test.ts` reads it from `.references/ltr8-io-tson-java` and skips
  when it is absent, as the test it replaces did.
- **Why:** the file is IANA's registry at 12.0, the last it published; copying it into the
  repository was not in my area.
- **Needs:** decide whether the fixture is vendored when the library leaves this repository.

## Integration

- `eslint.config.js` still has a zone whose target is `./packages/tson/src/net/**`. The directory
  is gone; the zone is dead and can be removed.
- `CLAUDE.md`: the layering bullet "`src/net` may import only itself and the identifier
  library" and the two paths `src/net/idna-tables.ts` and `src/net/bidi-tables.ts` are now
  `src/internet`. `STATUS.md` names `net/idna-tables.ts`, `net/bidi-tables.ts` and `src/net/`
  at lines 140, 141 and 847.
- `scripts/gen-idna-tables.mjs`, `scripts/gen-bidi-tables.mjs` and
  `scripts/check-unicode-tables.mjs` were edited: their output paths are `src/internet/`.
- `test/net-idna.test.ts` is replaced by `test/internet/idna.test.ts`.
- `atom/network/index.ts` was not edited.
