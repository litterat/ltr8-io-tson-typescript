# number: the questions, and what this port calls them

The library is `packages/tson/src/number/`, the TypeScript counterpart of the Java `ltr8-number`.
It is written against that module as it stands on the Java's `main` at `066f55e8`, its
`parseHexFloat` and `parseBinary32` read at `deb9cc32`, and it answers every case of its hub,
`ltr8-number`, at `a5debbe`: 3,104 cases in 16 files, read by
`packages/tson/test/hub/number.test.ts`, with no case listed as a difference and no capability
declared. The hub's `docs/differences.md` lists one difference of this port, the binary32
rounded twice, and the test holds it to the rule the hub's README gives for it.

A name that is the platform's own is marked so. An absent part of a form is `Optional.empty()`
in the Java and an absent property here.

## The grammar

| Question                                | Java                                                                                                | TypeScript                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A grammar of five switches              | `NumberGrammar.builder()` ... `.build()`                                                            | `numberGrammar(options)`, a frozen `NumberGrammar`                                   |
| The five switches                       | `allowPlusSign`, `allowLeadingPoint`, `allowSeparators`, `allowRadixPrefixes`, `allowSpecialValues` | the same five names, fields of `NumberGrammarOptions`; as decided, `grammar.options` |
| The grammar of JSON, every switch off   | `NumberGrammar.JSON`                                                                                | `JSON_NUMBER_GRAMMAR`                                                                |
| A `number`: its form, or a refusal      | `parse`, `tryParse`, `isValid`                                                                      | `grammar.parse`, `grammar.tryParse`, `grammar.isValid`                               |
| A `rational`                            | `parseRational`, `tryParseRational`, `isRational`                                                   | `grammar.parseRational`, `grammar.tryParseRational`, `grammar.isRational`            |
| A `complex`                             | `parseComplex`, `tryParseComplex`, `isComplex`                                                      | `grammar.parseComplex`, `grammar.tryParseComplex`, `grammar.isComplex`               |
| A `hex-float`                           | `parseHexFloat`, `tryParseHexFloat`, `isHexFloat`: the nearest `double`                             | `grammar.parseHexFloat`, `grammar.tryParseHexFloat`, `grammar.isHexFloat`: its form  |
| A `binary32`, a `number` or a hex float | `parseBinary32`: the nearest `float`, rounded once                                                  | `grammar.parseBinary32`, `tryParseBinary32`, `isBinary32`: rounded twice             |
| Where the number that opens a text ends | `scan(text, begin, end)`: the end, or the complement of the index it refuses at                     | `grammar.scan(text, from?)`: the end, or a `NumberSyntaxError`; `grammar.tryScan`    |
| A range `[begin, end)` of a larger text | an overload of every entry point                                                                    | none but `scan`'s `from`                                                             |

## The forms

| Question                  | Java                                                                                     | TypeScript                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| The form of a `number`    | `NumberForm`, sealed: `SpecialValueForm`, `IntegerForm`, `BasedIntegerForm`, `FloatForm` | `NumberForm`, a union of the same four names, told apart by `kind`: `SPECIAL_VALUE`, `INTEGER`, `BASED_INTEGER`, `FLOAT` |
| A sign as written         | `NumberForm.Sign`: `PLUS`, `MINUS`                                                       | `NumberSign`: `'PLUS'`, `'MINUS'`                                                                                        |
| Which special value       | `SpecialValueForm.kind()`: `NAN`, `INFINITY`                                             | `SpecialValueForm.special`, a `SpecialValueKind`: `'NAN'`, `'INFINITY'`                                                  |
| A radix                   | `BasedIntegerForm.Radix`: `HEX`, `OCTAL`, `BINARY`                                       | `NumberRadix`: `'HEX'`, `'OCTAL'`, `'BINARY'`                                                                            |
| An exponent as written    | `NumberForm.ExponentPart`                                                                | `ExponentPart`                                                                                                           |
| The form of a `rational`  | `RationalForm`                                                                           | `RationalForm`                                                                                                           |
| The form of a `complex`   | `ComplexForm`                                                                            | `ComplexForm`                                                                                                            |
| The form of a `hex-float` | none                                                                                     | `HexFloatForm`                                                                                                           |

## A refusal

