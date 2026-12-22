# Recipes

Every block here is run by the tests as it is written (if the package is installed), and the comments after
`console.log` / `print` are checked. One rule for all of them: documents and queries get the same options.

To let inflected forms meet (Russian, Polish, Turkish, Arabic, German...), replace `tokenize` by
`(text) => tokenize(text, { prefixes: true })`, in Python `lambda text: tokenize(text, prefixes=True)`.

## JavaScript

### SQLite FTS5

Keep the original text in a normal table and only the prepared text in the index. Works the same with better-sqlite3.

```js
import { DatabaseSync } from 'node:sqlite';
import { FTS5_TOKENIZER, ftsQuery, ftsText } from 'anytoken';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);
  CREATE VIRTUAL TABLE notes_fts USING fts5(body, content='', tokenize='${FTS5_TOKENIZER}');
`);
const add = (body) => {
  const { lastInsertRowid } = db.prepare('INSERT INTO notes (body) VALUES (?)').run(body);
  db.prepare('INSERT INTO notes_fts (rowid, body) VALUES (?, ?)').run(lastInsertRowid, ftsText(body));
};
const search = (query, match) => db.prepare(`
  SELECT notes.body FROM notes_fts JOIN notes ON notes.id = notes_fts.rowid
  WHERE notes_fts MATCH ? ORDER BY rank LIMIT 10
`).all(ftsQuery(query, { match })).map((row) => row.body);

['做好财务护城河', 'issue化してほしい', 'Walizka zamówiona, kod 4321'].forEach(add);

console.log(search('护城河')); // ["做好财务护城河"]
console.log(search('zamowiona "4321" OR (')); // ["Walizka zamówiona, kod 4321"]
console.log(search('财务 4321', 'all')); // []
```

`content=''` stores only the index. To delete or change a row in such a table, give FTS5 the old prepared text:
`INSERT INTO notes_fts (notes_fts, rowid, body) VALUES ('delete', ?, ?)`.
FTS5's `snippet()` and `highlight()` would show the prepared text; use `matchRanges` on the original instead.

### minisearch

```js
import MiniSearch from 'minisearch';
import { tokenize } from 'anytoken';

const index = new MiniSearch({ fields: ['text'], tokenize });
index.addAll([{ id: 1, text: 'Замена масла' }, { id: 2, text: '数据库备份' }, { id: 3, text: 'Köln trip' }]);

console.log(index.search('数据库怎么备份').map((hit) => hit.id)); // [2]
console.log(index.search('KOLN').map((hit) => hit.id)); // [3]
```

### lunr

lunr's own pipeline removes everything that is not ASCII, so it has to go. Search with `query`, because `search` has a
syntax of its own (`:`, `*`, `~`).

```js
import lunr from 'lunr';
import { tokenize } from 'anytoken';

const docs = [{ id: 1, text: 'Замена масла' }, { id: 2, text: '数据库备份' }, { id: 3, text: 'Köln trip' }];
const index = lunr(function () {
  this.pipeline.reset();
  this.searchPipeline.reset();
  this.tokenizer = (field) => tokenize(String(field ?? '')).map((token) => new lunr.Token(token));
  this.field('text');
  docs.forEach((doc) => this.add(doc));
});
const search = (text) => index.query((query) => tokenize(text).forEach((token) => query.term(token)));

console.log(search('数据库怎么备份').map((hit) => hit.ref)); // ["2"]
console.log(search('koln: ~').map((hit) => hit.ref)); // ["3"]
```

### FlexSearch

`suggest: true` matters: without it every token of the query has to be in the text.

```js
import { Index } from 'flexsearch';
import { tokenize } from 'anytoken';

const index = new Index({ tokenize: 'strict', encode: (text) => tokenize(text) });
['Замена масла', '数据库备份', 'Köln trip'].forEach((text, id) => index.add(id, text));

console.log(index.search('数据库怎么备份', { suggest: true })); // [1]
console.log(index.search('KOLN', { suggest: true })); // [2]
```

### Highlighting

```js
import { matchRanges } from 'anytoken';

const mark = (text, query) => {
  let html = '';
  let position = 0;
  const escape = (part) => part.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  for (const [start, end] of matchRanges(text, query)) {
    html += `${escape(text.slice(position, start))}<mark>${escape(text.slice(start, end))}</mark>`;
    position = end;
  }
  return html + escape(text.slice(position));
};

console.log(mark('Von Köln <-> 数据库系统', 'koln 数据库')); // "Von <mark>Köln</mark> &#60;-&#62; <mark>数据库</mark>系统"
```

## Python

### SQLite FTS5

```python
import sqlite3
from anytoken import FTS5_TOKENIZER, fts_query, fts_text

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)")
db.execute(f"CREATE VIRTUAL TABLE notes_fts USING fts5(body, content='', tokenize='{FTS5_TOKENIZER}')")
for body in ["做好财务护城河", "issue化してほしい", "Walizka zamówiona, kod 4321"]:
    row = db.execute("INSERT INTO notes (body) VALUES (?)", (body,)).lastrowid
    db.execute("INSERT INTO notes_fts (rowid, body) VALUES (?, ?)", (row, fts_text(body)))


def search(query, match="any"):
    sql = """SELECT notes.body FROM notes_fts JOIN notes ON notes.id = notes_fts.rowid
             WHERE notes_fts MATCH ? ORDER BY rank LIMIT 10"""
    return [body for (body,) in db.execute(sql, (fts_query(query, match=match),))]


print(search("issue化"))  # ['issue化してほしい']
print(search('zamowiona "4321" OR ('))  # ['Walizka zamówiona, kod 4321']
print(search("财务 4321", match="all"))  # []
```

### bm25s

```python
import bm25s
from anytoken import tokenize

docs = ["Замена масла", "数据库备份", "Köln trip"]
index = bm25s.BM25()
index.index([tokenize(doc) for doc in docs], show_progress=False)
found, scores = index.retrieve([tokenize("数据库怎么备份")], k=1, show_progress=False)

print(docs[found[0, 0]])  # 数据库备份
```

`retrieve` always returns `k` rows; those with a score of 0 share no token with the query.

### rank_bm25

```python
from rank_bm25 import BM25Okapi
from anytoken import tokenize

docs = ["Замена масла", "数据库备份", "Köln trip"]
index = BM25Okapi([tokenize(doc) for doc in docs])

print(index.get_top_n(tokenize("KOLN"), docs, n=1))  # ['Köln trip']
```
