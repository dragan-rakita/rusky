import type { QuizMark, QuizQuestion } from '@rusky/core';

/** Where the `meta` store keeps the tests finished on this device until the server has them. */
export const QUIZ_OUTBOX_KEY = 'quizAttempts';

export const QUESTION_LABEL: Record<QuizQuestion['kind'], string> = {
  translate: 'TRANSLATE',
  gap: 'FILL THE GAP',
  choice: 'CHOOSE',
};

export const MARK_LABEL: Record<QuizMark, string> = {
  right: 'Right',
  half: 'Half a point',
  wrong: 'Wrong',
};

/** The marks a learner can give an answer nobody else marked. */
export const SELF_MARKS: { mark: QuizMark; label: string }[] = [
  { mark: 'right', label: 'Right' },
  { mark: 'half', label: 'Half' },
  { mark: 'wrong', label: 'Wrong' },
];
