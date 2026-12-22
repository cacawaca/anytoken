import { SOUTHEAST_ASIAN, foldText } from './fold.js';
import { scan } from './scan.js';

const DEFAULTS = { accents: 'fold', singles: true, prefixes: false, identifiers: false };
const PREFIX_LENGTH = 4;

export const readOptions = (options, extra = {}) => {
  // minisearch passes a field name as the second argument, Array.map an index: neither is a mistake.
  if (options === null || typeof options !== 'object') return { ...DEFAULTS, ...extra };
  const result = { ...DEFAULTS, ...extra };
  for (const [name, value] of Object.entries(options)) {
    if (!(name in result)) throw new TypeError(`anytoken: unknown option "${name}"`);
    if (value !== undefined) result[name] = value;
  }
  if (result.accents !== 'fold' && result.accents !== 'keep') throw new TypeError('anytoken: accents must be "fold" or "keep"');
  return result;
};

export const checkText = (text) => {
  if (typeof text !== 'string') throw new TypeError(`anytoken: text must be a string, got ${text === null ? 'null' : typeof text}`);
};

/** Arabic "the", alone or after and/with/for, is written together with its noun. */
const ARABIC_ARTICLE = /^(?:[وف]?(?:ال|بال|كال)|[وف]?لل)(?=.{3})/u;

/** The first letters of a word: what most inflected forms of it have in common. Undefined when there is nothing to add. */
export const prefixOf = (word) => {
  if (/[0-9]/.test(word)) return undefined;
  const prefix = [...word.replace(ARABIC_ARTICLE, '')].slice(0, PREFIX_LENGTH).join('');
  return prefix === word ? undefined : prefix;
};

const caseOf = (char) => {
  if (char >= '0' && char <= '9') return 'digit';
  const folded = foldText(char, false);
  if (!folded) return '';
  // foldText leaves characters newer than Unicode 13 alone, so they count as lower case on every runtime.
  return folded !== char && char.toLowerCase() !== char ? 'upper' : 'lower';
};

/** getUserName, get_user_name, HTTPServer -> [start, end] of each part, relative to the text. */
const identifierParts = (text) => {
  const cuts = [];
  let previous = '';
  let previousAt = 0;
  let index = 0;
  for (const char of text) {
    if (char === '_') {
      cuts.push([index, index + 1]);
      previous = '';
    } else {
      const now = caseOf(char);
      if (now === 'upper' && (previous === 'lower' || previous === 'digit')) cuts.push([index, index]);
      else if (now === 'lower' && previous === 'upper' && previousAt > 0 && wasUpper(text, previousAt)) cuts.push([previousAt, previousAt]);
      if (now) {
        previous = now;
        previousAt = index;
      }
    }
    index += char.length;
  }
  const parts = [];
  let start = 0;
  for (const [end, next] of [...cuts, [text.length, 0]]) {
    if (end > start) parts.push([start, end]);
    start = next;
  }
  return parts;
};

const wasUpper = (text, index) => {
  const before = text.codePointAt(index - 2) > 0xffff ? index - 2 : index - 1;
  return caseOf(String.fromCodePoint(text.codePointAt(before))) === 'upper';
};

/** Calls emit(token, start, end) for every token. */
const analyse = (text, options, emit) => {
  const foldAccents = options.accents === 'fold';

  const emitWord = (word, start, end) => {
    emit(word, start, end);
    const prefix = options.prefixes ? prefixOf(word) : undefined;
    if (prefix) emit(prefix, start, end);
  };

  scan(text, foldAccents, options.identifiers, (word, start, end) => {
    const parts = options.identifiers ? identifierParts(text.slice(start, end)) : [];
    if (parts.length < 2) return emitWord(word, start, end);
    emit(word, start, end);
    for (const [from, to] of parts) {
      const part = foldText(text.slice(start + from, start + to), foldAccents);
      if (part) emitWord(part, start + from, start + to);
    }
  }, (script, units) => {
    // A single Thai character is not a word, a single Chinese, Japanese or Korean one often is.
    const singles = units.length === 1 || (options.singles && script !== SOUTHEAST_ASIAN);
    units.forEach((unit, i) => {
      if (singles) emit(unit.text, unit.start, unit.end);
      const next = units[i + 1];
      if (next) emit(unit.text + next.text, unit.start, next.end);
    });
  });
};

export const tokenize = (text, options) => {
  checkText(text);
  const tokens = [];
  analyse(text, readOptions(options), (token) => tokens.push(token));
  return tokens;
};

export const tokenizeWithOffsets = (text, options) => {
  checkText(text);
  const tokens = [];
  analyse(text, readOptions(options), (token, start, end) => tokens.push({ token, start, end }));
  return tokens;
};

/** Where the words of the query are in the text: sorted, non-overlapping [start, end] pairs. */
export const matchRanges = (text, query, options) => {
  checkText(text);
  const settings = readOptions(options);
  // Inside a longer query a single character is no match of its own.
  const wanted = new Set(tokenize(query, { ...settings, singles: false }));
  const found = tokenizeWithOffsets(text, { ...settings, singles: true })
    .filter(({ token }) => wanted.has(token))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const ranges = [];
  for (const { start, end } of found) {
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }
  return ranges;
};
