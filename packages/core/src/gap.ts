import { straightApostrophes } from './languages';
import { ACUTE } from './stress';
import type { BoxGrade, Language } from './types';

/** A sentence with one part to type: `Я [чита́ю] кни́гу.`, other right answers after `|`. */
export type Gap = { before: string; answers: string[]; after: string };

export type GapResult = 'right' | 'close' | 'wrong';

const GAP = /\[([^[\]]+)\]/g;

/** The sentence split around its gap, or null unless it has exactly one non-empty `[gap]`. */
export function parseGap(sentence: string): Gap | null {
  const found = [...sentence.matchAll(GAP)];
  if (found.length !== 1 || /[[\]]/.test(sentence.replace(GAP, ''))) return null;
  const m = found[0];
  const answers = [
    ...new Set(
      m[1]
        .split('|')
        .map((a) => a.trim())
        .filter(Boolean),
    ),
  ];
  if (!answers.length) return null;
  return {
    before: sentence.slice(0, m.index),
    answers,
    after: sentence.slice(m.index + m[0].length),
  };
}

/** The sentence with its gap filled by the first answer and the brackets gone. */
export function fillGap(sentence: string): string {
  const gap = parseGap(sentence);
  return gap ? gap.before + gap.answers[0] + gap.after : sentence;
}

const OUTER = /^[\s.,!?;:…"'«»„“”()-]+|[\s.,!?;:…"'«»„“”()-]+$/g;

/**
 * What counts when comparing a typed answer: not case or outer punctuation, not stress
 * marks where the language has them, and not its equal spellings (ё as е, ß as ss, ’ as ').
 */
export function normalizeAnswer(text: string, language: Language): string {
  let t = language.stress ? text.normalize('NFD').replaceAll(ACUTE, '') : text;
  t = straightApostrophes(t.normalize('NFC').toLowerCase());
  for (const [from, to] of Object.entries(language.fold ?? {})) t = t.replaceAll(from, to);
  return t.replace(/\s+/g, ' ').replace(OUTER, '');
}

const withoutMarks = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

function editDistance(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[y.length];
}

/**
 * Right, one letter off (a typo, for answers of four letters or more), or wrong. Where
 * the language says so, a letter that only lacks its mark is wrong: schon for schön.
 */
export function checkGap(typed: string, answers: string[], language: Language): GapResult {
  const t = normalizeAnswer(typed, language);
  if (!t) return 'wrong';
  const wanted = answers.map((a) => normalizeAnswer(a, language));
  if (wanted.includes(t)) return 'right';
  const typo = (w: string) =>
    Array.from(w).length >= 4 &&
    editDistance(t, w) === 1 &&
    !(language.exactMarks && withoutMarks(t) === withoutMarks(w));
  return wanted.some(typo) ? 'close' : 'wrong';
}

export const GAP_GRADE: Record<GapResult, BoxGrade> = {
  right: 'knew',
  close: 'almost',
  wrong: 'again',
};
