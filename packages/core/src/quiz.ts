import { checkGap, normalizeAnswer, parseGap } from './gap';
import { foreignScript, nativeScript } from './languages';
import type { Language, QuizAnswer, QuizMark, QuizQuestion, Side } from './types';

export const QUIZ_POINTS: Record<QuizMark, number> = { right: 1, half: 0.5, wrong: 0 };

export const MAX_QUIZ_QUESTIONS = 60;
/** How many answers a translation may list as right as typed. */
export const MAX_QUIZ_ANSWERS = 8;
/** How many wrong options a choice may have beside its right one. */
export const MAX_QUIZ_OTHERS = 5;
/** The longest answer a learner can type. */
export const MAX_QUIZ_GIVEN = 300;

/** The side a question is answered in. */
export function quizAnswerSide(q: QuizQuestion): Side {
  if (q.kind === 'translate') return q.from === 'native' ? 'target' : 'native';
  return 'target';
}

/** The answer a result shows as the right one. */
export function quizModelAnswer(q: QuizQuestion): string {
  if (q.kind === 'translate') return q.answers[0] ?? '';
  if (q.kind === 'gap') return parseGap(q.sentence)?.answers[0] ?? '';
  return q.answer;
}

/**
 * What two translations are compared by: no case, punctuation or extra spaces, and in the
 * language being learned no stress marks either, with its equal spellings as one.
 */
function sentenceKey(text: string, side: Side, language: Language): string {
  const t = side === 'target' ? normalizeAnswer(text, language) : text.normalize('NFC');
  return t
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The mark the app can give by itself, or null when someone has to read the answer: a
 * translation that matches none of the listed ones may still be right.
 */
export function markQuizAnswer(
  q: QuizQuestion,
  given: string,
  language: Language,
): QuizMark | null {
  if (!given.trim()) return 'wrong';
  if (q.kind === 'choice') return given.trim() === q.answer ? 'right' : 'wrong';
  if (q.kind === 'gap') {
    const result = checkGap(given, parseGap(q.sentence)?.answers ?? [], language);
    return result === 'close' ? 'half' : result;
  }
  const side = quizAnswerSide(q);
  const typed = sentenceKey(given, side, language);
  return q.answers.some((a) => sentenceKey(a, side, language) === typed) ? 'right' : null;
}

/** A finished test's answers with the marks the app can give. */
export function markQuiz(
  questions: QuizQuestion[],
  given: string[],
  language: Language,
): QuizAnswer[] {
  return questions.map((q, i) => {
    const text = (given[i] ?? '').trim();
    const mark = markQuizAnswer(q, text, language);
    return { given: text, mark, by: mark ? 'app' : null, comment: '' };
  });
}

/** The points of a test so far, and how many answers still wait for a mark. */
export function quizScore(answers: QuizAnswer[]): { points: number; of: number; unmarked: number } {
  let points = 0;
  let unmarked = 0;
  for (const a of answers) {
    if (a.mark) points += QUIZ_POINTS[a.mark];
    else unmarked++;
  }
  return { points, of: answers.length, unmarked };
}

/** What is wrong with a test's questions, one line each; empty when it can be saved. */
export function quizProblems(questions: QuizQuestion[], language: Language): string[] {
  const problems: string[] = [];
  if (!questions.length) problems.push('A test needs at least one question.');
  if (questions.length > MAX_QUIZ_QUESTIONS) {
    problems.push(
      `A test has at most ${MAX_QUIZ_QUESTIONS} questions; this one has ${questions.length}.`,
    );
  }
  const native = (n: number, field: string, texts: string[]) => {
    const wrong = texts.find((t) => foreignScript(t, language));
    if (wrong) {
      problems.push(
        `Question ${n}: ${field} "${wrong}" has ${foreignScript(wrong, language)} letters, but ` +
          `${language.nativeEnglish} goes in ${nativeScript(language)} script.`,
      );
    }
  };
  questions.forEach((q, i) => {
    const n = i + 1;
    if (q.kind === 'translate') {
      if (!q.prompt) problems.push(`Question ${n} has no prompt.`);
      if (!q.answers.length) problems.push(`Question ${n} has no answer.`);
      if (q.answers.length > MAX_QUIZ_ANSWERS) {
        problems.push(`Question ${n} lists more than ${MAX_QUIZ_ANSWERS} answers.`);
      }
      if (q.from === 'native') native(n, 'the prompt', [q.prompt]);
      else native(n, 'the answer', q.answers);
    } else if (q.kind === 'gap') {
      if (!parseGap(q.sentence)) {
        problems.push(
          `Question ${n}: "${q.sentence}" needs exactly one part in square brackets, like ${language.tutor.examples.gap}`,
        );
      }
      native(n, 'the translation', [q.translation]);
    } else {
      const options = [q.answer, ...q.others];
      if (!q.prompt) problems.push(`Question ${n} has no prompt.`);
      if (!q.answer) problems.push(`Question ${n} has no answer.`);
      if (!q.others.length) problems.push(`Question ${n} needs at least one wrong option.`);
      if (q.others.length > MAX_QUIZ_OTHERS) {
        problems.push(`Question ${n} has more than ${MAX_QUIZ_OTHERS} wrong options.`);
      }
      if (new Set(options).size !== options.length) {
        problems.push(`Question ${n} has the same option twice.`);
      }
    }
  });
  return problems;
}
