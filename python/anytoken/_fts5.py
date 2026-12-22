"""SQLite FTS5: the text is tokenized here and stored as words with spaces between them."""

from ._fold import SPACED
from ._scan import scan
from ._tokenize import analyse, check_accents, check_text, prefix_of

# Value for tokenize= in CREATE VIRTUAL TABLE. FTS5's "ascii" tokenizer splits prepared text at spaces and leaves all
# other scripts alone; unicode61 would cut Hindi and Thai words at their vowel signs.
FTS5_TOKENIZER = "ascii"


def _runs(text, accents, identifiers):
    """Yield (words, None, None) or (None, pairs, last character)."""
    check_text(text)
    for script, content, start, end in scan(text, check_accents(accents), identifiers):
        if script != SPACED:
            yield None, [a[0] + b[0] for a, b in zip(content, content[1:])], content[-1][0]
        elif identifiers:
            yield [token for token, _, _ in analyse(text[start:end], accents=accents, identifiers=True)], None, None
        else:
            yield [content], None, None


def fts_text(text: str, *, accents: str = "fold", prefixes: bool = False, identifiers: bool = False) -> str:
    """Text to store in an FTS5 column."""
    tokens = []
    for words, pairs, last in _runs(text, accents, identifiers):
        if words is None:
            tokens += [*pairs, last]
            continue
        for word in words:
            tokens.append(word)
            prefix = prefix_of(word) if prefixes else None
            if prefix:
                tokens.append(prefix)
    return " ".join(tokens)


def fts_query(
    query: str, *, match: str = "any", accents: str = "fold", prefixes: bool = False, identifiers: bool = False
) -> str:
    """Expression for MATCH. Contains nothing of the user's text except letters, marks and digits inside quotes."""
    if match not in ("any", "all"):
        raise ValueError('anytoken: match must be "any" or "all"')
    terms = []
    for words, pairs, last in _runs(query, accents, identifiers):
        if words is not None:
            if match == "all":
                terms.append(f'"{words[0]}"')
                continue
            for word in words:
                terms.append(f'"{word}"')
                prefix = prefix_of(word) if prefixes else None
                if prefix:
                    terms.append(f'"{prefix}"')
        elif not pairs:
            terms.append(f'"{last}"*')
        elif match == "all":
            terms.append(f'"{" ".join(pairs)}"')
        else:
            terms += [f'"{pair}"' for pair in pairs]
    return (" AND " if match == "all" else " OR ").join(dict.fromkeys(terms)) or '""'
