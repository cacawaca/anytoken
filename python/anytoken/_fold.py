"""Character level: what a code point is, and what it becomes after normalisation and folding.

Everything that could differ between runtimes comes from _unicode.py; the runtime itself is only asked about characters
that existed in Unicode 13, for which normalisation and lower-casing can no longer change. Keep in step with src/fold.js.
"""

from bisect import bisect_right
from functools import lru_cache
from unicodedata import normalize

from ._unicode import DIGIT, MARK, NEWER, WORD


class _Ranges:
    def __init__(self, pairs):
        self.firsts = [first for first, _ in pairs]
        self.lasts = [last for _, last in pairs]

    @classmethod
    def decode(cls, text):
        numbers = [int(n, 36) for n in text.split(" ")]
        pairs, position = [], 0
        for gap, length in zip(numbers[::2], numbers[1::2]):
            first = position + gap
            position = first + length
            pairs.append((first, position))
        return cls(pairs)

    def find(self, cp):
        """Index of the range that contains the code point, or -1."""
        index = bisect_right(self.firsts, cp) - 1
        return index if index >= 0 and cp <= self.lasts[index] else -1

    def __contains__(self, cp):
        return self.find(cp) >= 0


_word = _Ranges.decode(WORD)
_mark = _Ranges.decode(MARK)
_digit = _Ranges.decode(DIGIT)
_newer = _Ranges.decode(NEWER)

BREAK = 0
SKIP = 1  # invisible: does not end a word, leaves no trace in the token
SOFT_BREAK = 2  # zero-width space: ends a word, but not a run of Thai or Chinese
EXTEND = 3  # combining mark or jamo: belongs to the character before it
BASE = 4

# Scripts written without spaces become character pairs; Hangul has spaces but is paired too.
SPACED = 0
HAN_KANA = 1
HANGUL = 2
SOUTHEAST_ASIAN = 3

_SCRIPT_TABLE = [
    (0x0E00, 0x0EFF, SOUTHEAST_ASIAN),  # Thai, Lao
    (0x1000, 0x109F, SOUTHEAST_ASIAN),  # Myanmar
    (0x1100, 0x11FF, HANGUL),
    (0x1780, 0x17FF, SOUTHEAST_ASIAN),  # Khmer
    (0x1950, 0x19DF, SOUTHEAST_ASIAN),  # Tai Le, New Tai Lue
    (0x1A20, 0x1AAF, SOUTHEAST_ASIAN),  # Tai Tham
    (0x2E80, 0x312F, HAN_KANA),
    (0x3130, 0x318F, HANGUL),
    (0x3190, 0x9FFF, HAN_KANA),
    (0xA960, 0xA97F, HANGUL),
    (0xA9E0, 0xA9FF, SOUTHEAST_ASIAN),  # Myanmar Extended-B
    (0xAA60, 0xAADF, SOUTHEAST_ASIAN),  # Myanmar Extended-A, Tai Viet
    (0xAC00, 0xD7FF, HANGUL),
    (0xF900, 0xFAFF, HAN_KANA),
    (0x1AFF0, 0x1B16F, HAN_KANA),
    (0x20000, 0x3FFFF, HAN_KANA),
]
_scripts = _Ranges([row[:2] for row in _SCRIPT_TABLE])


def _script_of(cp):
    index = _scripts.find(cp)
    return SPACED if index < 0 else _SCRIPT_TABLE[index][2]


# Joiners, soft hyphen, direction marks, BOM, Hangul fillers.
_INVISIBLE = {
    0xAD, 0x200C, 0x200D, 0x200E, 0x200F, 0x61C, *range(0x202A, 0x202F), *range(0x2060, 0x2065),
    *range(0x2066, 0x206A), 0xFEFF, 0x115F, 0x1160, 0x3164, 0xFFA0,
}  # fmt: skip


def _is_vowel_or_tail_jamo(cp):
    return 0x1160 < cp <= 0x11FF or 0xD7B0 <= cp <= 0xD7FF


# Case folding that lower-casing one character at a time does not do.
_CASE = {
    "ß": "ss", "ς": "σ", "ᲀ": "в", "ᲁ": "д", "ᲂ": "о", "ᲃ": "с", "ᲄ": "т", "ᲅ": "т", "ᲆ": "ъ", "ᲇ": "ѣ", "ᲈ": "ꙋ",
}  # fmt: skip

