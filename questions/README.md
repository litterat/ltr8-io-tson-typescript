# Questions

One file for each of the seven libraries under `packages/tson/src/`: `bytes`, `datetime`, `http`,
`internet`, `jsonpointer`, `number` and `uuid`. Each starts with the library's questions and this
port's name for each, beside the reference's (`ltr8-io-tson-java`'s `ltr8-<name>`), then what is
not done, then one entry for each question that waits on the owner, or on the hub that manages
the library's ports. An entry headed "TSON" is a behaviour of TSON that changed or is kept by a
step of the atom's own; one headed "Integration" needs a change outside the library. "The port's
rules" in an entry are the rules of a library here: `CLAUDE.md`, Layering, its last bullet.

## The hubs' stated cases

Each library answers every case of its hub, through every entry point it gives the format
(`packages/tson/test/hub/`). The hubs are read at the commits `scripts/fetch-references.sh`
pins. `datetime`'s and `internet`'s are at their contract's later form: a port declares each
capability it lacks, and its reader skips the cases those mark. This port declares none in
either.

| Library       | Files | Cases | Hold | Listed as differences |
| ------------- | ----: | ----: | ---- | --------------------: |
| `bytes`       |    11 | 2,757 | all  |                     0 |
| `uuid`        |    17 | 1,686 | all  |                     0 |
| `number`      |    15 | 2,954 | all  |                     0 |
| `datetime`    |    22 | 3,297 | all  |                     0 |
| `http`        |    13 | 2,660 | all  |                     0 |
| `jsonpointer` |    17 | 2,941 | all  |                     0 |
| `internet`    |    29 | 3,721 | all  |                     0 |

No difference is listed, and that is not the same as no disagreement. Where a case and this
port disagreed the library was aligned, and each file says where: what changed, the standard
that speaks to it, and whether the case states a standard's answer, a named choice, or one
host's limit. The entries that argue against a case are the ones to read first:

- `http.md`: a quoted value beyond ASCII is refused, where RFC 9110 admits `obs-text`; a
  parameter's name is RFC 9110's `token`, where RFC 6838 says `restricted-name`, in a family not
  named a choice.
- `number.md`: a decimal's scale is held to 32 bits and an integer's zeros to 2^31 - 1, which
  are `BigDecimal`'s and `int`'s.
- `uuid.md`: a refusal by an option is named by the option (`VARIANTS`), where the Java says
  `VARIANT` under an allowance that lists the Java alone.
- `internet.md`: a reason and its index are one scan's order of judging, which no RFC names.

## What the cases' contract leaves to a second reader

This reader was written from the contract (`ltr8-io-standards`' `docs/case-format.md` and each
hub's `conformance/cases/README.md`) by someone who did not write the cases. Each of these was
decided by reading the Java's `HubVectorsTest`, which the contract should make unnecessary. Each
file states its own instances.

- **A port's names for a constraint and an option are stated nowhere.** A case names a
  constraint by the option's name (`variants`, `allow_parameters`, `allow_idn`) or by a rule
  (`zero_host_bits`); the ports' refusals say `VARIANT` and `PARAMETERS`. Every hub's
  `docs/surface.md`, where the contract says the mapping is, is an empty table. `internet`'s
  refusals name the option (`ALLOW_IDN`) or the rule (`ZERO_HOST_BITS`), by the owner's ruling,
  and the reader matches a constraint in either casing.
- **Which function answers each entry point is not said**, and `parser.violation`, the judge of
  a value by its options, is no entry point of the contract, though both readers ask it.
- **A port with no octet read has no rule** for a case that states `octets`, but in
  `datetime`'s contract, where `octets` is a capability a port declares it lacks and its reader
  then skips. `uuid`, `datetime` and `jsonpointer` read octets here; an input holding a lone
  surrogate has no octets at all, and JavaScript's `TextEncoder` writes U+FFFD for it silently,
  so a reader has to know to skip that read.
- **A read of a range of a larger text is an entry point**, and a port without one (this one,
  but `number`'s `scan`) is told nothing. Where a range is read, only a refusal's index is said
  to count from the larger text's start.
- **An option's empty list has no case** in any hub (`versions: []`, `types: []`,
  `within: []`). Both ports read it as no restriction, by coincidence of two sources.
- **A `value` case assumes a host value wider than the form.** `datetime`'s contract answers it
  with capabilities: a port whose value cannot hold what a writer refuses declares that it lacks
  the reason, and its reader skips the cases the reason marks. The other six hubs' contracts do
  not yet.
- **An allowed difference is to be in a hub's `docs/differences.md`.** `datetime`'s lists the
  Java's value at UTC for an offset beyond ±18:00; the constraint names are in `uuid`'s alone,
  listing one port.
- **No case tells the index's units apart in `http`**: none has an index after a character
  beyond ASCII, so a port that never converts from UTF-16 units passes.
- **Entry points no case reaches** exist in every library, and each file lists its own: a
  pointer's parent and child, an EUI's writer, a hex float's value, a network's algebra.
- **A family named `module-tables` is the Java module's own test tables**, in hubs whose rule is
  that no port is the reference. Its answers agreed everywhere; the lean is in the source.
- **The hubs' own documents are behind their cases**: several root `README.md` and `CLAUDE.md`
  files say the suite is not written.

## Questions the seven share

Each library answers these the same way, and each file states its own case.

- **`tryParse` and `isValid` throw nothing.** Given what is no text they answer `undefined`
  and `false`, where the reference throws for `null`. Only `parse` throws a `TypeError`.
- **A refusal is answered as data, by a function beside the read.** `<x>Refusal(text)`, and
  `refusal(text)` on a parser, answer why and where a text is refused with no error made:
  frozen data holding the reason and the index, or the constraint, and what else the error
  carries, or `undefined` where the text is read. What is no text is a `TypeError`, as it is of
  `parse`. It is a function that explains a refusal and not a fourth read: `tryParse` answers
  the accepted text with the bare value and nothing made, and the text is scanned again only
  once it is refused. The reference's caller's functions (a value function and a refusal
  function, per call or bound once) are not here; `<X>Refusal` names the data here and the
  callback there.
- **A range of a larger text is not read.** `(text, from, to)` is not here: a slice of a string
  is cheap on this host. `number`'s `scan` takes a start, a scan existing to find where a number
  ends.
- **An index counts what the host's strings count.** A string's index is in UTF-16 units, as
  `codePointAt` takes, and a `Uint8Array`'s in octets. The cases state code points, and the hub
  tests restate the library's index before comparing. Whether a port's index should itself be
  the cases' is the hubs' to say: the Java's is the JVM's string index too.
- **A length a format judges a text by counts code points**, in the library, since there the
  unit decides the verdict or the reason and not only a number reported.
- **A refusal that names no position has no `index`.** The property is absent, and never `-1`,
  which the reference's `int` needs and this host does not. `bytes`' `LENGTH`, the media type's
  `NO_SLASH`, a host name too long, a mailbox too long. `uuid`'s `LENGTH` has one, its hub's
  cases stating a position for every reason.
- **Text is a `string`, and in three libraries a `Uint8Array` of its octets** (`uuid`,
  `datetime`, `jsonpointer`), by the same functions and not a second set of names.
- **A violation of the options is data.** `<x>OptionViolations` lists every one; where the
  reference has no `validate` to copy (bytes, the media type), the shape and the names are this
  port's.
- **A newer host type would change a value.** `Temporal` for the dates, times and the time a
  UUID carries; `Uint8Array.fromBase64` and its kin for octets. Neither is on the oldest runtime
  admitted.
- **Where the valid and the refused are the same, how a value is held may differ.** A port
  holds what its host holds exactly: an offset beyond ±18:00 as written here and as the same
  instant at UTC on the JVM, a 64-bit integer as a `bigint`, a pointer as its text. What a case
  states is the fields as written, which either holds.
- **Where a library's own repository and `ltr8-io-tson-java`'s copy of it disagree, the copy is
  followed.** For the UUIDs that is the owner's ruling (`uuid.md`): the variant is `IETF`.
