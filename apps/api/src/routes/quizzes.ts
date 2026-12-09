import { Hono } from 'hono';
import { z } from 'zod';
import { isLevel, MAX_QUIZ_GIVEN, MAX_QUIZ_QUESTIONS } from '@rusky/core';
import { ContentProblem } from '../content/store';
import { submitAttempt } from '../quiz/attempts';
import type { AppEnv } from '../types';

const attemptBody = z.object({
  language: z.string().min(2).max(3),
  level: z.string().refine(isLevel),
  quiz: z.number().int().positive(),
  id: z.string().min(1).max(64),
  finishedAt: z.number().int().positive(),
  answers: z
    .array(
      z.object({
        given: z.string().max(MAX_QUIZ_GIVEN),
        mark: z.enum(['right', 'half', 'wrong']).nullish(),
      }),
    )
    .min(1)
    .max(MAX_QUIZ_QUESTIONS),
});

/** A finished test comes in, and goes back marked as far as it can be. */
export const quizzes = new Hono<AppEnv>().post('/attempts', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Sign in to save a test' }, 401);

  const parsed = attemptBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`);
    return c.json({ error: 'Invalid test attempt', issues }, 400);
  }
  try {
    return c.json(await submitAttempt(user.id, parsed.data));
  } catch (e) {
    // The test is gone or was rewritten: this attempt can never be stored.
    if (e instanceof ContentProblem) return c.json({ error: e.message }, 409);
    throw e;
  }
});
