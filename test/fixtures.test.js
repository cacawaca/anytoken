import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ftsQuery, ftsText, matchRanges, tokenize, tokenizeWithOffsets } from '../src/index.js';

const fixtures = JSON.parse(readFileSync(new URL('../fixtures/cases.json', import.meta.url), 'utf8'));

/** UTF-16 offset -> code point offset. */
const codePoints = (text, offset) => [...text.slice(0, offset)].length;

for (const { name, text, options, tokens, offsets } of fixtures.tokens) {
  test(`tokens: ${name}`, () => {
    assert.deepEqual(tokenize(text, options), tokens);
    const found = tokenizeWithOffsets(text, options);
    assert.deepEqual(found.map((t) => t.token), tokens);
    if (offsets) assert.deepEqual(found.map((t) => [codePoints(text, t.start), codePoints(text, t.end)]), offsets);
  });
}

test('words that must not be confused', () => {
  for (const [a, b] of fixtures.apart) assert.notDeepEqual(tokenize(a), tokenize(b), `${a} / ${b}`);
});

test('FTS5 text and queries', () => {
  for (const { text, options, stored, any, all } of fixtures.fts) {
    assert.equal(ftsText(text, options), stored);
    assert.equal(ftsQuery(text, options), any);
    assert.equal(ftsQuery(text, { ...options, match: 'all' }), all);
  }
});

test('ranges for highlighting', () => {
  for (const { text, query, options, ranges } of fixtures.ranges) {
    assert.deepEqual(matchRanges(text, query, options).map((r) => r.map((o) => codePoints(text, o))), ranges);
  }
});

test('every code point gives the same token as in the other language', () => {
  for (const [accents, expected] of Object.entries(fixtures.everyCodePoint)) {
    const hash = createHash('sha256');
    for (let cp = 0; cp < 0x32000; cp++) {
      if (cp >= 0xd800 && cp < 0xe000) continue;
      hash.update(`${cp} ${tokenize(`a${String.fromCodePoint(cp)}b`, { accents }).join(' ')}\n`);
    }
    assert.equal(hash.digest('hex'), expected, accents);
  }
});
