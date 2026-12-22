# anytoken for Python

A search tokenizer that works for any language without a language setting. Same results as the JavaScript package.

```python
from anytoken import tokenize

tokenize("Köln 数据库 किताब")  # ['koln', '数', '数据', '据', '据库', '库', 'किताब']
```

Python 3.9 or newer, no dependencies. Documentation, measurements and limits: https://github.com/cacawaca/anytoken