| Question                                | Java                                                                          | TypeScript                                                                                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A text refused                          | `NumberSyntaxException`, an `IllegalArgumentException`                        | `NumberSyntaxError`, a `SyntaxError`                                                                                                                                                   |
| Why, and where                          | `reason()`, `index()`                                                         | `reason`, `index`                                                                                                                                                                      |
| The reasons                             | `Reason`: `CHARACTER`, `END`, `DECIMAL`, `SPECIAL_VALUE`, `RANGE`             | `NumberSyntaxReason`, the same five as strings                                                                                                                                         |
| A value the options refuse              | `NumberConstraintException`, an `IllegalArgumentException`                    | `NumberConstraintError`, a `RangeError`, with no `index`                                                                                                                               |
| Which option                            | `constraint()`: `MIN`, `EXCLUSIVE_MIN`, `MAX`, `EXCLUSIVE_MAX`, `MULTIPLE_OF` | `constraint`, a `NumberConstraint`, the same five as strings                                                                                                                           |
| Options that make no parser             | `IllegalArgumentException` from `build()`                                     | `RangeError` from `numberParser`; `numberOptionViolations(options)` lists each as `{ rule, option, other?, message }`                                                                  |
| Why they make none                      | the message                                                                   | `NumberOptionRule`: `OUT_OF_RANGE` or `CONFLICT`                                                                                                                                       |
| A refusal answered without an exception | `NumberRefusal<T>`, and `NumberRefusal.throwing()`                            | `grammar.refusal`, `scanRefusal`, `<form>Refusal`, `binary32Refusal` and `parser.<target>Refusal`: frozen data, a `NumberSyntaxRefusal` or a `NumberConstraintRefusal`, or `undefined` |
| An argument of the wrong type           | `NullPointerException` for `null`                                             | `TypeError` from a `parse...`, a `scan` or a `...Refusal`; `undefined` or `false` from the others                                                                                      |

## The typed reads

| Question                                          | Java                                                                       | TypeScript                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A parser of a grammar's `number`                  | `NumberParser.builder(grammar)` ... `.build()`                             | `numberParser(options)`, a frozen `NumberParser`                                         |
| Whether a decimal that is an integer reads as one | `allowIntegralDecimals(boolean)`                                           | `allowIntegralDecimals`, a field of `NumberParserOptions`                                |
| The bounds and the step                           | `min`, `exclusiveMin`, `max`, `exclusiveMax`, `multipleOf`: a `BigDecimal` | the same five names, fields of `NumberConstraintOptions`: a `Decimal`                    |
| What it reads by                                  | `grammar()`, `allowIntegralDecimals()`, and an accessor for each bound     | `parser.options`, holding each bound that was set and no other                           |
| An integer of 64 bits                             | `parseLong`: a `long`                                                      | `parseInt64`, `tryParseInt64`: a `bigint`                                                |
| An integer the host's `number` holds exactly      | none                                                                       | `parseSafeInteger`, `tryParseSafeInteger`: a safe integer                                |
| The nearest binary64                              | `parseDouble`                                                              | `parseNumber`, `tryParseNumber`                                                          |
| An integer of any length                          | `parseBigInteger`                                                          | `parseBigInt`, `tryParseBigInt`                                                          |
| A decimal, its digits as written                  | `parseBigDecimal`                                                          | `parseDecimal`, `tryParseDecimal`                                                        |
| Which option a value already held breaks          | none: `NumberConstraints.judge` is the module's own                        | `parser.violation(value)`, of a `number`, a `bigint` or a `Decimal`: the option, or none |

## The values

| Question                                 | Java                                              | TypeScript                                                                         |
| ---------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| The integer a form is                    | `NumberForms.toBigInteger(form)`                  | `numberFormToBigInt(form)`                                                         |
| The decimal a float form is              | `NumberForms.toBigDecimal(form)`                  | `numberFormToDecimal(form)`                                                        |
| The nearest binary64 a form is           | none: `Double.parseDouble` of the text, the JDK's | `numberFormToNumber(form)`, `hexFloatFormToNumber(form)`                           |
| The nearest binary32 a text is           | `NumberGrammar.parseBinary32`                     | `grammar.parseBinary32`, a `number` holding the binary32                           |
| A binary64 written back in the grammar   | `NumberForms.floatToken(Number)`                  | `floatText(value)`                                                                 |
| An exact decimal                         | `java.math.BigDecimal`, the JDK's                 | `Decimal`: `{ unscaled: bigint, exponent: number }`, plain data                    |
| Its order, and its text                  | `compareTo`, `toPlainString`, the JDK's           | `compareDecimals(a, b)`, `decimalText(value)`                                      |
| An exact fraction                        | `Rational(numerator, denominator)`, a record      | `Rational`, plain data; `rational(numerator, denominator)` makes one               |
| Its order and equality, and its text     | `compareTo`, `equals`, `hashCode`, `toString`     | `compareRationals(a, b)`, `rationalText(value)`                                    |
| The fraction a rational form is          | none: in TSON's `RationalParser`                  | `rationalFormToRational(form)`                                                     |
| An exact complex number                  | `Complex(real, imaginary)`, a record              | `Complex`, plain data                                                              |
| The complex number a complex form is     | none: in TSON's `ComplexParser`                   | `complexFormToComplex(form)`                                                       |
| An exact value as another kind of number | none: `NumberNarrowing` is TSON's, in `tson-atom` | `bigintToSafeInteger`, `decimalFromBigInt`, `decimalToNumber`, `decimalFromNumber` |

