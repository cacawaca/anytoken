import hashlib
import json
import sqlite3
import sys
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import anytoken  # noqa: E402

FIXTURES = json.loads((ROOT.parent / "fixtures/cases.json").read_text(encoding="utf-8"))


class Shared(unittest.TestCase):
    def test_tokens(self):
        for case in FIXTURES["tokens"]:
            with self.subTest(case["name"]):
                # Written as a surrogate pair in JSON, one character here, so code point offsets agree.
                options = case.get("options", {})
                self.assertEqual(anytoken.tokenize(case["text"], **options), case["tokens"])
                found = anytoken.tokenize_with_offsets(case["text"], **options)
                self.assertEqual([t.token for t in found], case["tokens"])
                if "offsets" in case:
                    self.assertEqual([[t.start, t.end] for t in found], case["offsets"])

    def test_apart(self):
        for a, b in FIXTURES["apart"]:
            self.assertNotEqual(anytoken.tokenize(a), anytoken.tokenize(b))

    def test_fts5_text_and_queries(self):
        for case in FIXTURES["fts"]:
            options = case.get("options", {})
            self.assertEqual(anytoken.fts_text(case["text"], **options), case["stored"])
            self.assertEqual(anytoken.fts_query(case["text"], **options), case["any"])
            self.assertEqual(anytoken.fts_query(case["text"], match="all", **options), case["all"])

    def test_ranges(self):
        for case in FIXTURES["ranges"]:
            found = anytoken.match_ranges(case["text"], case["query"], **case.get("options", {}))
            self.assertEqual([list(r) for r in found], case["ranges"])

    def test_every_code_point(self):
        for accents, expected in FIXTURES["everyCodePoint"].items():
            digest = hashlib.sha256()
            for cp in range(0x32000):
                if not 0xD800 <= cp < 0xE000:
                    digest.update(f"{cp} {' '.join(anytoken.tokenize(f'a{chr(cp)}b', accents=accents))}\n".encode())
            self.assertEqual(digest.hexdigest(), expected, accents)


def fts5_available():
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE VIRTUAL TABLE t USING fts5(x)")
        return True
    except sqlite3.OperationalError:
        return False
    finally:
        db.close()


class Search(unittest.TestCase):
    """The examples of the bug reports, as real searches."""

    @unittest.skipUnless(fts5_available(), "this SQLite has no FTS5")
    def test_fts5(self):
        for case in FIXTURES["search"]:
            db = sqlite3.connect(":memory:")
            db.execute(f"CREATE VIRTUAL TABLE t USING fts5(body, tokenize='{anytoken.FTS5_TOKENIZER}')")
            db.execute("INSERT INTO t VALUES (?)", (anytoken.fts_text(case["text"]),))
            for match in ("any", "all"):
                def count(query, match=match):
                    expression = anytoken.fts_query(query, match=match)
                    return db.execute("SELECT count(*) FROM t WHERE t MATCH ?", (expression,)).fetchone()[0]

                for query in case["finds"]:
                    self.assertEqual(count(query), 1, (case["name"], query, match))
                for query in case["misses"]:
                    self.assertEqual(count(query), 0, (case["name"], query, match))
            db.close()

    @unittest.skipUnless(fts5_available(), "this SQLite has no FTS5")
    def test_fts5_query_is_always_valid(self):
        db = sqlite3.connect(":memory:")
        db.execute(f"CREATE VIRTUAL TABLE t USING fts5(body, tokenize='{anytoken.FTS5_TOKENIZER}')")
        for cp in (*range(0x700), *range(0x2000, 0x2100), *range(0x3000, 0x3100)):
            for text in (chr(cp), f'"{chr(cp)}* NOT ', f"a{chr(cp)}字"):
                for match in ("any", "all"):
                    db.execute("SELECT * FROM t WHERE t MATCH ?", (anytoken.fts_query(text, match=match),)).fetchall()
        db.close()

    def test_shared_token(self):
        for case in FIXTURES["search"]:
            text = set(anytoken.tokenize(case["text"]))
            for query in case["finds"]:
                self.assertTrue(text & set(anytoken.tokenize(query)), (case["name"], query))


class Arguments(unittest.TestCase):
    def test_errors(self):
        with self.assertRaises(TypeError):
            anytoken.tokenize(None)
        with self.assertRaises(TypeError):
            anytoken.tokenize(b"bytes")
        with self.assertRaises(ValueError):
            anytoken.tokenize("a", accents="none")
        with self.assertRaises(ValueError):
            anytoken.fts_query("a", match="some")

    def test_lone_surrogate_is_a_separator(self):
        self.assertEqual(anytoken.tokenize("a\ud800b"), ["a", "b"])

    def test_flood_takes_linear_time(self):
        started = time.perf_counter()
        for text in ("ก" + "\u0e48" * 100_000, "a" + "\u0301" * 100_000, "a" + "_" * 100_000 + "b", "aB" * 50_000):
            anytoken.tokenize(text, identifiers=True, prefixes=True)
        self.assertLess(time.perf_counter() - started, 10)


if __name__ == "__main__":
    unittest.main()
