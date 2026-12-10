# number: the questions, and what this port calls them

The library is `packages/tson/src/number/`, the TypeScript counterpart of the Java `ltr8-number`.
It is written against that library as it stands on the Java's `main` at `c4f7a4cd` ("ltr8-number
refuses with a reason and an index, and reads a text straight to its value"), which landed while
this port was being written and is ported here: the scanner that commits, the refusal with a
reason and an index, and the typed reads.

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
| A `hex-float`                           | `isHexFloat`; its value is `Double.parseDouble`'s, the JDK's                                        | `grammar.parseHexFloat`, `grammar.tryParseHexFloat`, `grammar.isHexFloat`            |
| A range `[begin, end)` of a larger text | an overload of every entry point                                                                    | none                                                                                 |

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

| Question                                | Java                                                              | TypeScript                                                            |
| --------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| A text refused                          | `NumberSyntaxException`, an `IllegalArgumentException`            | `NumberSyntaxError`, a `SyntaxError`                                  |
| Why, and where                          | `reason()`, `index()`                                             | `reason`, `index`                                                     |
| The reasons                             | `Reason`: `CHARACTER`, `END`, `DECIMAL`, `SPECIAL_VALUE`, `RANGE` | `NumberSyntaxReason`, the same five as strings                        |
| A refusal answered without an exception | `NumberRefusal<T>`, and `NumberRefusal.throwing()`                | none: each `tryParse...` answers `undefined`                          |
| An argument of the wrong type           | `NullPointerException` for `null`                                 | `TypeError` from a `parse...`; `undefined` or `false` from the others |

## The typed reads

| Question                                          | Java                                           | TypeScript                                                |
| ------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------- |
| A parser of a grammar's `number`                  | `NumberParser.builder(grammar)` ... `.build()` | `numberParser({ grammar, allowIntegralDecimals })`        |
| Whether a decimal that is an integer reads as one | `allowIntegralDecimals(boolean)`               | `allowIntegralDecimals`, a field of `NumberParserOptions` |
| What it reads by                                  | `grammar()`, `allowIntegralDecimals()`         | `parser.options`                                          |
| An integer the host's fixed-width number holds    | `parseLong`: a `long`                          | `parseSafeInteger`, `tryParseSafeInteger`: a safe integer |
| The nearest binary64                              | `parseDouble`                                  | `parseNumber`, `tryParseNumber`                           |
| An integer of any length                          | `parseBigInteger`                              | `parseBigInt`, `tryParseBigInt`                           |
| A decimal, its digits as written                  | `parseBigDecimal`                              | `parseDecimal`, `tryParseDecimal`                         |

## The values

| Question                                 | Java                                                                                      | TypeScript                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| The integer a form is                    | `NumberForms.toBigInteger(form)`                                                          | `numberFormToBigInt(form)`                                                         |
| The decimal a float form is              | `NumberForms.toBigDecimal(form)`                                                          | `numberFormToDecimal(form)`                                                        |
| The nearest binary64 a form is           | none: `Double.parseDouble` of the text, the JDK's                                         | `numberFormToNumber(form)`, `hexFloatFormToNumber(form)`                           |
| A binary64 written back in the grammar   | `NumberForms.floatToken(Number)`                                                          | `floatText(value)`                                                                 |
| An exact decimal                         | `java.math.BigDecimal`, the JDK's                                                         | `Decimal`: `{ unscaled: bigint, exponent: number }`, plain data                    |
| Its order, and its text                  | `compareTo`, `toPlainString`, the JDK's                                                   | `compareDecimals(a, b)`, `decimalText(value)`                                      |
| An exact fraction                        | `Rational(numerator, denominator)`, a record                                              | `Rational`, plain data; `rational(numerator, denominator)` makes one               |
| Its order and equality, and its text     | `compareTo`, `equals`, `hashCode`, `toString`                                             | `compareRationals(a, b)`, `rationalText(value)`                                    |
| The fraction a rational form is          | none: in TSON's `RationalParser`                                                          | `rationalFormToRational(form)`                                                     |
| An exact complex number                  | `Complex(real, imaginary)`, a record                                                      | `Complex`, plain data                                                              |
| The complex number a complex form is     | none: in TSON's `ComplexParser`                                                           | `complexFormToComplex(form)`                                                       |
| An exact value as another kind of number | `NumberNarrowing.narrowIntegral`, `narrowDecimal`, `narrowApproximate`, each to a `Class` | `bigintToSafeInteger`, `decimalFromBigInt`, `decimalToNumber`, `decimalFromNumber` |
| Whether a target takes a kind of value   | `NumberNarrowing.narrowsIntegral`, `narrowsDecimal`, `narrowsApproximate`                 | none                                                                               |