What is exact: every `bigint`, `Decimal`, `Rational` and `Complex` the library answers, and the
`number` of `bigintToSafeInteger` and `parseSafeInteger`, which is the integer or a refusal. What
is an IEEE 754 binary64, the nearest to the value: the answers of `numberFormToNumber`,
`hexFloatFormToNumber`, `decimalToNumber`, `parseNumber` and `tryParseNumber`, and nothing else.
What is a binary32 held in a `number`: the answers of `parseBinary32` and `tryParseBinary32`,
the nearest to the nearest binary64.
A bound or a step judges the exact value a text writes, whichever of these the read answers.

## What is not done

- **Ranges, the caller's refusal callback, the readers bound once, and the allocation and speed
  tables** of the Java are not ported, by the port's rules. `scan` alone reads from a place in a larger
  text. See the entries on `NumberRefusal` and on `scan`.
- **No text of a binary32 at its own shortest length**, the Java's `floatToken(Float)`, and no
  text of a complex number: the Java library has none, and TSON's `writeComplex` stays TSON's.
- **No conversion of a text to a binary32 rounded once.** See the entry on the binary32.
- **TSON does not use `numberParser`.** Its atoms read a form and then its value and judge their
  own facets, as the Java's TSON does: no Java source outside `ltr8-number` names `NumberParser`.
- **Three readers outside an atom still throw a `RangeError`.** See Integration, the last entry.
- **Not verified on the other host.** Every gate was run on this machine's one Node. Nothing in
  the library asks the host's Unicode data, so the two CI hosts should agree, but that run was
  not made.
- **The Java was read and not run.** What an entry says the Java answers is from its source at
  `066f55e8`, and from the hub's cases where one states it.

## Is a hex float's form and value the library's?

- **Java:** `NumberGrammar.parseHexFloat` answers the nearest `double`, `tryParseHexFloat` an
  `OptionalDouble`, and `isHexFloat` whether; a hex float has no form of its own.
- **Here:** `parseHexFloat`, `tryParseHexFloat` and `HexFloatForm` take it apart, and
  `hexFloatFormToNumber` rounds it to the nearest binary64 in `bigint` arithmetic, ties to the
  even one, to an infinity past the range and to a zero with its sign below it. A text refused
  is a `NumberSyntaxError` of `CHARACTER` or `END` at an index, as every other form's is.
- **Why:** ECMAScript reads no hexadecimal floating constant: `Number('0x1p3')` is `NaN`. A port
  without the conversion pushes it onto every consumer.
- **Needs:** none. The owner ruled that a hex float is read to its stated bits, and the hub's
  `hex-float` cases state its binary64 and the `CHARACTER`/`END` index of its refusal; the
  `SYNTAX` reason is retired. The hub's `docs/surface.md` names `grammar.parseHexFloat` with
  `hexFloatFormToNumber` as this port's raising read.

## Is a binary32 rounded twice?

- **Java:** `NumberGrammar.parseBinary32` reads a `number` or a hex float with `Float.parseFloat`
  (a based integer through `BigInteger.floatValue`), one rounding from the exact value.
- **Here:** `grammar.parseBinary32`, `tryParseBinary32`, `isBinary32` and `binary32Refusal`
  read the same text, refused at the end of the longer prefix a `number` or a hex float begins
  with. The value is the binary64 `numberFormToNumber` or `hexFloatFormToNumber` reads, rounded
  to a binary32 by `Math.fround`: two roundings. A text so near a point halfway between two
  binary32 values that its nearest binary64 is that point rounds to the even one of the two:
  `0x1.000001000000001p0` and `1.0000000596046447753906251` read as 1, where the nearest is
  1 + 2^-23, and `3.40282356779733661637539395458142568447e38` reads as an infinity. TSON's
  `!float32` reads through it, and so answers the same.
- **Why:** `Math.fround` is ECMAScript's one conversion to a binary32. The hub lists the
  difference in its `docs/differences.md` ("The TypeScript port rounds a binary32 twice"), and
  its README's Allowed differences holds this port, on a `binary32` case that accepts a text, to
  the binary32 nearest the binary64 nearest the text's exact value. The hub test reads that
  entry, rounds each accepted text once and twice by its own arithmetic in `bigint`, holds the
  rounding once to the case's bits, and the port to the rounding twice: 8 of the 108 cases
  differ between the two.
- **Needs:** a conversion of this port's own, decimal and hexadecimal, rounded once from the
  exact value; the difference holds until it is written. The hub's `docs/surface.md` has no
  name for the `binary32` read in either column, and wants `grammar.parseBinary32`,
  `tryParseBinary32`, `isBinary32` for this port and `parseBinary32` for the Java.

