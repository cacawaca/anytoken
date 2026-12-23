# anytoken

![anytoken: поиск, который находит слова на любом языке](docs/cover.svg)

**Многие инструменты для памяти ИИ, RAG и заметок режут текст выражением `/[a-z0-9]+/` или `\w+`, и поиск по словам на русском, китайском, хинди или арабском молча ничего не находит.**

[English version](README.md)

anytoken превращает текст на любом языке в токены для поиска. Язык указывать не нужно, словарей и зависимостей нет,
а версии для JavaScript и Python дают одинаковые токены.

```js
import { tokenize } from 'anytoken';

console.log(tokenize('Köln, ЁЛКА, किताब')); // ["koln", "елка", "किताब"]
console.log(tokenize('数据库 v2')); // ["数", "数据", "据", "据库", "库", "v2"]
console.log(tokenize('getUserName', { identifiers: true })); // ["getusername", "get", "user", "name"]
```

```python
from anytoken import tokenize

print(tokenize("책을 İstanbul"))  # ['책', '책을', '을', 'istanbul']
```

JavaScript (Node 20+, браузеры): `npm install github:cacawaca/anytoken`
Python (3.9+): `pip install "git+https://github.com/cacawaca/anytoken#subdirectory=python"`

## Как пользоваться

Документы и запросы обрабатывайте с одинаковыми настройками. В [docs/recipes.md](docs/recipes.md) лежит проверенный тестами
код для **SQLite FTS5, minisearch, lunr, FlexSearch, bm25s, rank_bm25** и подсветки. Самый короткий вариант:
`new MiniSearch({ fields: ['text'], tokenize })`.

| JavaScript | Python | |
| --- | --- | --- |
| `tokenize(text, options)` | `tokenize(text, **options)` | список токенов |
| `tokenizeWithOffsets` | `tokenize_with_offsets` | `{ token, start, end }`; в JS позиции в UTF-16, в Python в символах Юникода |
| `matchRanges(text, query)` | `match_ranges` | что подсветить |
| `ftsText(text)`, `FTS5_TOKENIZER` | `fts_text`, `FTS5_TOKENIZER` | текст и значение `tokenize=` для таблицы FTS5 |
| `ftsQuery(query, { match })` | `fts_query(query, match=)` | выражение для `MATCH`, верное при любом вводе; `"any"`: любое слово (по умолчанию), `"all"`: все |

| Настройка | По умолчанию | |
| --- | --- | --- |
| `prefixes` | `false` | добавляет первые 4 буквы длинных слов: встречаются «машина» и «машины», Haus и Häuser. **Для русского и других языков с окончаниями включайте**, разница видна в таблице ниже |
| `singles` | `true` | добавляет отдельные китайские, японские и корейские знаки, чтобы работал запрос из одного знака (猫, 책); `false` почти вдвое уменьшает индекс для этих языков. В FTS5 не нужна: там такой знак ищется по началу токена |
| `identifiers` | `false` | добавляет части camelCase и snake_case; `userName` и `user_name` дают общий токен |
| `accents` | `"fold"` | `"keep"` сохраняет различия ö, ё и арабских огласовок |

## Что уже решено за вас

- Китайский, японский, тайский, лаосский, кхмерский, бирманский: пары соседних знаков. Тайский «знак» берётся вместе с гласными и тонами.
- Корейский: пары внутри слова, потому что частицы пишутся слитно (책 «книга», 책을, 책이). Целые слова набрали в тесте 0.58, пары 0.86.
- Диакритика убирается: Köln = Koln, Łódź = Lodz, İstanbul = istanbul = ıstanbul, Straße = strasse. **Koeln и Köln не совпадут**: замена любого «oe» на «o» испортила бы «poet» и «does».
- ё = е, потому что пишут и так и так. й и и остаются разными («мой» и «мои»), ї и ў тоже. Ударения убираются.
- Гласные знаки хинди и других индийских письменностей сохраняются всегда. Арабские и еврейские огласовки убираются, формы алифа, ى/ي и ة/ه объединяются, персидские ک/ی равны арабским.
- Любые цифры становятся 0-9. Пунктуация всегда разделяет: `1.2.3` это три токена, `don't` это `don` и `t`.
- Что считать буквой, решает встроенная таблица Юникода 16, а не среда выполнения. Символы новее Юникода 13 (Python 3.9) попадают в индекс, но регистр у них не меняется: старые среды этого не умеют.

## Есть ли польза: измерения

