import {
  markQuizAnswer,
  type QuizAnswer,
  type QuizAttemptRequest,
  type QuizAttemptResponse,
} from '@rusky/core';
import { languageOf } from '../content/files';
import { attemptsMarkedSince, ContentProblem, quizOf, saveAttempt } from '../content/store';
import { claudeMarker, type MarkItem, type Marker } from './marker';

/** How many attempts a day Claude marks for one account; later ones are left to the learner. */
export const MARKED_PER_DAY = 40;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Stores a finished test and marks it: the app's own marks first, then Claude for the
 * translations nothing matched. Sending the same attempt again only fills in answers that
 * are still unmarked, so a mark once given stays.
 */
export async function submitAttempt(
  userId: string,
  body: QuizAttemptRequest,
  marker: Marker | null = claudeMarker(),
): Promise<QuizAttemptResponse> {
  const language = languageOf(body.language);
  if (!language) throw new ContentProblem(`Unknown language "${body.language}".`);
  const scope = { userId, language: language.code, level: body.level };
  const quiz = quizOf(scope, body.quiz);
  if (!quiz) throw new ContentProblem(`There is no test ${body.quiz}.`);
  if (body.answers.length !== quiz.questions.length) {
    throw new ContentProblem(`Test ${body.quiz} has changed since it was taken.`);
  }

  const stored = quiz.attempts.find((a) => a.id === body.id);
  const answers = quiz.questions.map((q, i): QuizAnswer => {
    const kept = stored?.answers[i];
    if (kept?.mark) return kept;
    const given = (kept?.given ?? body.answers[i].given).trim();
    const own = markQuizAnswer(q, given, language);
    if (own) return { given, mark: own, by: 'app', comment: '' };
    const self = body.answers[i].mark;
    return self
      ? { given, mark: self, by: 'self', comment: '' }
      : { given, mark: null, by: null, comment: '' };
  });

  const open = quiz.questions.flatMap((question, item): MarkItem[] =>
    question.kind === 'translate' && !answers[item].mark
      ? [{ item, question, given: answers[item].given }]
      : [],
  );
  let markedAt: number | null = null;
  if (open.length && marker && attemptsMarkedSince(userId, Date.now() - DAY_MS) < MARKED_PER_DAY) {
    const marks = await marker(language, scope.level, open);
    for (const [item, m] of marks ?? []) {
      answers[item] = { ...answers[item], mark: m.mark, by: 'claude', comment: m.comment };
    }
    if (marks) markedAt = Date.now();
  }

  const attempt = { id: body.id, finishedAt: stored?.finishedAt ?? body.finishedAt, answers };
  return { attempt, contentVersion: saveAttempt(scope, quiz.number, attempt, markedAt) };
}