## Is the integer of 64 bits a `bigint`, with the safe-integer read beside it?

- **Java:** `NumberParser.parseLong` answers a `long`, -2^63 to 2^63 - 1, and refuses `RANGE`
  outside it. The hub's `int64` format states it.
- **Here:** `parseInt64` and `tryParseInt64` answer that range as a `bigint`, and every `int64`
  case is asked of them; the hub's `docs/surface.md` names them. `parseSafeInteger` stays beside
  them: -(2^53 - 1) to 2^53 - 1 as a `number`, `RANGE` outside it at index 0. The hub has no
  format for it, so the hub test holds it to what each `int64` case implies: the same refusal of
  a text, the same integer where it is a safe one, `RANGE` at 0 where it is not.
- **Why:** a `number` holds no integer past 2^53 exactly, and the read's promise is that nothing
  is lost, so the hub's `int64` cannot be a `number`. The safe integer is the fixed-width integer
  this host has, and what a caller indexing or counting wants.
- **Needs:** whether the hub states a format for a port's own narrower integer, or leaves it to
  the port's tests.

## Is a decimal's scale held to 32 bits in every port?

- **Java:** `BigDecimal` holds a scale in an `int`, so `parseBigDecimal("1e2147483649")` is
  `RANGE`, and `NumberForms.toBigDecimal` throws for it.
- **Here:** `parseDecimal` and `tryParseDecimal` refuse `RANGE` at 0 where the scale, the
  fraction digits less the exponent, is outside -2^31 to 2^31 - 1, a zero included:
  `1e2147483648` reads, `1e2147483649`, `1e-2147483648` and `0e9999999999` do not.
  `numberFormToDecimal`, and `complexFormToComplex` for each part, throw `RangeError` for the
  same scales. A `Decimal` given as an option or to `violation` is held to an exponent that is a
  safe integer, wider.
- **Why:** the owner ruled the 32-bit scale the library's bound, and that a form's value keeps
  to it, so that two ports that read the same text read and refuse the same text.
- **Needs:** whether a `Decimal` given as a bound or to `violation` is held to the 32-bit scale
  too.

## Does an integral decimal read to a `bigint` refuse past 2^31 - 1 zeros, or past the host?

- **Java:** `parseBigInteger("1e99999999999")` with `allowIntegralDecimals` is `RANGE`: more
  zeros than an `int` counts, or more than a `BigInteger` holds. The hub's `integer` format
  states the count, and that a bound the value breaks is named before it.
- **Here:** `parseBigInt` judges the bounds and the step first, on the digits and the exponent,
  and then refuses `RANGE` where the exponent adds more than 2^31 - 1 zeros, and also where the
  host holds no `bigint` so long, which ECMAScript leaves to the host and reports by an error of
  the host's choosing. V8 holds some 323 million decimal digits and JavaScriptCore some 315,000.
  `parseDecimal` refuses an unscaled value past the host likewise, and an integer with a radix is
  made before it is judged. `parseSafeInteger`, `parseInt64` and `parseNumber` refuse by the count
  of significant digits and make no such integer, so they answer alike on every host
  (`test/number/long.test.ts`).
- **Why:** there is no portable statement of the largest `bigint`, and the hub's count is the
  JVM's `int`. A text between the two limits is `RANGE` in both ports, for different reasons.
- **Needs:** none. The hub's `choice-constraints.integer.past-zeros` cases state it.

## Is a bound a `Decimal` alone, and is a `number` judged by its bits?

- **Java:** each bound is a `BigDecimal`, and a read is judged on its text.
- **Here:** each of `min`, `exclusiveMin`, `max`, `exclusiveMax` and `multipleOf` is a
  `Decimal`, and a `number`, a `bigint` or a text given for one is a `TypeError`.
  `parser.violation` takes a `number`, a `bigint` or a `Decimal`: a `number` is judged as the
  exact value of its bits, so `violation(0.1)` breaks a `max` of 0.1 where the text `0.1` read by
  `parseNumber` does not. A NaN breaks every bound and an infinity the one on its side, and
  neither is a multiple.
- **Why:** a bound written `0.1` as a `number` is not 0.1, which is the defect the option exists
  to end; a caller who has text reads it with `parseDecimal`. A value already held has no text,
  and its bits are all it is.