# Letters that people replace when typing but that Unicode does not decompose.
_LETTERS = {
    # Latin
    "æ": "ae", "œ": "oe", "ø": "o", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ħ": "h", "ı": "i", "ŧ": "t", "ŋ": "n",
    "ƀ": "b", "ɨ": "i", "ʉ": "u",
    # Arabic and Persian: alef maqsura, Farsi yeh, keheh, teh marbuta
    "\u0649": "\u064a", "\u06cc": "\u064a", "\u06a9": "\u0643", "\u0629": "\u0647",
}  # fmt: skip


def _is_optional_mark(cp, base):
    """Marks that writers leave out. Vowel signs of Indic and Southeast Asian scripts are never among them."""
    if 0x0300 <= cp <= 0x036F:
        if not 0x0400 <= base <= 0x052F:
            return True
        # Cyrillic: a stress mark on a vowel and the dots of ё go; й, ї, ў, ѓ and ќ are letters of their own and stay.
        if cp in (0x0300, 0x0301):
            return chr(base) in "аеиоуыэюяіїєѣ"
        return cp == 0x0308 and base == 0x0435
    return (
        0x0591 <= cp <= 0x05C7  # Hebrew points
        or 0x0610 <= cp <= 0x061A or 0x064B <= cp <= 0x065F or cp in (0x0670, 0x0640)  # Arabic vowel signs, tatweel
        or 0x06D6 <= cp <= 0x06ED or 0x08D3 <= cp <= 0x08FF  # Koranic marks
        or 0x02B9 <= cp <= 0x02D1  # letter-like apostrophes and length marks
        or 0x1AB0 <= cp <= 0x1AFF or 0x1DC0 <= cp <= 0x1DFF or 0x20D0 <= cp <= 0x20FF or 0xFE20 <= cp <= 0xFE2F
    )  # fmt: skip


def _is_variation_selector(cp):
    return 0xFE00 <= cp <= 0xFE0F or 0xE0100 <= cp <= 0xE01EF or 0x180B <= cp <= 0x180F


def _fold_known(text, fold_accents):
    decomposed = normalize("NFKD", text)
    if "\u2044" in decomposed:
        return text  # ½ must not become 12
    result = []
    base = 0
    for original in decomposed:
        for char in _CASE.get(original) or original.lower():
            cp = ord(char)
            digits = _digit.find(cp)
            if digits >= 0:
                result.append(str((cp - _digit.firsts[digits]) % 10))
                base = cp
            elif _is_variation_selector(cp) or cp in _INVISIBLE or cp not in _word:
                continue  # the brackets of ⑴, the full stop of ⒈
            elif fold_accents and _is_optional_mark(cp, base):
                continue
            else:
                result.append(_LETTERS.get(char, char) if fold_accents else char)
                if cp not in _mark:
                    base = cp
    return normalize("NFC", "".join(result))


@lru_cache(maxsize=5000)
def _fold_short(text, fold_accents):
    return _fold_uncached(text, fold_accents)


def fold_text(text, fold_accents):
    """Normalise and fold a piece of text that holds no separators. Remembers recent short pieces: words repeat."""
    return _fold_short(text, fold_accents) if len(text) <= 32 else _fold_uncached(text, fold_accents)


def _fold_uncached(text, fold_accents):
    result = known = ""
    for char in text:
        if ord(char) in _newer:
            result += _fold_known(known, fold_accents) + char
            known = ""
        else:
            known += char
    return result + _fold_known(known, fold_accents)


def _describe(char, fold_accents):
    cp = ord(char)
    if cp in _INVISIBLE or _is_variation_selector(cp):
        return SKIP, "", SPACED
    if cp == 0x200B:
        return SOFT_BREAK, "", SPACED
    if cp not in _word:
        return BREAK, "", SPACED
    # Half-width voicing marks are letters in Unicode, but they modify the kana before them.
    if cp in _mark or _is_vowel_or_tail_jamo(cp) or cp in (0xFF9E, 0xFF9F):
        return EXTEND, "", SPACED
    text = fold_text(char, fold_accents)
    if not text:
        return SKIP, "", SPACED
    return BASE, text, _script_of(ord(text[0]))


class Characters(dict):
    """char -> (kind, folded text, script). Texts use few distinct characters, so each one is looked up only once."""

    def __init__(self, fold_accents):
        super().__init__()
        self.fold_accents = fold_accents

    def __missing__(self, char):
        info = self[char] = _describe(char, self.fold_accents)
        return info


CHARACTERS = {True: Characters(True), False: Characters(False)}
