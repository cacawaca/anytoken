// Runs the code blocks of the documentation as they are written and compares what they print with their comments.
// Packages are taken from node_modules, or from the folder named in ANYTOKEN_PACKAGES; missing ones are skipped.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { test } from 'node:test';
import * as anytoken from '../src/index.js';

const require = createRequire(process.env.ANYTOKEN_PACKAGES
  ? resolve(process.env.ANYTOKEN_PACKAGES, 'index.js')
  : import.meta.url);

const load = (name) => {
  if (name === 'anytoken') return anytoken;
  try {
    return require(name);
  } catch (error) {
    if (['MODULE_NOT_FOUND', 'ERR_UNKNOWN_BUILTIN_MODULE'].includes(error.code)) return undefined;
    throw error;
  }
};

const blocks = ['../docs/recipes.md', '../README.md', '../README.ru.md'].flatMap((file) => {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8');
  return [...text.matchAll(/^```js\r?\n([\s\S]*?)^```/gm)].map(([, code], i) => ({ name: `${file.slice(3)} block ${i + 1}`, code }));
});

test('the documentation has code to run', () => assert.ok(blocks.length >= 7));

for (const { name, code } of blocks) {
  const names = [];
  const values = [];
  const missing = [];
  const body = code.replace(/^import (.+) from '(.+)';$/gm, (_, what, from) => {
    const module = load(from);
    if (!module) missing.push(from);
    if (what.startsWith('{')) {
      for (const part of what.slice(1, -1).split(',')) {
        names.push(part.trim());
        values.push(module?.[part.trim()]);
      }
    } else {
      names.push(what);
      values.push(module?.default ?? module);
    }
    return '';
  });
  const expected = [...code.matchAll(/^console\.log\(.*\); \/\/ (.*?)\r?$/gm)].map((match) => match[1]);

  test(`${name}`, { skip: missing.length > 0 && `not installed: ${missing}` }, () => {
    assert.ok(expected.length, 'prints nothing');
    const printed = [];
    new Function(...names, 'console', body)(...values, { log: (value) => printed.push(JSON.stringify(value)) });
    assert.deepEqual(printed.map((line) => JSON.parse(line)), expected.map((line) => JSON.parse(line)));
  });
}