What is exact: every `bigint`, `Decimal`, `Rational` and `Complex` the library answers, and the
`number` of `bigintToSafeInteger` and `parseSafeInteger`, which is the integer or a refusal. What
is an IEEE 754 binary64, the nearest to the value: the answers of `numberFormToNumber`,
`hexFloatFormToNumber`, `decimalToNumber`, `parseNumber` and `tryParseNumber`, and nothing else.

## What is not done

- **The JSON lexer does not read through the library.** `json/lexer.ts` scans a number as its
  bytes arrive, inside a `Task`, and the library reads a whole string; the Java's `BACKLOG.md`
  lists the same step as later work. The whole-string JSON reads do go through
  `JSON_NUMBER_GRAMMAR`: `json/tree.ts` (`jsonNumber`, `parseJsonNumberLiteral`) and the value
  position of `json/schema/atoms.ts`.
- **Ranges, the caller's refusal function, and the allocation and speed tables** of the Java are
  not ported, by the brief. See the entry on `NumberRefusal`.
- **Value constraints** (bounds, `multipleOf`), which the Java's `BACKLOG.md` names as the next
  step and a Java branch not on `main` holds, are not here.
- **No text of a binary32 at its own shortest length**, the Java's `floatToken(Float)`, and no
  text of a complex number: the Java library has none, and TSON's `writeComplex` stays TSON's.
- **TSON does not use `numberParser`.** Its atoms read a form and then its value, as the Java's
  TSON does after `c4f7a4cd`, which changed no TSON verdict.
- **Not verified on the other host.** Every gate was run on this machine's one Node. Nothing in
  the library asks the host's Unicode data, so the two CI hosts should agree, but that run was
  not made.
- Of the five ordered steps: (1) the library stood up and `src/base/` pointed at it, (2) the
  grammar as options with the JSON grammar, (3) `Rational`, `Complex` and their forms, and (5)
  the numeric atoms reading through the library are whole; (4) is whole for the two whole-string
  JSON reads and not done for the streaming lexer.

## Is a hex float's form and value the library's, where the Java leaves both to the JDK?

- **Java:** `NumberGrammar.isHexFloat` recognises one and it "has no form of its own:
  `Double.parseDouble` and `Float.parseFloat` read one exactly".
- **Here:** `parseHexFloat`, `tryParseHexFloat` and `HexFloatForm` take it apart, and
  `hexFloatFormToNumber` rounds it to the nearest binary64 in `bigint` arithmetic, ties to the
  even one, to an infinity past the range and to a zero with its sign below it.
- **Why:** ECMAScript reads no hexadecimal floating constant: `Number('0x1p3')` is `NaN`. A port
  without the conversion pushes it onto every consumer, and TSON's own copy had three defects
  (below).
- **Needs:** a ruling that the form and its value are part of the library for a port whose
  platform reads none, and the names.

## Is the fixed-width integer read a safe integer here, where the Java's is a `long`?

