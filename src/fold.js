// Character level: what a code point is, and what it becomes after normalisation and folding.
// Everything that could differ between runtimes comes from ./unicode.js; the runtime itself is only asked about
// characters that existed in Unicode 13, for which normalisation and lower-casing can no longer change.
import { DIGIT, MARK, NEWER, WORD } from './unicode.js';

const decode = (text) => {
  const numbers = text.split(' ').map((n) => parseInt(n, 36));
  const ranges = [];
  let position = 0;
  for (let i = 0; i < numbers.length; i += 2) {
    const first = position + numbers[i];
    position = first + numbers[i + 1];
    ranges.push([first, position]);
  }
  return ranges;
};

/** The range that contains the code point, or undefined. */
const find = (ranges, cp) => {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (cp < ranges[middle][0]) high = middle - 1;
    else if (cp > ranges[middle][1]) low = middle + 1;
    else return ranges[middle];
  }
  return undefined;
};

const word = decode(WORD);
const mark = decode(MARK);
const digit = decode(DIGIT);
const newer = decode(NEWER);

export const BREAK = 0;
export const SKIP = 1; // invisible: does not end a word, leaves no trace in the token
export const SOFT_BREAK = 2; // zero-width space: ends a word, but not a run of Thai or Chinese
export const EXTEND = 3; // combining mark or jamo: belongs to the character before it
export const BASE = 4;

/** Scripts written without spaces become character pairs; Hangul has spaces but is paired too. */
export const SPACED = 0;
export const HAN_KANA = 1;
export const HANGUL = 2;
export const SOUTHEAST_ASIAN = 3;

const SCRIPTS = [
  [0x0e00, 0x0eff, SOUTHEAST_ASIAN], // Thai, Lao
  [0x1000, 0x109f, SOUTHEAST_ASIAN], // Myanmar
  [0x1100, 0x11ff, HANGUL],
  [0x1780, 0x17ff, SOUTHEAST_ASIAN], // Khmer
  [0x1950, 0x19df, SOUTHEAST_ASIAN], // Tai Le, New Tai Lue
  [0x1a20, 0x1aaf, SOUTHEAST_ASIAN], // Tai Tham
  [0x2e80, 0x312f, HAN_KANA],
  [0x3130, 0x318f, HANGUL],
  [0x3190, 0x9fff, HAN_KANA],
  [0xa960, 0xa97f, HANGUL],
  [0xa9e0, 0xa9ff, SOUTHEAST_ASIAN], // Myanmar Extended-B
  [0xaa60, 0xaadf, SOUTHEAST_ASIAN], // Myanmar Extended-A, Tai Viet
  [0xac00, 0xd7ff, HANGUL],
  [0xf900, 0xfaff, HAN_KANA],
  [0x1aff0, 0x1b16f, HAN_KANA],
  [0x20000, 0x3ffff, HAN_KANA],
];

const scriptOf = (cp) => (cp < 0x0e00 ? SPACED : find(SCRIPTS, cp)?.[2] ?? SPACED);

/** Joiners, soft hyphen, direction marks, BOM, Hangul fillers. */
const isInvisible = (cp) =>
  cp === 0xad || cp === 0x200c || cp === 0x200d || cp === 0x200e || cp === 0x200f || cp === 0x61c ||
  (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2060 && cp <= 0x2064) || (cp >= 0x2066 && cp <= 0x2069) ||
  cp === 0xfeff || cp === 0x115f || cp === 0x1160 || cp === 0x3164 || cp === 0xffa0;

const isVowelOrTailJamo = (cp) => (cp > 0x1160 && cp <= 0x11ff) || (cp >= 0xd7b0 && cp <= 0xd7ff);

/** Case folding that lower-casing one character at a time does not do. */
const CASE = { ß: 'ss', ς: 'σ', ᲀ: 'в', ᲁ: 'д', ᲂ: 'о', ᲃ: 'с', ᲄ: 'т', ᲅ: 'т', ᲆ: 'ъ', ᲇ: 'ѣ', ᲈ: 'ꙋ' };

/** Letters that people replace when typing but that Unicode does not decompose. */
const LETTERS = {
  // Latin
  æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ħ: 'h', ı: 'i', ŧ: 't', ŋ: 'n', ƀ: 'b', ɨ: 'i', ʉ: 'u',
  // Arabic and Persian: alef maqsura, Farsi yeh, keheh, teh marbuta
  '\u0649': '\u064a', '\u06cc': '\u064a', '\u06a9': '\u0643', '\u0629': '\u0647',
};

