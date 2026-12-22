// Text -> runs. A run is a word of a script with spaces, or a stretch of characters of a script that gets paired.
import { BASE, BREAK, EXTEND, SOFT_BREAK, SPACED, foldText, lookup } from './fold.js';

/**
 * Calls onWord(text, start, end) and onUnits(script, units) in text order; a unit is a character with its marks:
 * { text, start, end }.
 */
export const scan = (source, foldAccents, joinUnderscores, onWord, onUnits) => {
  let script = -1; // -1: outside a run
  let start = 0;
  let end = 0;
  let text = '';
  let marked = false; // the run has loose marks: fold the word as a whole, or the units that have them
  let units = [];

  const flush = () => {
    if (script === SPACED) {
      const folded = marked ? foldText(source.slice(start, end), foldAccents) : text;
      if (folded) onWord(folded, start, end);
    } else if (script > SPACED) {
      for (const unit of marked ? units : []) {
        if (unit.marked) unit.text = foldText(source.slice(unit.start, unit.end), foldAccents);
      }
      onUnits(script, units);
      units = [];
    }
    script = -1;
    text = '';
    marked = false;
  };

  for (let i = 0; i < source.length; ) {
    const cp = source.codePointAt(i);
    const next = i + (cp > 0xffff ? 2 : 1);
    const info = lookup(cp, foldAccents);
    if (info.kind === BASE) {
      if (info.script !== script) {
        flush();
        script = info.script;
        start = i;
      }
      if (script === SPACED) text += info.text;
      else units.push({ text: info.text, start: i, end: next });
      end = next;
    } else if (info.kind === EXTEND) {
      marked = script >= SPACED;
      if (script > SPACED) {
        const unit = units[units.length - 1];
        unit.end = next;
        unit.marked = true;
      }
      end = next;
    } else if (joinUnderscores && cp === 0x5f && script === SPACED) {
      marked = true;
    } else if (info.kind === BREAK || (info.kind === SOFT_BREAK && script === SPACED)) {
      flush();
    }
    i = next;
  }
  flush();
};