- **Java:** `NumberParser.parseLong` answers -2^63 to 2^63 - 1 and refuses `RANGE` outside it.
- **Here:** `parseSafeInteger` answers -(2^53 - 1) to 2^53 - 1 as a `number` and refuses `RANGE`
  outside it, with the same reason and index (0). `9007199254740992` to `9223372036854775807`
  read in the Java and are refused here.
- **Why:** a `number` holds no integer past 2^53 exactly, and the read's promise is that nothing
  is lost. An integer of 64 bits is a `bigint` here, which `parseBigInt` answers.
- **Needs:** confirmation of the name and the range, and whether a read bounded to 64 bits that
  answers a `bigint` is wanted beside it.

## Is the bound on a decimal's exponent the host's, so that two ports refuse different texts?

- **Java:** `BigDecimal` holds a scale in an `int`: `parseBigDecimal("1e2147483649")` is `RANGE`,
  and `NumberForms.toBigDecimal` throws `NumberFormatException` there.
- **Here:** a `Decimal`'s exponent is a `number` that is a safe integer: `parseDecimal` refuses
  `RANGE` from `1e9007199254740992`, and `numberFormToDecimal` throws `RangeError` there. A zero
  is refused the same, as in the Java. The value is never rounded to an exponent that fits.
- **Why:** each port refuses where its own value stops being exact. The reason and index agree;
  the texts between 2^31 and 2^53 do not.
- **Needs:** whether the ports share one bound (the `int` scale would be the narrower), or each
  keeps its host's.

## Is the bound on an integral decimal read to a `bigint` the host's?

- **Java:** `parseBigInteger("1e99999999999")` with `allowIntegralDecimals` is `RANGE`: more
  zeros than an `int` counts, or more than a `BigInteger` holds.
- **Here:** `parseBigInt` refuses `RANGE` where the exponent adds more than 2^31 - 1 zeros, the
  Java's count, and also where the host throws its own `RangeError` for a `bigint` too long,
  which ECMAScript leaves to the host. Below that it writes out every digit, at the cost the
  Java's README warns of.
- **Why:** there is no portable statement of the largest `bigint`.
- **Needs:** none: recorded as a difference, unless a fixed bound on the digits is wanted.

## Does the nearest binary64 of a decimal text come from the host's `Number(text)`?

- **Java:** `parseDouble` is `Double.parseDouble`, correctly rounded by its specification.
- **Here:** a float form, and a `Decimal`, are read by `Number` of their text. An integer form is
  read by `Number(bigint)` and a hex float by the library's own rounding, both exact by
  specification.
- **Why:** ECMA-262 lets an implementation that reads a decimal of more than 20 significant
  digits treat the digits after the 20th as zeros, or round the 20th up, in place of rounding
  the whole. The engines in use are understood to round correctly at any length, and the tests
  here hold on V8, the one engine they were run on; the specification does not promise it.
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

## Is a refusal without an exception only `undefined`, with no reason or index?

- **Java:** a ranged read takes a `NumberRefusal<T>`, which receives the reason and the index and
  answers the read's result, so a refusal costs no exception and loses nothing.
- **Here:** each `tryParse...` answers `undefined`. The reason and index are had only from the
  `NumberSyntaxError` a `parse...` throws. No entry point takes a range.
- **Why:** the brief sets `parse`/`tryParse`/`is` as the reading convention and leaves ranges
  out; a refusal function is tied to the ranged reads in the Java.
- **Needs:** whether a port should offer a read that answers the reason and index as a value.

## Is the field that says which special value named `special`?

- **Java:** `SpecialValueForm.kind()`, a `Kind` of `NAN` or `INFINITY`; the forms are told apart
  by their class.
- **Here:** every form carries `kind` as its discriminant (`SPECIAL_VALUE`, `INTEGER`,
  `BASED_INTEGER`, `FLOAT`), so the special value's own field is `special`.
- **Why:** a union of plain data needs a discriminant, and `kind` is the one every other union
  in this repository uses. The conformance corpus's sidecars spell the Java's field, `kind`,
  with lower-case values; `test/conformance/resolver.ts` maps the library's names to them.