Поиск известного ответа: 488 отрывков и 900 вопросов, написанных людьми, одинаковых во всех языках
([Belebele](https://github.com/facebookresearch/belebele), CC BY-SA 4.0). Число в таблице: MRR@10; 1.00 значит, что нужный отрывок всегда
первый. Измерено 2026-12-22: Node 22.20 (ICU 77), SQLite 3.50.4, minisearch 7.2.0, lunr 2.3.9, @kurajs/tokenizers 0.1.0,
PyStemmer 3.2.1. FTS5, minisearch и lunr ранжируют своим BM25, остальные строки одним простым BM25 (k1 1.2, b 0.75).
**Разница меньше примерно 0.03 почти ничего не значит.**

| | en | ru | de | pl | tr | zh | ja | ko | th | hi | ar |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/[a-z0-9]+/` | .86 | .07 | .78 | .62 | .72 | .07 | .06 | .12 | .12 | .03 | .04 |
| `/[\p{L}\p{N}]+/u` | .86 | .71 | .76 | .62 | .71 | .10 | .05 | .58 | .58 | .44 | .72 |
| `Intl.Segmenter` | .85 | .71 | .76 | .62 | .64 | .88 | .83 | .60 | **.83** | .68 | .73 |
| kurajs, язык указан | .86 | .71 | .76 | .62 | .71 | .88 | .79 | .86 | .58 | .44 | .72 |
| стеммер Snowball / jieba, язык указан | .89 | **.88** | .83 | **.80** | .81 | .88 | | | | .72 | .82 |
| lunr | .75 | .05 | .72 | .44 | .59 | .05 | .00 | .04 | .12 | .03 | .02 |
| minisearch | .78 | .65 | .67 | .56 | .66 | .10 | .05 | .53 | .15 | .61 | .66 |
| minisearch + anytoken, `prefixes` | .84 | .79 | .77 | .71 | .78 | .86 | .77 | .82 | .73 | .70 | .80 |
| FTS5 unicode61 | .87 | .71 | .77 | .64 | .72 | .10 | .05 | .58 | .15 | .70 | .73 |
| FTS5 porter | **.90** | .71 | .80 | .63 | .72 | .10 | .05 | .58 | .15 | .70 | .73 |
| FTS5 trigram, все триграммы запроса через OR | .82 | .82 | .82 | .79 | .80 | .75 | .74 | .70 | **.84** | .72 | **.85** |
| **anytoken** | .87 | .70 | .76 | .63 | .72 | .89 | **.85** | .86 | .81 | .69 | .74 |
| **anytoken, `prefixes`** | .89 | .85 | **.84** | .77 | **.83** | **.90** | **.85** | **.87** | .81 | .74 | .84 |
| **anytoken FTS5, `prefixes`** | .89 | .85 | **.85** | .78 | **.84** | .88 | .82 | **.87** | .82 | **.75** | .84 |

В [docs/measurements.md](docs/measurements.md) (на английском) есть точность первого ответа, полнота в первой пятёрке, короткие
запросы, второй набор данных, размер индекса и скорость. Коротко:

- Без `prefixes` anytoken **не лучше регулярного выражения с поддержкой Юникода** для английского, русского, немецкого, польского, турецкого и арабского. Там он выигрывает только с `prefixes`.
- `prefixes` добавляет 35-65% записей в индекс и отнимает около 0.01 MRR на коротких точных запросах.
- Пары занимают место: записей примерно втрое больше, чем у `Intl.Segmenter`, для китайского, японского, корейского и тайского (примерно вдвое с `singles: false`, кроме тайского).

## Когда взять другое

- Язык известен и он один: стеммер или сегментатор для него примерно так же хорош или лучше, а индекс меньше. Для русского стеммер Snowball точнее (.88 против .85).
- Тайский или японский только в JavaScript, и важен размер индекса: `Intl.Segmenter`. (В Python его нет, а результат зависит от версии ICU.)
- Поиск подстроки («найти `abc` внутри `xabcy`»): FTS5 `trigram`. Ему нужны минимум три знака, поэтому китайские слова из двух знаков не находятся, а индекс был в 1.6-4.8 раза больше.
- Синонимы и пересказ: эмбеддинги. anytoken закрывает словесную половину гибридного поиска.

## Ограничения

- `prefixes` работает грубо: у «компания» и «компьютер» общий токен «комп». Обычно это исправляет ранжирование; `match: 'all'` начала слов не учитывает.
- Традиционные и упрощённые иероглифы не совпадают, кандзи и их чтение тоже. Вьетнамские тоны убираются, поэтому разные слова могут стать одинаковыми.
- `C++` и `C#` превращаются в `c`. Эмодзи отбрасываются.
- Лаосский, кхмерский, бирманский и иврит идут по тем же правилам, но не измерялись.
- После смены настроек или версии индекс нужно построить заново.

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Разработка ИИ-приложений** | [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

Лицензия MIT.
