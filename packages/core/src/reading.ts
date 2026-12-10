import { normalizeAnswer } from './gap';
import { splitArticle } from './languages';
import type { Language, WordCard } from './types';

/** A form in a reading linked to the word it is a form of: `{кни́гу|кни́га}`. */
export const READING_LINK = /\{([^{}|]+)\|([^{}|]+)\}/g;

/** A stretch of a reading: plain text, or the text of one of the level's words. */
export type ReadingRun = { text: string; wordId?: string };

/** A reading cut into paragraphs, each paragraph into lines, each line into runs. */
export type ReadingParts = {
  paragraphs: ReadingRun[][][];
  /** Distinct words of the text that are not in the level, as written there. */
  unknown: string[];
  /** Links whose word is not in the level: `кни́гу|кни́га`. */
  broken: string[];
};

const WORD = /[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu;
/** Where the language elides, an apostrophe ends a word: `dell'amico` is `dell'` and `amico`. */
const ELIDED_WORD = /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*['’]?/gu;
const MAX_PHRASE = 6;

const lookupKey = (text: string, language: Language) =>
  normalizeAnswer(text.replace(/\.\.\.|…/g, ' '), language);

/**
 * Every way a word can appear in a text as it is saved: each of its forms split by `/`
 * (`мой / моя́`), and a noun (a word with a gender) also without its article (`der Tisch` as
 * `Tisch`).
 */
function wordIndex(words: readonly WordCard[], language: Language) {
  const index = new Map<string, string>();
  let longest = 1;
  const add = (text: string, id: string) => {
    const key = lookupKey(text, language);
    if (!key || index.has(key)) return;
    index.set(key, id);
    longest = Math.max(longest, key.split(' ').length);
  };
  for (const w of words) {
    for (const form of w.target.split('/')) {
      add(form, w.id);
      const noun = w.gender ? splitArticle(form.trim(), language) : null;
      if (noun) add(noun.rest, w.id);
    }
  }
  return { index, longest: Math.min(longest, MAX_PHRASE) };
}

/**
 * A reading's text with the level's words found in it: a link names its word, and words
 * written as saved, phrases of several words included, are found by themselves, the
 * longest phrase first. What is neither stays plain text.
 */
export function readingParts(
  text: string,
  words: readonly WordCard[],
  language: Language,
): ReadingParts {
  const { index, longest } = wordIndex(words, language);
  const unknown = new Map<string, string>();
  const broken: string[] = [];

  function line(source: string): ReadingRun[] {
    const runs: ReadingRun[] = [];
    const plain = (t: string) => {
      if (!t) return;
      const last = runs[runs.length - 1];
      if (last && !last.wordId) last.text += t;
      else runs.push({ text: t });
    };
    const free = (part: string) => {
      const tokens = [...part.matchAll(language.elision ? ELIDED_WORD : WORD)];
      let at = 0;
      for (let i = 0; i < tokens.length;) {
        let n = Math.min(longest, tokens.length - i);
        for (; n > 0; n--) {
          const end = tokens[i + n - 1].index + tokens[i + n - 1][0].length;
          const id = index.get(lookupKey(part.slice(tokens[i].index, end), language));
          if (!id) continue;
          plain(part.slice(at, tokens[i].index));
          runs.push({ text: part.slice(tokens[i].index, end), wordId: id });
          at = end;
          break;
        }
        if (n === 0) {
          const key = lookupKey(tokens[i][0], language);
          if (!unknown.has(key)) unknown.set(key, tokens[i][0]);
        }
        i += Math.max(n, 1);
      }
      plain(part.slice(at));
    };

    let at = 0;
    for (const m of source.matchAll(READING_LINK)) {
      free(source.slice(at, m.index));
      const id = index.get(lookupKey(m[2], language));
      if (id) runs.push({ text: m[1], wordId: id });
      else {
        broken.push(`${m[1]}|${m[2]}`);
        plain(m[1]);
      }
      at = m.index + m[0].length;
    }
    free(source.slice(at));
    return runs;
  }

  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim().split('\n').map(line));
  return { paragraphs, unknown: [...unknown.values()], broken };
}

/** A reading's text without its links, as it reads. */
export function readingPlainText(text: string): string {
  return text.replace(READING_LINK, '$1');
}
