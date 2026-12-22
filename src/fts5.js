// SQLite FTS5: the text is tokenized here and stored as words with spaces between them.
import { SPACED } from './fold.js';
import { scan } from './scan.js';
import { checkText, prefixOf, readOptions, tokenize } from './tokenize.js';

/**
 * Value for tokenize= in CREATE VIRTUAL TABLE. FTS5's "ascii" tokenizer splits prepared text at spaces and leaves all
 * other scripts alone; unicode61 would cut Hindi and Thai words at their vowel signs.
 */
export const FTS5_TOKENIZER = 'ascii';

const runsOf = (text, options) => {
  const runs = [];
  scan(text, options.accents === 'fold', options.identifiers,
    (word, start, end) => runs.push({
      script: SPACED,
      words: options.identifiers ? tokenize(text.slice(start, end), { ...options, prefixes: false }) : [word],
    }),
    (script, units) => runs.push({
      script,
      pairs: units.slice(1).map((unit, i) => units[i].text + unit.text),
      last: units[units.length - 1].text,
    }));
  return runs;
};

const ftsOptions = (options, extra) => {
  const { singles, ...settings } = readOptions(options, extra); // single characters are found with a prefix query instead
  return settings;
};

/** Text to store in an FTS5 column. */
export const ftsText = (text, options) => {
  checkText(text);
  const settings = ftsOptions(options);
  const tokens = [];
  for (const run of runsOf(text, settings)) {
    if (run.script !== SPACED) tokens.push(...run.pairs, run.last);
    else for (const word of run.words) {
      tokens.push(word);
      const prefix = settings.prefixes && prefixOf(word);
      if (prefix) tokens.push(prefix);
    }
  }
  return tokens.join(' ');
};

/** Expression for MATCH. Never contains anything of the user's text except letters, marks and digits inside quotes. */
export const ftsQuery = (query, options) => {
  checkText(query);
  const { match, ...settings } = ftsOptions(options, { match: 'any' });
  if (match !== 'any' && match !== 'all') throw new TypeError('anytoken: match must be "any" or "all"');
  const terms = new Set();
  for (const run of runsOf(query, settings)) {
    if (run.script === SPACED) {
      if (match === 'all') terms.add(`"${run.words[0]}"`);
      else for (const word of run.words) {
        terms.add(`"${word}"`);
        const prefix = settings.prefixes && prefixOf(word);
        if (prefix) terms.add(`"${prefix}"`);
      }
    } else if (!run.pairs.length) terms.add(`"${run.last}"*`);
    else if (match === 'all') terms.add(`"${run.pairs.join(' ')}"`);
    else for (const pair of run.pairs) terms.add(`"${pair}"`);
  }
  return terms.size ? [...terms].join(match === 'all' ? ' AND ' : ' OR ') : '""';
};
