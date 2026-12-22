# Measurements

2026-12-22, Windows 11, Node 22.20.0 (Unicode 16, ICU 77.1), Python 3.14.0, SQLite 3.50.4 (node:sqlite), minisearch 7.2.0,
lunr 2.3.9, @kurajs/search and @kurajs/tokenizers 0.1.0, PyStemmer 3.2.1, jieba.

**Method.** Known-item search: every query was written for one passage, and that passage is the only right answer.
Data: [Belebele](https://huggingface.co/datasets/facebook/belebele) (488 passages, 900 questions, parallel in all languages) and
[XQuAD](https://github.com/google-deepmind/xquad) (240 passages, 1190 questions), both CC BY-SA 4.0. XQuAD has no Polish,
Japanese and Korean. Its Chinese and Thai texts have spaces around every answer, left by the translation process; they make search look easier
than it is, so spaces between two Chinese or two Thai characters were removed. Queries go to every engine as OR of their
tokens. FTS5 queries are the quoted words of the question, for trigram all of its three-character pieces.

The length of `prefixes` (4) and the removal of the Arabic article were chosen on these data, mainly Belebele, so expect
a little less on other texts. With 900 questions the standard error is about 0.01 to 0.015.

`scripts/benchmark.js` repeats the plain BM25 rows for Belebele.

## Belebele: right passage first (precision at 1)

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[a-z0-9]+/` | .82 | .07 | .73 | .55 | .66 | .07 | .06 | .11 | .12 | .03 | .04 |
| `/[\p{L}\p{N}]+/u` | .82 | .65 | .71 | .55 | .65 | .10 | .05 | .52 | .52 | .37 | .66 |
| `Intl.Segmenter` | .81 | .65 | .71 | .55 | .57 | .85 | .78 | .54 | .78 | .61 | .67 |
| stemmer / jieba | .86 | .84 | .79 | .74 | .75 | .84 | | | | .66 | .76 |
| FTS5 unicode61 | .83 | .66 | .72 | .56 | .65 | .10 | .05 | .52 | .15 | .64 | .67 |
| FTS5 trigram | .77 | .77 | .77 | .73 | .74 | .71 | .69 | .63 | .79 | .66 | .80 |
| anytoken | .83 | .65 | .71 | .55 | .65 | .86 | .80 | .82 | .76 | .61 | .68 |
| anytoken, `singles: false` | .83 | .65 | .71 | .55 | .65 | .84 | .75 | .82 | .76 | .61 | .68 |
| anytoken, `prefixes` | .86 | .81 | .80 | .71 | .79 | .86 | .80 | .82 | .77 | .68 | .78 |

## Belebele: right passage among the first five (recall at 5)

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[a-z0-9]+/` | .92 | .07 | .84 | .71 | .81 | .08 | .07 | .12 | .12 | .04 | .04 |
| `/[\p{L}\p{N}]+/u` | .92 | .78 | .84 | .72 | .80 | .11 | .05 | .65 | .66 | .53 | .81 |
| `Intl.Segmenter` | .91 | .78 | .84 | .72 | .72 | .93 | .91 | .67 | .90 | .78 | .80 |
| stemmer / jieba | .94 | .94 | .90 | .87 | .89 | .94 | | | | .82 | .90 |
| FTS5 unicode61 | .92 | .78 | .85 | .73 | .81 | .11 | .05 | .66 | .16 | .79 | .81 |
| FTS5 trigram | .88 | .89 | .88 | .87 | .87 | .82 | .80 | .79 | .90 | .80 | .93 |
| anytoken | .92 | .78 | .84 | .73 | .80 | .94 | .92 | .91 | .87 | .79 | .82 |
| anytoken, `singles: false` | .92 | .78 | .84 | .73 | .80 | .93 | .88 | .92 | .87 | .79 | .82 |
| anytoken, `prefixes` | .94 | .91 | .90 | .86 | .90 | .94 | .92 | .91 | .87 | .83 | .91 |

Questions that get no result at all: `/[a-z0-9]+/` 87 to 96% for ru, zh, ja, ko, th, hi and ar; FTS5 unicode61 and minisearch's default
89% (zh), 95% (ja), 82 and 83% (th); anytoken 0% everywhere.

## XQuAD, MRR@10

Questions:

| | en | ru | de | tr | zh | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[\p{L}\p{N}]+/u` | .95 | .85 | .90 | .88 | .10 | .82 | .74 | .87 |
| `Intl.Segmenter` | .95 | .85 | .90 | .84 | .95 | .96 | .93 | .86 |
| stemmer / jieba | .96 | .94 | .93 | .92 | .95 | | .94 | .92 |
| FTS5 trigram | .93 | .93 | .93 | .92 | .87 | .96 | .94 | .93 |
| anytoken | .95 | .85 | .90 | .87 | .96 | .95 | .93 | .87 |
| anytoken, `prefixes` | .96 | .94 | .94 | .94 | .96 | .95 | .95 | .93 |

Short queries (619 to 836 per language): the answers themselves, at most 30 characters, found literally in exactly one passage.

| | en | ru | de | tr | zh | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[\p{L}\p{N}]+/u` | .98 | .99 | .98 | .99 | .35 | .79 | .62 | .99 |
| `Intl.Segmenter` | .97 | .98 | .98 | .97 | .98 | .97 | .99 | .99 |
| stemmer / jieba | .96 | .95 | .97 | .96 | .97 | | .97 | .97 |
| FTS5 unicode61 | .98 | .99 | .98 | .99 | .35 | .30 | .94 | .99 |
| FTS5 trigram | .90 | .91 | .88 | .89 | .88 | .96 | .93 | .94 |
| anytoken | .98 | .99 | .98 | .99 | .98 | .97 | .99 | .99 |
| anytoken, `prefixes` | .97 | .98 | .98 | .98 | .98 | .97 | .98 | .98 |

## Precision of `ftsQuery(query, { match: 'all' })`

The same short queries. Precision: share of the returned passages that contain the query literally (ignoring case). Recall: share of the
passages that contain it which are returned. unicode61 and trigram get the whole query as one quoted phrase.

| precision / recall | en | ru | de | tr | zh | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unicode61 | .93 / .96 | .98 / .99 | 1.0 / .97 | .99 / .88 | .95 / .21 | .98 / .23 | .74 / .99 | .99 / .98 |
| trigram | 1.0 / 1.0 | 1.0 / 1.0 | 1.0 / 1.0 | 1.0 / 1.0 | 1.0 / .93 | 1.0 / 1.0 | 1.0 / 1.0 | 1.0 / 1.0 |
| anytoken, `all` | .88 / .96 | .93 / 1.0 | .96 / .97 | .93 / .88 | .94 / 1.0 | .97 / 1.0 | .93 / .99 | .95 / .98 |

anytoken's `all` wants every word but not next to each other, except inside Chinese, Japanese, Korean and Thai runs. With the default `any`, 2 to
4% of what is returned contains the query literally: use it with ranking and a limit, never as a filter.

## Index size, Belebele

Index entries (distinct token per passage), in thousands:

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `Intl.Segmenter` | 28 | 30 | 31 | 29 | 27 | 31 | 34 | 27 | 38 | 33 | 30 |
| anytoken | 28 | 30 | 31 | 29 | 28 | 94 | 117 | 91 | 108 | 33 | 29 |
| anytoken, `singles: false` | 28 | 30 | 31 | 29 | 28 | 52 | 71 | 49 | 108 | 33 | 29 |
| anytoken, `prefixes` | 43 | 49 | 48 | 48 | 46 | 94 | 117 | 91 | 108 | 45 | 44 |

FTS5 index without the texts, KB:

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unicode61 | 147 | 217 | 179 | 180 | 173 | 202 | 268 | 204 | 285 | 154 | 191 |
| trigram | 703 | 836 | 812 | 803 | 755 | 680 | 690 | 651 | 824 | 759 | 682 |
| anytoken | 147 | 216 | 179 | 179 | 170 | 353 | 381 | 295 | 504 | 194 | 186 |
| anytoken, `prefixes` | 206 | 293 | 248 | 254 | 240 | 356 | 382 | 297 | 507 | 248 | 255 |

## Speed

Million characters per second, one thread, best of several runs over the Belebele passages. The machine was doing other work, so take these as orders of
magnitude.

| | en | ru | zh | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| JS `/[\p{L}\p{N}]+/u` | 93 | 33 | 32 | 32 | 26 | 21 | 34 |
| JS `Intl.Segmenter` | 4.2 | 4.4 | 1.3 | 1.7 | 2.7 | 3.1 | 3.5 |
| JS anytoken | 28 | 33 | 17 | 18 | 18 | 6.4 | 37 |
| JS anytoken, `prefixes` | 12 | 14 | 15 | 17 | 19 | 4.4 | 13 |
| Python `\w+` | 28 | 26 | 22 | 18 | 22 | 9.8 | 19 |
| Python anytoken | 4.4 | 3.9 | 2.4 | 2.4 | 2.1 | 1.0 | 3.7 |
| Python anytoken, `prefixes` | 3.5 | 3.2 | 2.4 | 1.9 | 1.6 | 0.7 | 2.1 |

## Same results in both languages

Both test suites read `fixtures/cases.json`, which also holds a checksum over every code point up to U+31FFF. Before the release, 62,850 texts
(the data above and random mixtures of letters, marks and symbols) with three sets of options gave the same tokens, offsets and FTS5
expressions in Node 22 and in Python 3.9 (Unicode 13), 3.11 (Unicode 14) and 3.14 (Unicode 16). The shared tests also pass on Node 20.
