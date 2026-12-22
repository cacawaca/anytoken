"""Runs the code blocks of the documentation as they are written and compares what they print with their comments."""

import contextlib
import io
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def blocks():
    for path in (ROOT.parent / "docs/recipes.md", ROOT.parent / "README.md", ROOT.parent / "README.ru.md", ROOT / "README.md"):
        text = path.read_text(encoding="utf-8")
        for number, code in enumerate(re.findall(r"^```python\n(.*?)^```", text, re.M | re.S), 1):
            yield f"{path.name} block {number}", code


def run(self, code):
    output = io.StringIO()
    scope = {}
    lines = code.rstrip().split("\n")
    # A README may show a bare expression with its value in a comment.
    if re.match(r"^(?!print)\w+\(.*\)  # ", lines[-1]):
        expression, comment = lines[-1].split("  # ", 1)
        lines[-1] = f"print({expression})  # {comment}"
    try:
        with contextlib.redirect_stdout(output):
            exec("\n".join(lines), scope)
    except ModuleNotFoundError as error:
        self.skipTest(f"not installed: {error.name}")
    finally:
        if "db" in scope:
            scope["db"].close()
    expected = re.findall(r"^print\(.*\)  # (.*)$", "\n".join(lines), re.M)
    self.assertTrue(expected)
    self.assertEqual(output.getvalue().splitlines(), expected)


class Recipes(unittest.TestCase):
    pass


for index, (name, code) in enumerate(blocks()):
    def check(self, code=code):
        run(self, code)

    check.__doc__ = name
    setattr(Recipes, f"test_{index}_{re.sub(r'[^a-zA-Z0-9]+', '_', name)}", check)


if __name__ == "__main__":
    unittest.main()
