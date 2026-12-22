"""A search tokenizer that works for any language, with the same results in Python and JavaScript."""

from ._fts5 import FTS5_TOKENIZER, fts_query, fts_text
from ._tokenize import Token, match_ranges, tokenize, tokenize_with_offsets
from ._unicode import UNICODE_VERSION

__all__ = [
    "FTS5_TOKENIZER", "Token", "UNICODE_VERSION", "fts_query", "fts_text", "match_ranges", "tokenize",
    "tokenize_with_offsets",
]  # fmt: skip
__version__ = "0.1.0"