- **Needs:** confirmation that no bound takes a `number` or a `bigint`. The hub's
  `docs/surface.md` names `parser.violation(value)` for this port. Its contract asks the
  judgement of "the value read with none"; of a `binary64` that is a binary64, judged here by
  its bits, which disagrees with the case wherever the text's value and its binary64 fall on two
  sides of a bound (`choice-constraints.binary64.32`, `.86`, `.97`, `.98`, `.99`: `1e-400`
  under an `exclusive_min` of 0, `0.1` under an `exclusive_min` of 0.1). The hub's README says
  every bound judges "the exact value the text writes, not the value read", so the hub test
  asks `violation` of that exact value for a finite `binary64`, and of it too for an `integer`
  the read refuses as `RANGE` for its zeros (`choice-constraints.integer.past-zeros.1` to `.3`).
  Which value the contract means for a read that rounds is a question for the hub.

## Are options that hold no value judged without building a number as long as an exponent?

- **Java:** `NumberConstraints.of` refuses with `IllegalArgumentException` and finds a multiple
  between two bounds by dividing them by the step (`quotientFloor`).
- **Here:** `numberOptionViolations(options)` answers every reason, each frozen in the seven
  libraries' one shape: `OUT_OF_RANGE` for a `multipleOf` not above zero, and `CONFLICT`, with
  `other`, for a bound set in both forms, the lower bound above the upper, two bounds one value
  an exclusive one excludes, and no multiple of `multipleOf` between the bounds, where `option`
  is `multipleOf` and `other` the lower bound. `numberParser` throws a `RangeError` with the first. Whether a
  multiple lies between two bounds is decided by the places of their leading digits and, where
  those are close, by remainders in the step's own units, so no power of ten as long as an
  exponent is formed: options whose exponents are near 2^53 are judged at the cost of their
  digits.
- **Why:** an option is data a schema or a caller supplies, and a `Decimal` holds an exponent a
  `BigDecimal` cannot. A bound of `1e9000000000000000` must not cost its length.
- **Needs:** none for the answers, which the hub's 36 cases of refused options and a count of
  multiples in `constraints.test.ts` hold. The rules are the seven's (`README.md`): the hub
  states only that the options are refused.

## Does a parser answer whether, as a grammar does?

- **Java:** `NumberParser` has four reads and no `isValid`.
- **Here:** a parser has `parse...` and `tryParse...` of each of five targets and `violation`,
  and no `isValid`: the family's `isValid<X>` asks one question, and "is this text a value" has
  five answers here.
- **Why:** `tryParse...(text) !== undefined` is the question for the target meant.
- **Needs:** whether the family's rule wants an `isValid` on a parser of several targets, and of
  which.

## Does `scan` read from a place in a larger text?

- **Java:** `scan(text, begin, end)` answers the end, or the bitwise complement of the index it
  refuses at, and throws nothing.
- **Here:** `grammar.scan(text, from = 0)` answers the end as an index of `text`, or throws a
  `NumberSyntaxError` whose index is counted from the start of `text`; `tryScan` answers
  `undefined`. `from` that is no integer is a `TypeError`, and one outside the text a
  `RangeError`. There is no `to`.
- **Why:** a tokenizer has the number inside a larger text, and a copy of the rest of it for
  each number is the cost a scan exists to save. It is the one ranged read here, where the port's rules leave ranges out: the hub's contract asks a reader to use one "where the port has one".
- **Needs:** whether `from` stays, and whether an end of the range is wanted beside it.

## Does narrowing stay in the library?

- **Java:** `NumberNarrowing` is TSON's, in `tson-atom`: it narrows to a `Class` named at run
  time, which is a question about host types and binding, not about a number's text.
- **Here:** `bigintToSafeInteger` (exact, or `RangeError`), `decimalFromBigInt`,
  `decimalToNumber` (the nearest) and `decimalFromNumber` (the exact value of the bits, or
  `RangeError` for `NaN` and the infinities) stay in the library. No predicate, and no target
  named at run time.
- **Why:** each is a conversion between two of the library's own kinds of value with its type
  known where it is written, and none dispatches on a host class, which is what moved the
  Java's. `Decimal` is the library's type, so its conversions to and from the host's `number`
  and `bigint` have no other home that does not import the library to write them; `violation`
  uses the last of them.
- **Needs:** confirmation, or the ruling that a port's library holds no conversion between
  values at all.

## Does the nearest binary64 of a decimal text come from the host's `Number(text)`?

- **Java:** `parseDouble` is `Double.parseDouble`, correctly rounded by its specification.
- **Here:** a float form, and a `Decimal`, are read by `Number` of their text. An integer form is
  read by `Number(bigint)` and a hex float by the library's own rounding, both exact by
  specification.
- **Why:** ECMA-262 lets an implementation that reads a decimal of more than 20 significant
  digits treat the digits after the 20th as zeros, or round the 20th up, in place of rounding
  the whole. The engines in use are understood to round correctly at any length, and the hub's
  `binary64` cases, long runs among them, hold on V8, the one engine they were run on; the
  specification does not promise it.