const inside = (cp, first, last) => cp >= first && cp <= last;

/** Marks that writers leave out. Vowel signs of Indic and Southeast Asian scripts are never in this list. */
const isOptionalMark = (cp, base) => {
  if (inside(cp, 0x0300, 0x036f)) {
    if (!inside(base, 0x0400, 0x052f)) return true;
    // Cyrillic: a stress mark on a vowel and the dots of ё go; й, ї, ў, ѓ and ќ are letters of their own and stay.
    if (cp === 0x0300 || cp === 0x0301) return 'аеиоуыэюяіїєѣ'.includes(String.fromCodePoint(base));
    return cp === 0x0308 && base === 0x0435;
  }
  return (
    inside(cp, 0x0591, 0x05c7) || // Hebrew points
    inside(cp, 0x0610, 0x061a) || inside(cp, 0x064b, 0x065f) || cp === 0x0670 || cp === 0x0640 || // Arabic vowel signs, tatweel
    inside(cp, 0x06d6, 0x06ed) || inside(cp, 0x08d3, 0x08ff) || // Koranic marks
    inside(cp, 0x02b9, 0x02d1) || // letter-like apostrophes and length marks
    inside(cp, 0x1ab0, 0x1aff) || inside(cp, 0x1dc0, 0x1dff) || inside(cp, 0x20d0, 0x20ff) || inside(cp, 0xfe20, 0xfe2f)
  );
};

const isVariationSelector = (cp) => inside(cp, 0xfe00, 0xfe0f) || inside(cp, 0xe0100, 0xe01ef) || inside(cp, 0x180b, 0x180f);

const foldKnown = (text, foldAccents) => {
  const decomposed = text.normalize('NFKD');
  if (decomposed.includes('\u2044')) return text; // ½ must not become 12
  let result = '';
  let base = 0;
  for (const original of decomposed) {
    for (const char of CASE[original] ?? original.toLowerCase()) {
      const cp = char.codePointAt(0);
      const digits = find(digit, cp);
      if (digits) {
        result += String((cp - digits[0]) % 10);
        base = cp;
      } else if (isVariationSelector(cp) || isInvisible(cp) || !find(word, cp)) {
        continue; // the brackets of ⑴, the full stop of ⒈
      } else if (foldAccents && isOptionalMark(cp, base)) {
        continue;
      } else {
        result += (foldAccents && LETTERS[char]) || char;
        if (!find(mark, cp)) base = cp;
      }
    }
  }
  return result.normalize('NFC');
};

const foldUncached = (text, foldAccents) => {
  let result = '';
  let known = '';
  for (const char of text) {
    if (find(newer, char.codePointAt(0))) {
      result += foldKnown(known, foldAccents) + char;
      known = '';
    } else {
      known += char;
    }
  }
  return result + foldKnown(known, foldAccents);
};

const MEMORY = 5000;
const folded = { true: new Map(), false: new Map() };

/** Normalise and fold a piece of text that holds no separators. Remembers recent short pieces: words repeat. */
export const foldText = (text, foldAccents) => {
  const memory = folded[foldAccents];
  let result = memory.get(text);
  if (result === undefined) {
    result = foldUncached(text, foldAccents);
    if (text.length <= 32) {
      if (memory.size >= MEMORY) memory.clear();
      memory.set(text, result);
    }
  }
  return result;
};

const describe = (cp, foldAccents) => {
  if (isInvisible(cp) || isVariationSelector(cp)) return { kind: SKIP };
  if (cp === 0x200b) return { kind: SOFT_BREAK };
  if (!find(word, cp)) return { kind: BREAK };
  const char = String.fromCodePoint(cp);
  // Half-width voicing marks are letters in Unicode, but they modify the kana before them.
  if (find(mark, cp) || isVowelOrTailJamo(cp) || cp === 0xff9e || cp === 0xff9f) return { kind: EXTEND, char };
  const text = foldText(char, foldAccents);
  if (!text) return { kind: SKIP };
  return { kind: BASE, text, script: scriptOf(text.codePointAt(0)) };
};

// Texts use few distinct characters, so each one is looked up only once.
const caches = { true: new Map(), false: new Map() };

/** What to do with a code point: { kind, text?, script? }. */
export const lookup = (cp, foldAccents) => {
  const cache = caches[foldAccents];
  let info = cache.get(cp);
  if (!info) cache.set(cp, (info = describe(cp, foldAccents)));
  return info;
};
