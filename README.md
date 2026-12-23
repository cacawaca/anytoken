# anytoken

![anytoken: Search that finds words in any language](docs/cover.svg)

**Many AI memory, RAG and notes tools split text with `/[a-z0-9]+/` or `\w+`, so for Russian, Chinese, Hindi or Arabic keyword search silently finds nothing.**

[Русская версия](README.ru.md)

anytoken turns text into search tokens in any language. There is no language setting, no dictionary and no dependency,
and the JavaScript and Python versions give identical tokens.

```js
import { tokenize } from 'anytoken';

console.log(tokenize('Köln, ЁЛКА, किताब')); // ["koln", "елка", "किताब"]
console.log(tokenize('数据库 v2')); // ["数", "数据", "据", "据库", "库", "v2"]
console.log(tokenize('getUserName', { identifiers: true })); // ["getusername", "get", "user", "name"]
```

```python
from anytoken import tokenize

print(tokenize("책을 İstanbul"))  # ['책', '책을', '을', 'istanbul']
```

JavaScript (Node 20+, browsers): `npm install github:cacawaca/anytoken`
Python (3.9+): `pip install "git+https://github.com/cacawaca/anytoken#subdirectory=python"`

## Use

Give documents and queries the same options. [docs/recipes.md](docs/recipes.md) has tested code for **SQLite FTS5,
minisearch, lunr, FlexSearch, bm25s, rank_bm25** and highlighting. The shortest one:
`new MiniSearch({ fields: ['text'], tokenize })`.

| JavaScript | Python | |
| --- | --- | --- |
| `tokenize(text, options)` | `tokenize(text, **options)` | list of tokens |
| `tokenizeWithOffsets` | `tokenize_with_offsets` | `{ token, start, end }`; UTF-16 offsets in JS, code points in Python |
| `matchRanges(text, query)` | `match_ranges` | what to highlight |
| `ftsText(text)`, `FTS5_TOKENIZER` | `fts_text`, `FTS5_TOKENIZER` | text and `tokenize=` value for an FTS5 table |
| `ftsQuery(query, { match })` | `fts_query(query, match=)` | a `MATCH` expression that is valid whatever was typed; `"any"` word (default) or `"all"` |

| Option | Default | |
| --- | --- | --- |
| `prefixes` | `false` | adds the first 4 letters of longer words, so that машина and машины, Haus and Häuser meet. **Turn it on for questions in inflected languages**, see below |
| `singles` | `true` | adds single Chinese, Japanese and Korean characters, so that a query like 猫 or 책 works; `false` nearly halves the index for these languages. Not used for FTS5, which finds them with a prefix query |
| `identifiers` | `false` | adds the parts of camelCase and snake_case; `userName` and `user_name` become the same token |
| `accents` | `"fold"` | `"keep"` keeps ö, ё and Arabic vowel signs different |

## What it decides for you

- Chinese, Japanese, Thai, Lao, Khmer, Myanmar: overlapping character pairs. A Thai "character" includes its vowel and tone marks.
- Korean: pairs inside each word, because particles are glued to nouns (책 "book", 책을, 책이). Whole words scored 0.58 in the test below, pairs 0.86.
- Accents go: Köln = Koln, Łódź = Lodz, İstanbul = istanbul = ıstanbul, Straße = strasse. **Koeln does not match Köln**: turning every "oe" into "o" would damage "poet" and "does".
- Russian ё = е, because people write both. й stays apart from и (мой and мои are different words), as do ї and ў.
- Hindi and other Indic vowel signs always stay. Arabic and Hebrew vowel points are dropped, alef forms, ى/ي and ة/ه are merged, Persian ک/ی equal their Arabic forms.
- All digits become 0-9. Punctuation always splits: `1.2.3` is three tokens, `don't` is `don`, `t`.
- Which characters are letters comes from a built-in Unicode 16 table, not from the runtime. Characters added after Unicode 13 (Python 3.9) are indexed but never folded, because older runtimes do not know how.

## Does it help? Measurements

