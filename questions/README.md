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
| `uuid`        |    17 | 1,690 | all  |                     0 |
| `number`      |    16 | 3,104 | all  |                     0 |
| `datetime`    |    22 | 3,297 | all  |                     0 |
| `http`        |    13 | 2,665 | all  |                     0 |
| `jsonpointer` |    17 | 2,957 | all  |                     0 |
| `internet`    |    29 | 3,721 | all  |                     0 |

No difference is listed, and that is not the same as no disagreement. Where a case and this
port disagreed the library was aligned, and each file says where: what changed, the standard
that speaks to it, and whether the case states a standard's answer, a named choice, or one
host's limit. The entries that argue against a case are the ones to read first:

- `http.md`: a quoted value beyond ASCII is refused, where RFC 9110 admits `obs-text`; a
  parameter's name is RFC 9110's `token`, where RFC 6838 says `restricted-name`, in a family not
  named a choice.
- `number.md`: a binary32 is rounded twice, through the nearest binary64, the one difference
  the hub lists for this port; and `violation` of a `binary64` read is asked of the text's
  exact value, the hub's README and its contract naming two values.
- `internet.md`: a reason and its index are one scan's order of judging, which no RFC names.

## What the cases' contract leaves to a second reader

This reader was written from the contract (`ltr8-io-standards`' `docs/case-format.md` and each
hub's `conformance/cases/README.md`) by someone who did not write the cases. Version 2 of the
case format states what version 1 left to reading the Java's `HubVectorsTest`: a constraint is
named in the port's own casing, the questions a port answers are listed (the judgement of a value
by the options and the refusal answered without raising among them), an empty admitting list
makes no parser, a text holding a lone surrogate has no octets, a read of a range counts its end
from the larger text's start, and a writer's refusal is a verdict alone. What it still leaves:

- **A hub's `docs/surface.md` leaves some of this port's cells empty**: the refusal answered
  without raising in `uuid`, `http` and `jsonpointer`, the binary32 read in `number`, and in
  `internet` Punycode's raising read and a reference's judge of its options
  (`uriOptionViolations`, `iriOptionViolations`). The reader asks them all, under the names this
  port gives them.
- **Which value a rounding read's options judge is said two ways** in `number`: the contract
  judges "the value read", the hub's README "the exact value the text writes". No binary64 gives
  `0.1` and `0.10000000000000001` the answers their cases state, so the judge asks `violation` of
  the text's exact value (`number.md`).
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
- **A violation of the options is data, in one shape.** `<x>OptionViolations` lists every one,
  in the order the factory judges them, and the factory throws a `RangeError` in the words of
  the first. Each is frozen plain data, `{ rule, option, other?, index?, message }`: `option`
  and `other` named as the options object spells them, `index` the place of the entry at fault
  where that is one entry of a list, `message` for reading and free to change. Three rules, the
  same in every library:
  - `EMPTY`: an admitting list holds nothing, so the parser would admit nothing (`variants`,
    `versions`, `types`, `suffixes`, `within`, `schemes`).
  - `OUT_OF_RANGE`: the option's value, or the entry at `index`, is not one the option can have:
    a negative length, a version outside 0 to 15, `fractionDigits` outside 0 to 9, a step not
    above zero, a bound that is no value of the format, a media type entry that is no name, a
    network of the other family, a prefix length outside the family's.
  - `CONFLICT`: the option and `other` admit no value between them: both forms of one bound, a
    lower bound above the upper, two bounds one value that an exclusive one excludes, no
    multiple of `multipleOf` between the bounds (`other` the lower bound), a length outside
    `minLength` and `maxLength`, `versions` beside `variants` without `IETF`, `minPrefix` above
    `maxPrefix`.

  The rule names are the reference's UUID `validate`'s, the one list the reference has; the
  shape is the owner's ruling for the seven. A hub case states only `{"options": true}`, so no
  case holds a violation's fields.

- **A newer host type would change a value.** `Temporal` for the dates, times and the time a
  UUID carries; `Uint8Array.fromBase64` and its kin for octets. Neither is on the oldest runtime
  admitted.
- **Where the valid and the refused are the same, how a value is held may differ.** A port
  holds what its host holds exactly: an offset beyond ±18:00 as written here and as the same
  instant at UTC on the JVM, a 64-bit integer as a `bigint`, a pointer as its text. What a case
  states is the fields as written, which either holds.
- **Where a library's own repository and `ltr8-io-tson-java`'s copy of it disagree, the copy is
  followed.** For the UUIDs that is the owner's ruling (`uuid.md`): the variant is `IETF`.
