// Known-item search: each question should bring up the passage it was written for.
// Usage: node scripts/benchmark.js <folder with Belebele .jsonl files> [eng_Latn rus_Cyrl ...]
// Data (CC BY-SA 4.0): https://huggingface.co/datasets/facebook/belebele/tree/main/data
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokenize } from '../src/index.js';

const [folder, ...chosen] = process.argv.slice(2);
if (!folder) {
  console.error('usage: node scripts/benchmark.js <folder with Belebele .jsonl files> [language ...]');
  process.exit(2);
}
const languages = chosen.length ? chosen
  : 'eng_Latn rus_Cyrl deu_Latn pol_Latn tur_Latn zho_Hans jpn_Jpan kor_Hang tha_Thai hin_Deva arb_Arab'.split(' ');
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const tokenizers = {
  '[a-z0-9]+': (text) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [],
  '[\\p{L}\\p{N}]+': (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [],
  'Intl.Segmenter': (text) => [...segmenter.segment(text)].filter((s) => s.isWordLike).map((s) => s.segment.toLowerCase()),
  anytoken: (text) => tokenize(text),
  'anytoken, singles: false': (text) => tokenize(text, { singles: false }),
  'anytoken, prefixes: true': (text) => tokenize(text, { prefixes: true }),
};

/** BM25 with the usual k1 = 1.2, b = 0.75. */
const buildIndex = (docs, split) => {
  const postings = new Map();
  const lengths = docs.map((doc, id) => {
    const counts = new Map();
    const tokens = split(doc);
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    for (const [token, count] of counts) {
      if (!postings.has(token)) postings.set(token, []);
      postings.get(token).push([id, count]);
    }
    return tokens.length;
  });
  const average = lengths.reduce((a, b) => a + b, 0) / docs.length || 1;
  const search = (query) => {
    const scores = new Map();
    for (const token of new Set(split(query))) {
      const list = postings.get(token) ?? [];
      const idf = Math.log(1 + (docs.length - list.length + 0.5) / (list.length + 0.5));
      for (const [id, count] of list) {
        const score = (idf * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * lengths[id]) / average));
        scores.set(id, (scores.get(id) ?? 0) + score);
      }
    }
    return [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
  };
  return { search, size: [...postings.values()].reduce((sum, list) => sum + list.length, 0) };
};

for (const language of languages) {
  const file = join(folder, `${language}.jsonl`);
  if (!existsSync(file)) {
    console.error(`skipped: ${file} not found`);
    continue;
  }
  const docs = [];
  const questions = [];
  const ids = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n').filter((l) => l.trim())) {
    const { flores_passage: passage, question } = JSON.parse(line);
    if (!ids.has(passage)) ids.set(passage, docs.push(passage) - 1);
    questions.push([question, ids.get(passage)]);
  }
  console.log(`\n${language}: ${docs.length} passages, ${questions.length} questions`);
  for (const [name, split] of Object.entries(tokenizers)) {
    const index = buildIndex(docs, split);
    let first = 0;
    let five = 0;
    let reciprocal = 0;
    for (const [question, answer] of questions) {
      const rank = index.search(question).indexOf(answer) + 1;
      if (rank === 1) first++;
      if (rank >= 1 && rank <= 5) five++;
      if (rank >= 1 && rank <= 10) reciprocal += 1 / rank;
    }
    const share = (n) => (n / questions.length).toFixed(2);
    console.log(`${name.padEnd(26)} P@1 ${share(first)}  R@5 ${share(five)}  MRR@10 ${share(reciprocal)}  postings ${index.size}`);
  }
}