Known-item search: 488 passages and 900 human-written questions per language, the same in every language
([Belebele](https://github.com/facebookresearch/belebele), CC BY-SA 4.0). The number is MRR@10: 1.00 means the right passage is
always first. Measured 2026-12-22 on Node 22.20 (ICU 77), SQLite 3.50.4, minisearch 7.2.0, lunr 2.3.9, @kurajs/tokenizers
0.1.0, PyStemmer 3.2.1. FTS5, minisearch and lunr rank with their own BM25, the other rows with one plain BM25 (k1 1.2, b 0.75).
**Differences below about 0.03 mean little.**

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[a-z0-9]+/` | .86 | .07 | .78 | .62 | .72 | .07 | .06 | .12 | .12 | .03 | .04 |
| `/[\p{L}\p{N}]+/u` | .86 | .71 | .76 | .62 | .71 | .10 | .05 | .58 | .58 | .44 | .72 |
| `Intl.Segmenter` | .85 | .71 | .76 | .62 | .64 | .88 | .83 | .60 | **.83** | .68 | .73 |
| kurajs, told the language | .86 | .71 | .76 | .62 | .71 | .88 | .79 | .86 | .58 | .44 | .72 |
| Snowball stemmer / jieba, told the language | .89 | **.88** | .83 | **.80** | .81 | .88 | | | | .72 | .82 |
| lunr | .75 | .05 | .72 | .44 | .59 | .05 | .00 | .04 | .12 | .03 | .02 |
| minisearch | .78 | .65 | .67 | .56 | .66 | .10 | .05 | .53 | .15 | .61 | .66 |
| minisearch + anytoken, `prefixes` | .84 | .79 | .77 | .71 | .78 | .86 | .77 | .82 | .73 | .70 | .80 |
| FTS5 unicode61 | .87 | .71 | .77 | .64 | .72 | .10 | .05 | .58 | .15 | .70 | .73 |
| FTS5 porter | **.90** | .71 | .80 | .63 | .72 | .10 | .05 | .58 | .15 | .70 | .73 |
| FTS5 trigram, all trigrams of the query with OR | .82 | .82 | .82 | .79 | .80 | .75 | .74 | .70 | **.84** | .72 | **.85** |
| **anytoken** | .87 | .70 | .76 | .63 | .72 | .89 | **.85** | .86 | .81 | .69 | .74 |
| **anytoken, `prefixes`** | .89 | .85 | **.84** | .77 | **.83** | **.90** | **.85** | **.87** | .81 | .74 | .84 |
| **anytoken FTS5, `prefixes`** | .89 | .85 | **.85** | .78 | **.84** | .88 | .82 | **.87** | .82 | **.75** | .84 |

[docs/measurements.md](docs/measurements.md) has precision at 1, recall at 5, short queries, a second data set, index size and speed.
In short:

- Without `prefixes`, anytoken is **no better than a Unicode-aware regex** in English, Russian, German, Polish, Turkish and Arabic. It pays off there only with `prefixes`.
- `prefixes` costs 35 to 65% more index entries, and about 0.01 MRR on short exact queries.
- Pairs cost space: about 3 times the index entries of `Intl.Segmenter` for Chinese, Japanese, Korean and Thai (about 2 with
  `singles: false`, except Thai).

## When to use something else

- You know the language, and it is one: a stemmer or a word segmenter for it is about as good or better, with a smaller index.
- Thai or Japanese in JavaScript only, where index size matters: `Intl.Segmenter`. (Python has none, and results change with the ICU version.)
- Substring search ("find `abc` inside `xabcy`"): FTS5 `trigram`. It needs three characters, so two-character Chinese words find nothing, and its index was 1.6 to 4.8 times the size of anytoken's.
- Synonyms and paraphrases: embeddings. anytoken is for the keyword half of a hybrid search.

## Limits

- `prefixes` is crude: "company" and "computer" share `comp`. Ranking sorts it out most of the time; `match: 'all'` ignores prefixes.
- Traditional and simplified Chinese do not meet, nor do kanji and their reading. Vietnamese tones are folded, so different words can become equal.
- `C++` and `C#` both become `c`. Emoji are dropped.
- Lao, Khmer, Myanmar and Hebrew follow the same rules but were not measured.
- Changing options or version means rebuilding the index.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

MIT licence.
