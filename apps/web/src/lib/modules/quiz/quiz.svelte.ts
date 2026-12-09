import {
  markQuiz,
  type Quiz,
  type QuizAttempt,
  type QuizAttemptRequest,
  type QuizAttemptResponse,
  type QuizMark,
} from '@rusky/core';
import { auth } from '../auth/auth.svelte';
import { content } from '../content/content.svelte';
import { openRuskyDb } from '../progress/db';
import { newId } from '../progress/progress.svelte';
import { QUIZ_OUTBOX_KEY } from './constants';

class QuizStore {
  /** Tests finished on this device that the downloaded content does not show yet. */
  outbox = $state.raw<LocalAttempt[]>([]);
  uploading = $state(false);

  #again = false;

  async load() {
    try {
      const db = await openRuskyDb();
      this.outbox = ((await db.get('meta', QUIZ_OUTBOX_KEY)) as LocalAttempt[] | undefined) ?? [];
    } catch (e) {
      console.error('Could not read the saved tests', e);
    }
  }

  async #keep(outbox: LocalAttempt[]) {
    this.outbox = outbox;
    try {
      const db = await openRuskyDb();
      await db.put('meta', outbox, QUIZ_OUTBOX_KEY);
    } catch (e) {
      console.error('Could not save a test', e);
    }
  }

  /** Every attempt at a test of the open level, oldest first, this device's own included. */
  attemptsOf(quiz: Quiz): ShownAttempt[] {
    const { language, level } = content.level;
    const stored = quiz.attempts.map((a) => a.id);
    // What this device changed since the server stored it shows as the device has it.
    const local = this.outbox.filter(
      (a) =>
        a.language === language &&
        a.level === level &&
        a.quiz === quiz.number &&
        !(a.sent && stored.includes(a.id)),
    );
    const own = local.map((a) => a.id);
    const shown: ShownAttempt[] = [
      ...quiz.attempts.filter((a) => !own.includes(a.id)).map((a) => ({ ...a, waiting: false })),
      ...local.map(({ id, finishedAt, answers, sent }) => ({
        id,
        finishedAt,
        answers,
        waiting: !sent,
      })),
    ];
    return shown.sort((a, b) => a.finishedAt - b.finishedAt);
  }

  /** Marks what the device can, keeps the attempt and hands it in. */
  finish(quiz: Quiz, given: string[]) {
    const { language, level } = content.level;
    const attempt: LocalAttempt = {
      id: newId(),
      finishedAt: Date.now(),
      answers: markQuiz(quiz.questions, given, content.language),
      language,
      level,
      quiz: quiz.number,
      sent: false,
    };
    void this.#keep([...this.outbox, attempt]).then(() => this.upload());
  }

  /** The learner's own mark for an answer nobody else marked. */
  selfMark(quiz: Quiz, attempt: QuizAttempt, index: number, mark: QuizMark) {
    const { language, level } = content.level;
    const marked: LocalAttempt = {
      id: attempt.id,
      finishedAt: attempt.finishedAt,
      answers: attempt.answers.map((a, i) => (i === index ? { ...a, mark, by: 'self' } : a)),
      language,
      level,
      quiz: quiz.number,
      sent: false,
    };
    void this.#keep([...this.outbox.filter((a) => a.id !== attempt.id), marked]).then(() =>
      this.upload(),
    );
  }

  /** Hands in what the server does not have, and takes back the marks it gives. */
  async upload() {
    if (!auth.user || !navigator.onLine) return;
    if (this.uploading) {
      this.#again = true;
      return;
    }
    this.uploading = true;
    try {
      for (const a of this.outbox.filter((x) => !x.sent)) {
        const body: QuizAttemptRequest = {
          language: a.language,
          level: a.level,
          quiz: a.quiz,
          id: a.id,
          finishedAt: a.finishedAt,
          answers: a.answers.map((x) => ({
            given: x.given,
            mark: x.by === 'self' ? x.mark : null,
          })),
        };
        const res = await fetch('/api/quizzes/attempts', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        });
        if (res.status === 409) {
          await this.#keep(this.outbox.filter((x) => x !== a));
          continue;
        }
        if (!res.ok) break;
        const { attempt, contentVersion } = (await res.json()) as QuizAttemptResponse;
        // An entry marked by the learner while this one was on its way goes up next.
        await this.#keep(this.outbox.map((x) => (x === a ? { ...a, ...attempt, sent: true } : x)));
        await content.refresh(contentVersion);
      }
      const stored = new Set(
        Object.values(content.levels).flatMap((l) =>
          (l.quizzes ?? []).flatMap((q) => q.attempts.map((x) => x.id)),
        ),
      );
      const left = this.outbox.filter((a) => !a.sent || !stored.has(a.id));
      if (left.length !== this.outbox.length) await this.#keep(left);
    } catch (e) {
      console.error('Could not hand in a test', e);
    } finally {
      this.uploading = false;
    }
    if (this.#again) {
      this.#again = false;
      await this.upload();
    }
  }
}

export const quizzes = new QuizStore();
