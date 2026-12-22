import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as anytoken from '../src/index.js';

const { FTS5_TOKENIZER, ftsQuery, ftsText, matchRanges, tokenize, tokenizeWithOffsets } = anytoken;
const fixtures = JSON.parse(readFileSync(new URL('../fixtures/cases.json', import.meta.url), 'utf8'));
const sqlite = await import('node:sqlite').catch(() => null); // Node 22.5+

test('works as a callback: a field name or an index is not an options object', () => {
  assert.deepEqual(['Köln', 'Łódź'].map(tokenize), [['koln'], ['lodz']]);
  assert.deepEqual(tokenize('Köln', 'title'), ['koln']);
});

test('clear errors', () => {
  assert.throws(() => tokenize(undefined), /must be a string, got undefined/);
  assert.throws(() => tokenize('a', { prefix: true }), /unknown option "prefix"/);
  assert.throws(() => tokenize('a', { accents: 'none' }), /"fold" or "keep"/);
  assert.throws(() => ftsQuery('a', { match: 'some' }), /"any" or "all"/);
  assert.deepEqual(tokenize('É', { accents: undefined }), ['e']);
});

test('offsets are UTF-16 offsets that select the source', () => {
  const text = '😀 Ko\u0308ln 𠮷野家 數';
  const found = tokenizeWithOffsets(text, { singles: false }).map((t) => text.slice(t.start, t.end));
  assert.deepEqual(found, ['Ko\u0308ln', '𠮷野', '野家', '數']);
  assert.deepEqual(matchRanges(text, '野家').map(([a, b]) => text.slice(a, b)), ['野家']);
});

test('lone surrogates separate words', () => {
  assert.deepEqual(tokenize('a\ud800b\udc00'), ['a', 'b']);
});

test('tokens of a token are the token itself', () => {
  // Otherwise an index that tokenizes twice, or a library that hands tokens back, would lose words.
  for (const { text } of fixtures.tokens) {
    for (const token of tokenize(text, { singles: false })) {
      const again = tokenize(token, { singles: false });
      if (again.length === 1) assert.deepEqual(again, [token], text);
    }
  }
});

test('composed and decomposed text give the same tokens', () => {
  for (const { text } of fixtures.tokens) assert.deepEqual(tokenize(text.normalize('NFD')), tokenize(text), text);
});

test('the bug reports, searched through shared tokens', () => {
  for (const { name, text, finds } of fixtures.search) {
    const tokens = new Set(tokenize(text));
    for (const query of finds) assert.ok(tokenize(query).some((t) => tokens.has(t)), `${name}: ${query}`);
  }
});

test('the bug reports, searched in SQLite FTS5', { skip: !sqlite && 'node:sqlite is not in this Node.js' }, () => {
  for (const { name, text, finds, misses } of fixtures.search) {
    const db = new sqlite.DatabaseSync(':memory:');
    db.exec(`CREATE VIRTUAL TABLE t USING fts5(body, tokenize='${FTS5_TOKENIZER}')`);
    db.prepare('INSERT INTO t VALUES (?)').run(ftsText(text));
    const find = db.prepare('SELECT count(*) AS n FROM t WHERE t MATCH ?');
    for (const match of ['any', 'all']) {
      for (const query of finds) assert.equal(find.get(ftsQuery(query, { match })).n, 1, `${name}: ${query} (${match})`);
      for (const query of misses) assert.equal(find.get(ftsQuery(query, { match })).n, 0, `${name}: ${query} (${match})`);
    }
    db.close();
  }
});

test('a flood of marks, underscores or letters takes no more than linear time', () => {
  const started = performance.now();
  const flood = ['ก' + '\u0e48'.repeat(200_000), 'a' + '\u0301'.repeat(200_000), `a${'_'.repeat(200_000)}b`, 'aB'.repeat(100_000)];
  for (const text of flood) tokenize(text, { identifiers: true, prefixes: true });
  assert.ok(performance.now() - started < 5000);
});

test('type declarations name every export', () => {
  const types = readFileSync(new URL('../src/index.d.ts', import.meta.url), 'utf8');
  for (const name of Object.keys(anytoken)) assert.match(types, new RegExp(`export (function|const) ${name}\\b`));
});

test('Python and JavaScript carry the same Unicode tables', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/[\s"'+();=]|export|const|#.*|\/\/.*/g, '');
  const python = read('../python/anytoken/_unicode.py').replace(/^.*?UNICODE_VERSION/, 'UNICODE_VERSION');
  assert.equal(read('../src/unicode.js'), python);
});