- **Needs:** accept the host's rounding, or have the library carry its own correctly rounded
  decimal conversion.

## Does a form read to a `number` round to an infinity, where the typed read refuses?

- **Java:** no form is read to a `double` by the library; TSON's `FloatParser` calls
  `Double.parseDouble`, which answers an infinity for `1e400`. `NumberParser.parseDouble`
  refuses `1e400` as `RANGE`.
- **Here:** `numberFormToNumber` answers `Infinity` for `1e400`, as the JDK's read does, and
  `parseNumber` refuses it as `RANGE`, as the Java's parser does.
- **Why:** TSON's float atoms need the JDK's answer (an overflow is theirs to judge by
  `allow_infinity`), and a library without `numberFormToNumber` would leave them to `Number` and
  their own hex float.
- **Needs:** confirmation that the two answers stand side by side under these names.

## Is a refusal without an exception data that a function beside the read answers?

- **Java:** a ranged read takes a `NumberRefusal<T>`, which receives the reason and the index,
  or the constraint, and answers the read's result, so a refusal costs no exception and loses
  nothing.
- **Here:** beside each read that raises is a function of the same arguments that answers why
  and where the read would refuse, and makes no error: a grammar's `refusal`, `scanRefusal`,
  `hexFloatRefusal`, `rationalRefusal` and `complexRefusal`, and a parser's
  `safeIntegerRefusal`, `int64Refusal`, `numberRefusal`, `bigIntRefusal` and `decimalRefusal`,
  each named as its `parse...` is, less the `parse`. It answers `undefined` where the read
  would answer, and otherwise frozen plain data, which is what the error states and no more: a
  `NumberSyntaxRefusal`, `{ reason, index }`, whether the grammar refuses the text or the
  target its value, and, of a parser, a `NumberConstraintRefusal`, `{ constraint }`.
  `NumberRefusal` is the two, told apart by `'reason' in refusal`. Every reason names an
  index, counted in the string's UTF-16 units as the error's is, and a constraint names none.
  An argument that is no string is a `TypeError`, and `scanRefusal` throws for its `from` as
  `scan` does. Each `tryParse...` and `tryScan` answers the value or `undefined`, and no
  reason. The JSON lexer asks `tryScan`, then `scanRefusal`, and catches nothing.
- **Why:** a reader that reports a refusal in its own words should not have to make an error,
  with its message and its stack, to learn two fields. The data and the error cannot disagree:
  a `parse...` throws the error made from the same data, of the one read. A parser's refusal
  is that read whole, its value included, so it costs what its `parse...` costs: a hostile
  exponent is refused by a bound, or multiplied out, exactly as there. The family's reading
  convention is `parse`/`tryParse`/`is`, and a function handed in to be called back, the
  Java's form, would be the one callback of the seven libraries.
- **Needs:** whether `NumberRefusal` may name data here where the Java's of that name is the
  caller's function. A hex float's refusal answers this library's own reason and index, the
  hub stating `SYNTAX` and no index for one. The hub's `CLAUDE.md` says "nothing returns null"
  and admits a boolean check beside a parser; its cases' contract admits "an optional" as an
  entry point. The two do not agree on whether `tryParse...` may exist.

## Is the field that says which special value named `special`?

- **Java:** `SpecialValueForm.kind()`, a `Kind` of `NAN` or `INFINITY`; the forms are told apart
  by their class.
- **Here:** every form carries `kind` as its discriminant (`SPECIAL_VALUE`, `INTEGER`,
  `BASED_INTEGER`, `FLOAT`), so the special value's own field is `special`.
- **Why:** a union of plain data needs a discriminant, and `kind` is the one every other union
  in this repository uses. The hub's cases agree: a form's `kind` is `"special-value"` and its
  field is `special`.
- **Needs:** none: the hub states it.

## Is a binary64 written as the host writes it?

- **Java:** `floatToken` is `Double.toString`: `1.0E21`, `1.0E-7`, `12.0`; and `Float.toString`
  for a `Float`. The hub's format is `binary64-text`.
- **Here:** `floatText` is `String(value)` with `.0` added where it has neither a point nor an
  exponent: `1e+21`, `1e-7`, `12.0`. The special values are `.nan`, `+.inf`, `-.inf` in both.
  There is no binary32 form.
- **Why:** each is its host's shortest text that reads back to the value. The hub rules it so:
  a finite binary64 is "written in the port's own spelling, which must read back to the same
  bits, and is stated by no case".
- **Needs:** none for the spelling. That a finite text reads back is held here by
  `test/number/`, and by no hub case.

## Are a `Rational` and a `Complex` plain data, compared by a function?

