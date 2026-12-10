# Questions

One file for each of the six libraries under `packages/tson/src/`: `bytes`, `datetime`, `http`,
`internet`, `number` and `uuid`. Each starts with the library's questions and this port's name
for each, beside the reference's (`ltr8-io-tson-java`'s `ltr8-<name>`), then what is not done,
then one entry for each question that waits on the owner, or on the hub that will manage the
library's ports. An entry headed "TSON" is a behaviour of TSON that changed or is kept by a step
of the atom's own; one headed "Integration" needs a change outside the library.

## Questions the six share

Each library answers these the same way, and each file states its own case.

- **`tryParse` and `isValid` throw nothing.** Given what is no string they answer `undefined`
  and `false`, where the reference throws for `null`. Only `parse` throws a `TypeError`.
- **A refusal without an exception has no reason or index.** The reference's caller's functions
  (a value function and a refusal function, per call or bound once) are not here: they exist to
  avoid allocation on the JVM. So `tryParse` says only that the text was refused, and a caller
  that wants the reason catches the error `parse` throws. Whether a function that returns the
  refusal as data belongs on every library is one question, not six.
- **A range of a larger text is not read.** `(text, from, to)` is not here: a slice of a string
  is cheap on this host.
- **An index counts UTF-16 units**, as the reference's does. Where a character outside ASCII can
  precede it (host names, IRIs, mailboxes, one reason of the media type), a port that counts
  code points states another number, and where a length is judged in units, another reason.
- **A violation of the options is data.** `<x>OptionViolations` lists every one; where the
  reference has no `validate` to copy (bytes, the media type), the shape and the names are this
  port's.
- **A newer host type would change a value.** `Temporal` for the dates, times and the time a
  UUID carries; `Uint8Array.fromBase64` and its kin for octets. Neither is on the oldest runtime
  admitted.
- **Where a library's own repository and `ltr8-io-tson-java`'s copy of it disagree, the copy is
  followed.** For the UUIDs that is the owner's ruling (`uuid.md`): the variant is `IETF` and a
  refusal for the length states a position, where the hub and `ltr8-uuid-java` say otherwise.