- **Needs:** confirmation of `special`, or another name.

## Is narrowing separate functions, with no target named at run time?

- **Java:** `NumberNarrowing.narrowIntegral(BigInteger, Class)`, `narrowDecimal`,
  `narrowApproximate` answer an `Object` of the class asked for, throw `ArithmeticException`
  where it does not fit and `IllegalArgumentException` for a class that is no numeric type; the
  `narrows...` predicates say which classes each takes.
- **Here:** `bigintToSafeInteger` (exact, or `RangeError`), `decimalFromBigInt`,
  `decimalToNumber` (the nearest) and `decimalFromNumber` (the exact value of the bits, or
  `RangeError` for `NaN` and the infinities). No predicate.
- **Why:** there are three host kinds of number and the type of each conversion is known where
  it is written; a target token would return `unknown`.
- **Needs:** none: recorded as a difference.

## Is a binary64 written as the host writes it?

- **Java:** `floatToken` is `Double.toString`: `1.0E21`, `1.0E-7`, `12.0`; and `Float.toString`
  for a `Float`.
- **Here:** `floatText` is `String(value)` with `.0` added where it has neither a point nor an
  exponent: `1e+21`, `1e-7`, `12.0`. The special values are `.nan`, `+.inf`, `-.inf` in both.
  There is no binary32 form.
- **Why:** each is its host's shortest text that reads back to the value, and every text either
  writes is read by the grammar with every switch on, and a finite one by the grammar of JSON.
  The texts differ between the ports for the same value.
- **Needs:** whether the written text of a float is meant to be the same in every port.

## Are a `Rational` and a `Complex` plain data, compared by a function?

- **Java:** `Rational` is a record whose `equals`, `hashCode` and `compareTo` are by value (2/4
  equals 1/2) and whose constructor throws `IllegalArgumentException` for a denominator that is
  not positive. `Complex` is compared by the record's own equality, which is `BigDecimal`'s, so
  `1.0` and `1.00` differ.
- **Here:** both are frozen plain data. `compareRationals(a, b) === 0` is the equality;
  `rational(n, d)` throws `RangeError` for a denominator not positive and `TypeError` for a part
  that is not a `bigint`. There is no `hashCode`, and no equality of `Complex`: its parts are
  compared with `compareDecimals`, by value.
- **Why:** the brief has functions over plain data; a hash is the host's concern.
- **Needs:** whether an equality of `Complex` is wanted, and if so by value or by digits.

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

## TSON: a separator in a hex float is no digit

- **Java:** `FloatParser` removes `_` and calls `Double.parseDouble`: `!float64 0x1_0p3` is 128
  and `0x1p1_0` is 1024.
- **Here:** before, `0x1_0p3` read as 1 and `0x1p1_0` as 2. Now 128 and 1024, by
  `hexFloatFormToNumber`. `atom-float.test.ts` holds it.
- **Why:** the earlier reader was TSON's own and did not read past a separator.
- **Needs:** none: a defect, now the Java's answer.

## TSON: a hex float past binary64 is an infinity and not a fault

- **Java:** `Double.parseDouble("0x1p99999999999")` is `Infinity`, and `0x1p-99999999999` is 0.
- **Here:** before, `!float64 0x1p99999999999` threw `RangeError: Maximum BigInt size exceeded`
  out of the read. Now `Infinity`, and 0 for the negative exponent, judged by `allow_infinity`
  as any other. A hex float between two binary64 values is rounded once, ties to the even one;
  the earlier reader was not probed on ties. `atom-float.test.ts` holds all three.
- **Why:** the earlier reader made a `bigint` as long as the exponent is large.
- **Needs:** none: a defect, now the Java's answer.

## TSON: a float bound is the binary64 nearest its decimal

