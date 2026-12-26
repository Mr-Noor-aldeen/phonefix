# Phone numbers to one format

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

One column with `079 000 0000`, `+962 79 000 0000`, `00962-79-0000000` and `(079) 000 0000` in it. They are the same number, and no import, lookup, dedupe or message send treats them that way.

https://mr-noor-aldeen.github.io/phonefix/

## What it does

- Rewrites one column of numbers into a single format: E.164 (`+962790000000`), digits only, spaced international, or local with the trunk zero.
- Replaces a leading `0` with the country code you pick, and treats `00` as a `+`.
- Leaves a number that already names its country alone: `+44 20 7946 0958` stays British while the column is set to Jordan.
- Lifts an extension out (`ext 12`, `x7`, `#3`) so it does not end up inside the number.
- Removes the invisible characters that come with copied numbers: direction marks, non-breaking spaces, zero-width spaces, a stray byte order mark.
- Names the rows it could not read and the reason, and leaves their text exactly as it was. It does not invent a number.
- Lists numbers that appear more than once after normalising, with their row numbers.
- Counts changed, already-right, empty and unreadable cells separately.

## What it does not do

It does not check that a number exists, that it is mobile or landline, or which country a number belongs to beyond the prefix. It does not look anything up online: there is no network call in the page. Length is checked (7 to 15 digits) and nothing more.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Thirty-five checks: bracketed US number, double-zero prefix, trunk zero dropped, national number given the country code, country code not doubled, dots and spaces, `ext` and `x` extensions, letters refused, too short, too long, fifteen digits accepted, no country chosen, international number with no country chosen, empty cell, already-right number, the three output formats, a foreign number kept foreign, invisible marks, the column rewritten with other columns untouched, an unreadable row kept as it was, empty counted apart, duplicates with row numbers, changed versus already-right, the header row, a column that is not there, the input not modified, semicolon files, quoted commas, a leading plus quoted on the way out, and a phone number written in Arabic-Indic digits.
