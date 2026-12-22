"""Text -> runs. A run is a word of a script with spaces, or a stretch of characters of a script that gets paired."""

from ._fold import BASE, BREAK, CHARACTERS, EXTEND, SOFT_BREAK, SPACED, fold_text


def scan(source, fold_accents, join_underscores):
    """Yield (script, content, start, end) in text order.

    content is the folded word for SPACED, otherwise a list of units [text, start, end]: characters with their marks.
    """
    characters = CHARACTERS[fold_accents]
    script = -1  # -1: outside a run
    start = end = 0
    text = ""
    marked = False  # the word has loose marks, so it must be folded as a whole
    units = []

    def finish(units):
        for unit in units:
            if unit[0] is None:
                unit[0] = fold_text(source[unit[1]:unit[2]], fold_accents)
        return units

    for i, char in enumerate(source):
        kind, folded, char_script = characters[char]
        if kind == BASE:
            if char_script != script:
                if script == SPACED:
                    word = fold_text(source[start:end], fold_accents) if marked else text
                    if word:
                        yield SPACED, word, start, end
                elif script > SPACED:
                    yield script, finish(units), start, end
                    units = []
                script, start, text, marked = char_script, i, "", False
            if char_script == SPACED:
                text += folded
            else:
                units.append([folded, i, i + 1])
            end = i + 1
        elif kind == EXTEND:
            if script == SPACED:
                marked = True
            elif script > SPACED:
                units[-1][0] = None  # folded with all its marks when the run ends
                units[-1][2] = i + 1
            end = i + 1
        elif join_underscores and char == "_" and script == SPACED:
            marked = True
        elif script >= SPACED and (kind == BREAK or (kind == SOFT_BREAK and script == SPACED)):
            if script == SPACED:
                word = fold_text(source[start:end], fold_accents) if marked else text
                if word:
                    yield SPACED, word, start, end
            else:
                yield script, finish(units), start, end
                units = []
            script = -1

    if script == SPACED:
        word = fold_text(source[start:end], fold_accents) if marked else text
        if word:
            yield SPACED, word, start, end
    elif script > SPACED:
        yield script, finish(units), start, end