- **Java:** `FloatParser.validate` compares the value with `bound.doubleValue()`, correctly
  rounded: `!float64 ^ { min: 0.3 }` admits `0.3`.
- **Here:** before, the bound was `Number(unscaled) * 10 ** exponent`, which is
  0.30000000000000004 for 0.3, so `0.3` was refused as "less than the minimum". Now the bound is
  `decimalToNumber` of it and `0.3` is admitted. `atom-float.test.ts` holds it.
- **Why:** two roundings in place of one.
- **Needs:** none: a defect, now the Java's answer.

## TSON: an exact number whose exponent is past the safe integers is refused, not rounded

- **Java:** `new BigDecimal` throws `NumberFormatException` past an `int` scale, which
  `AtomRefusal.of` reports as `TYPE_MISMATCH` for the number and complex atoms.
- **Here:** before, `!number 1e9007199254740993` read as exponent 9007199254740992, a different
  number, silently. Now the number and complex atoms throw `TsonAtomParseError`
  (`ATOM_FORM_INVALID`); `atom-decimal.test.ts` and `atom-complex.test.ts` hold it. The JSON
  tree's `parseJsonNumberLiteral` refused this already and still does, with the same error.
- **Why:** the library refuses rather than rounds, and the atom makes that a diagnostic. The
  code differs from the Java's because this port has no atom error that maps to `TYPE_MISMATCH`
  or to a limit, and the error classes are not this library's to change.
- **Needs:** which code this is (a limit, by the Java's own `AtomLimitException`, seems the true
  one), and see Integration below for the readers that do not go through an atom.

## TSON: the order and the text of a decimal are the library's

- **Java:** `BigDecimal.compareTo` and `toPlainString`.
- **Here:** `compareDecimal` no longer builds ten to the difference of two exponents before
  looking at the signs and the place of the leading digits, so two decimals of far-apart
  exponents are ordered without a `bigint` of that length. `writeDecimal` of a zero with a
  positive exponent was `000` for `{ 0n, 2 }` and is `0`. Forms and the values read from them are
  frozen.
- **Why:** both were the library's to fix once the code moved into it.
- **Needs:** none: recorded as a change.

## TSON: a JSON number at a value position is read by the grammar of JSON

- **Java:** `tson-json` does not yet read through `NumberGrammar.JSON` (its `BACKLOG.md`).
- **Here:** `valuePositionReader` read the lexer's literal with the grammar of TSON text and now
  reads it with `JSON_NUMBER_GRAMMAR`; `json/tree.ts` checks and reads a lexeme through it in
  place of its own two hand-written scans. No test or vector changed: 1476 passed, 1 skipped.
- **Why:** the lexer only hands on what RFC 8259 reads, so the wider grammar admitted nothing
  more; the narrower one says so.
- **Needs:** none: recorded as a change.

## Integration

- **Java:** `ValueParser.narrowNumber` and `AtomBinder` call `NumberForms.toBigDecimal`, whose
  `NumberFormatException` for a scale past an `int` they do not catch.
- **Here:** `numberFormToDecimal` throws `RangeError` for an exponent past the safe integers at
  the three places TSON reads a float form with no atom: `reader/schemaless/tree.ts`
  (`narrowNumberForm`), `schema/bindings.ts`, and the value position of `json/schema/atoms.ts`.
  Before, the narrowing they shared with the atom read the wrong exponent silently. Those files are outside this library's
  area beyond their imports, so the `RangeError` is not turned into a diagnostic there, and it
  was not probed what a caller of each sees.
- **Why:** a document holding `1e9007199254740993` where no atom reads it now ends the read with
  a `RangeError` and not with a diagnostic.
- **Needs:** each of those readers to report it (a limit, or the code ruled on above), which is
  a change outside `src/number`. Also: `CLAUDE.md`'s hard constraint says "No `RegExp` in
  `src/base/`", and the grammar it speaks of is now in `src/number/`, where the same holds;
  `CLAUDE.md` was not edited.
