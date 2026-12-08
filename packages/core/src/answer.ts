import { checkGap, GAP_GRADE, type GapResult } from './gap';
import { splitArticle } from './languages';
import type { BoxGrade, Language, WordCard } from './types';

/** A typed word: as a gap is checked, or a noun right but without its article. */
export type AnswerResult = GapResult | 'article';

export const ANSWER_GRADE: Record<AnswerResult, BoxGrade> = { ...GAP_GRADE, article: 'almost' };

/** A word's placeholders (`Меня́ зову́т ...`) and the slashes between its forms are not typed. */
const loosen = (text: string) => text.replace(/\.\.\.|…|\//g, ' ');

/** The target side of a word as the learner typed it, checked as a gap answer is. */
export function checkWord(typed: string, word: WordCard, language: Language): AnswerResult {
  const t = loosen(typed);
  const result = checkGap(t, [loosen(word.target)], language);
  if (result !== 'wrong' || !word.gender) return result;
  const noun = splitArticle(word.target.trim(), language);
  return noun && checkGap(t, [loosen(noun.rest)], language) === 'right' ? 'article' : result;
}