- **Java:** `Rational` is a record whose `equals`, `hashCode` and `compareTo` are by value (2/4
  equals 1/2) and whose constructor throws `IllegalArgumentException` for a denominator that is
  not positive. `Complex` is compared by the record's own equality, which is `BigDecimal`'s, so
  `1.0` and `1.00` differ.
- **Here:** both are frozen plain data. `compareRationals(a, b) === 0` is the equality;
  `rational(n, d)` throws `RangeError` for a denominator not positive and `TypeError` for a part
  that is not a `bigint`. There is no `hashCode`, and no equality of `Complex`: its parts are
  compared with `compareDecimals`, by value.
- **Why:** the port's rules have functions over plain data; a hash is the host's concern.
- **Needs:** whether an equality of `Complex` is wanted, and if so by value or by digits. The
  hub's `rational` and `complex` formats state the forms alone, and no value of either.

## Does a value function refuse a form no grammar gave?

- **Java:** a form is a record of strings, and `NumberForms` hands its digits to the JDK's
  constructors, which throw `NumberFormatException` for what they do not read and accept some
  texts the grammar refuses.
- **Here:** `numberFormTo...`, `hexFloatFormToNumber`, `rationalFormToRational` and
  `complexFormToComplex` check the digits of the form against its radix and throw `RangeError`
  for any other character and `TypeError` for a form of no kind, so that `BigInt(' 12')` and its
  like are never reached.
- **Why:** a form is plain data anyone can write, and the host's readers take space, prefixes
  and an empty string.
- **Needs:** none: recorded as a difference.

## Does a parser take only a grammar that `numberGrammar` made?

- **Java:** `NumberParser.builder(NumberGrammar)`; the type has one constructor.
- **Here:** `numberParser` throws `TypeError` for a `grammar` that `numberGrammar` did not make,
  an object of the same shape included.
- **Why:** the parser reads by the grammar's switches, and an object that only looks like a
  grammar could state switches its entry points do not follow.
- **Needs:** none: recorded as a difference.

## The hub: what its cases do not hold

- **Java:** the hub's contract states these rules, and the Java's own tests hold them.
- **Here:** each is implemented and held by `test/number/`, and no hub case would fail were it
  broken: a finite `binary64-text`, by the hub's own ruling; the value of a `rational` or a
  `complex`; a bound or a step whose exponent is large, the widest stated being `1e20`.
- **Why:** found by searching the cases, not by a failure.
- **Needs:** none; the hub states the forms of a `rational` and a `complex`, and no value.

## TSON: the JSON lexer reads a number through the library

- **Java:** `JsonLexer.scanNumber` copies the run of number characters ahead of its cursor from
  the block it holds, asks `NumberGrammar.JSON.scan` where the number ends, and moves the cursor
  there.
- **Here:** `json/lexer.ts`'s `scanNumber` reads the run of number characters (`0-9`, `-`, `+`,
  `.`, `e`, `E`) through the cursor, suspending wherever the input starves, asks
  `JSON_NUMBER_GRAMMAR.tryScan` where the number ends, and `scanRefusal` where it is none, and gives back to the cursor what the number
  did not take, to be read again before the input. The four messages are chosen as the Java
  chooses them, by the character before the refusal. Every token, text, message and position is
  as before: the two lexers were compared over every text to five characters of a twelve-letter
  alphabet behind three prefixes, and to seven of a six-letter one, 1,150,282 texts, and one
  in seven of the last with the bytes arriving one, two and three at a time. The comparison was
  a run made once; `json-lexer.test.ts` keeps the cases that matter.
- **Why:** a `ByteInput` gives one byte at a time and no view ahead, so the Java's "copy without
  consuming" has no counterpart; reading and giving back is the same read. What is held is the
  token and, only in a document that is refused, the rest of its run: a number never ends inside
  a run of number characters in well-formed JSON, the next character being a digit after a lone
  `0` (refused here), a `-` (a second value with no separator, refused above) or one of `+`,
  `.`, `e`, `E` (the start of no value).
- **Needs:** `STATUS.md`'s open item on the lexer to be closed. A caller who drives the lexer
  alone past a refusal the stream above would have stopped at reads a run such as `1-1-1-...`
  again for each token: quadratic in a document already refused, and not reachable through the
  stream.

## TSON: a separator in a hex float is no digit

- **Java:** `FloatParser` removes `_` and calls `Double.parseDouble`: `!float64 0x1_0p3` is 128
  and `0x1p1_0` is 1024.
- **Here:** 128 and 1024, by `hexFloatFormToNumber`. `atom-float.test.ts` holds it.
- **Why:** the value is the library's.
- **Needs:** none.

## TSON: a hex float past binary64 is an infinity and not a fault

- **Java:** `Double.parseDouble("0x1p99999999999")` is `Infinity`, and `0x1p-99999999999` is 0.
- **Here:** `!float64 0x1p99999999999` is `Infinity`, and 0 for the negative exponent, judged by
  `allow_infinity` as any other. A hex float between two binary64 values is rounded once, ties
  to the even one. `atom-float.test.ts` holds all three.
