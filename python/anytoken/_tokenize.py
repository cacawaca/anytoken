import re
from typing import List, NamedTuple, Tuple

from ._fold import SOUTHEAST_ASIAN, SPACED, fold_text
from ._scan import scan

PREFIX_LENGTH = 4

# Arabic "the", alone or after and/with/for, is written together with its noun.
_ARABIC_ARTICLE = re.compile(r"(?:[وف]?(?:ال|بال|كال)|[وف]?لل)(?=.{3})")
_HAS_DIGIT = re.compile("[0-9]")


class Token(NamedTuple):
    token: str
    start: int
    end: int


def check_text(text):
    if not isinstance(text, str):
        raise TypeError(f"anytoken: text must be a str, got {type(text).__name__}")


def check_accents(accents):
    if accents not in ("fold", "keep"):
        raise ValueError('anytoken: accents must be "fold" or "keep"')
    return accents == "fold"


def prefix_of(word):
    """The first letters of a word: what most inflected forms of it have in common. None when there is nothing to add."""
    if _HAS_DIGIT.search(word):
        return None
    prefix = _ARABIC_ARTICLE.sub("", word, count=1)[:PREFIX_LENGTH] if word[0] in "وفابكل" else word[:PREFIX_LENGTH]
    return None if prefix == word else prefix


def _case_of(char):
    if "0" <= char <= "9":
        return "digit"
    folded = fold_text(char, False)
    if not folded:
        return ""
    # fold_text leaves characters newer than Unicode 13 alone, so they count as lower case on every runtime.
    return "upper" if folded != char and char.lower() != char else "lower"


def _identifier_parts(text):
    """getUserName, get_user_name, HTTPServer -> (start, end) of each part, relative to the text."""
    cuts = []
    previous, previous_at = "", 0
    for index, char in enumerate(text):
        if char == "_":
            cuts.append((index, index + 1))
            previous = ""
            continue
        now = _case_of(char)
        if now == "upper" and previous in ("lower", "digit"):
            cuts.append((index, index))
        elif now == "lower" and previous == "upper" and previous_at > 0 and _case_of(text[previous_at - 1]) == "upper":
            cuts.append((previous_at, previous_at))
        if now:
            previous, previous_at = now, index
    parts, start = [], 0
    for end, following in [*cuts, (len(text), 0)]:
        if end > start:
            parts.append((start, end))
        start = following
    return parts


def analyse(text, accents="fold", singles=True, prefixes=False, identifiers=False):
    """Yield (token, start, end)."""
    check_text(text)
    fold_accents = check_accents(accents)
    for script, content, start, end in scan(text, fold_accents, identifiers):
        if script == SPACED:
            parts = _identifier_parts(text[start:end]) if identifiers else ()
            yield content, start, end
            if len(parts) < 2:
                words = [(content, start, end)]
            else:
                words = [(fold_text(text[start + a:start + b], fold_accents), start + a, start + b) for a, b in parts]
                words = [word for word in words if word[0]]
            for word in words:
                if len(parts) >= 2:
                    yield word
                prefix = prefix_of(word[0]) if prefixes else None
                if prefix:
                    yield prefix, word[1], word[2]
            continue
        # A single Thai character is not a word, a single Chinese, Japanese or Korean one often is.
        emit_singles = len(content) == 1 or (singles and script != SOUTHEAST_ASIAN)
        previous = None
        for unit in content:
            if previous is not None:
                if emit_singles:
                    yield tuple(previous)
                yield previous[0] + unit[0], previous[1], unit[2]
            previous = unit
        if emit_singles:
            yield tuple(previous)


def tokenize(
    text: str, *, accents: str = "fold", singles: bool = True, prefixes: bool = False, identifiers: bool = False
) -> List[str]:
    """Search tokens of a text in any language, in text order.

    accents: "fold" lets Köln and Koln meet, "keep" does not.
    singles: also emit single Chinese, Japanese and Korean characters, so that one-character queries work.
    prefixes: also emit the first four letters of longer words, which lets inflected forms meet.
    identifiers: also emit the parts of camelCase and snake_case names.
    """
    return [
        token for token, _, _ in
        analyse(text, accents=accents, singles=singles, prefixes=prefixes, identifiers=identifiers)
    ]  # fmt: skip


def tokenize_with_offsets(
    text: str, *, accents: str = "fold", singles: bool = True, prefixes: bool = False, identifiers: bool = False
) -> List[Token]:
    """Like tokenize, with the place of each token: text[start:end]."""
    return [
        Token(*token) for token in
        analyse(text, accents=accents, singles=singles, prefixes=prefixes, identifiers=identifiers)
    ]  # fmt: skip


def match_ranges(
    text: str, query: str, *, accents: str = "fold", prefixes: bool = False, identifiers: bool = False
) -> List[Tuple[int, int]]:
    """Where the words of the query are in the text: sorted, non-overlapping (start, end) pairs."""
    options = {"accents": accents, "prefixes": prefixes, "identifiers": identifiers}
    # Inside a longer query a single character is no match of its own.
    wanted = {token for token, _, _ in analyse(query, singles=False, **options)}
    found = sorted((start, end) for token, start, end in analyse(text, singles=True, **options) if token in wanted)
    ranges = []
    for start, end in found:
        if ranges and start <= ranges[-1][1]:
            ranges[-1] = (ranges[-1][0], max(ranges[-1][1], end))
        else:
            ranges.append((start, end))
    return ranges