- **Why:** the value is the library's, which builds no `bigint` as long as the exponent is
  large.
- **Needs:** none.

## TSON: a float bound is the binary64 nearest its decimal

- **Java:** `FloatParser.validate` compares the value with `bound.doubleValue()`, correctly
  rounded: `!float64 ^ { min: 0.3 }` admits `0.3`.
- **Here:** the bound is `decimalToNumber` of it and `0.3` is admitted. `atom-float.test.ts`
  holds it.
- **Why:** one rounding, the library's.
- **Needs:** none.

## TSON: an exact number whose scale is past 32 bits does not fit, and is refused

- **Java:** `new BigDecimal` throws `NumberFormatException` past an `int` scale, which
  `AtomRefusal.of` reports as `TYPE_MISMATCH` for the number and complex atoms.
- **Here:** the text is of the form, and its value does not fit the decimal it is read to. The
  number and complex atoms throw `TsonAtomValidationError`, `ATOM_CONSTRAINT_VIOLATION` ("does
  not fit"), for `!number 1e2147483649`, as a value its bound host class cannot hold is; the
  schemaless tree, a `number` read from JSON and a schema's bound report the same code
  (`number-scale-fit.test.ts`). It is a verdict, and no §9.1 limit. The JSON tree's
  `parseJsonNumberLiteral`, which reads no diagnostics, refuses it with its own error. Every
  reader reads through `numberFormToDecimal`, whose bound is the 32-bit scale, so the two ports
  refuse the same texts.
- **Why:** the owner's ruling: a number whose exact value the host value cannot hold is
  rejected as a value that does not fit its bound host type is, "much the same as a schema that
  says integer, unconstrained, bound to int32". The Java gives the same text `TYPE_MISMATCH`;
  that the two codes differ is for the Java to take up.
- **Needs:** none.

## TSON: the order and the text of a decimal are the library's

- **Java:** `BigDecimal.compareTo` and `toPlainString`.
- **Here:** `compareDecimals` orders two decimals by sign and the place of their leading digits
  before it scales either, so two decimals of far-apart exponents are ordered without a `bigint`
  of that length; the parser's bounds are judged by the same comparison. `writeDecimal` of a
  zero with a positive exponent is `0`. Forms and the values read from them are frozen.
- **Why:** one comparison, the library's.
- **Needs:** none.

## TSON: a JSON number at a value position is read by the grammar of JSON

- **Java:** `tson-json` reads where a number ends through `NumberGrammar.JSON`.
- **Here:** `valuePositionReader` reads the lexer's literal with `JSON_NUMBER_GRAMMAR`, and
  `json/tree.ts` checks and reads a lexeme through it. The lexer reads through it too (above).
- **Why:** the lexer only hands on what RFC 8259 reads.
- **Needs:** none.

## Integration: three readers throw a `RangeError` where the Java throws too

- **Java:** `ValueParser.narrowNumber`, which reads an untyped token of a schemaless tree,
  calls `NumberForms.toBigDecimal` with no `catch`, and the JDK's constructor throws
  `NumberFormatException` for a scale past an `int`. `SchemalessTreeReader.leaf` catches an
  `AtomTypeException` alone, and `TsonTreeReader.readFailure` hands a `RuntimeException` to
  `TsonDiagnostics.ofBaseSyntaxError`, whose `default` arm rethrows what is no lex, parse or
  unsupported-document failure. So the Java gives no diagnostic there: the read ends with the
  exception. `AtomBinder.bindNumber` and `tson-json`'s `JsonAtoms.untyped`
  (`new BigDecimal(literal)`) call the same constructor with no `catch` of their own; their
  callers were not traced. All of this is from the source, which was not run.
- **Here:** `numberFormToDecimal` throws `RangeError` for a scale past 32 bits at the three
  places TSON reads a float form with no atom: `reader/schemaless/tree.ts` (`narrowNumberForm`),
  `schema/bindings.ts` (`decimalOfNumberForm`), and the value position of
  `json/schema/atoms.ts`. `readTree` and `validate` of the document `1e9007199254740993` were
  run and both throw it; the other two places were read and not run.
- **Why:** the port's rules ask for the diagnostic the Java gives, and it gives none, so there is none
  to match, and choosing one (its code, its category, whether it is a verdict or a limit) is a
  decision about TSON that the spec does not make. Both ports fault from an `int` scale.
- **Needs:** the owner has ruled: the three readers end in the diagnostic this port gives a
  value that does not fit its bound host type, a verdict and not a §9.1 limit. It is not applied
  yet, and `STATUS.md` holds it as open.
