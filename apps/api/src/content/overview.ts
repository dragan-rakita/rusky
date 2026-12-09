import { eq } from 'drizzle-orm';
import {
  addDays,
  isDue,
  isLearned,
  MAX_BOX,
  quizScore,
  replay,
  trackId,
  tracksOf,
  type ReviewEvent,
} from '@rusky/core';
import { db } from '../db';
import { review } from '../db/schema';
import { levelSources, type Scope } from './store';

const STRUGGLING_DAYS = 30;
const STRUGGLING_LIMIT = 15;

function reviewsOf(userId: string): ReviewEvent[] {
  return db
    .select({
      id: review.id,
      cardId: review.cardId,
      grade: review.grade,
      reviewedAt: review.reviewedAt,
      firstSide: review.firstSide,
    })
    .from(review)
    .where(eq(review.userId, userId))
    .all();
}

/** The cards the learner has graded at least once, from either side. */
export function seenCards(userId: string): Set<string> {
  return new Set(
    db
      .selectDistinct({ cardId: review.cardId })
      .from(review)
      .where(eq(review.userId, userId))
      .all()
      .map((r) => r.cardId),
  );
}

/**
 * One document for a tutor: what the level holds (lessons, grammar topics) and how the
 * learner is doing with it — boxes, what is due, and the cards they keep missing. A word
 * counts once from each side, since each direction has its own box.
 */
export function levelOverview(s: Scope, today: string) {
  const src = levelSources(s);
  const events = reviewsOf(s.userId);
  const states = replay(events);
  const cards = [...src.words, ...src.grammarCards];
  const byId = new Map(cards.map((c) => [c.id, c]));

  const boxes = Array<number>(MAX_BOX).fill(0);
  let notStarted = 0;
  let done = 0;
  let due = 0;
  let learned = 0;
  const tracks = tracksOf(cards);
  for (const t of tracks) {
    const st = states.get(t.id);
    if (!st) notStarted++;
    else if (st.done) done++;
    else boxes[st.box - 1]++;
    if (isDue(st, today)) due++;
    if (isLearned(st)) learned++;
  }

  const since = new Date(`${addDays(today, -STRUGGLING_DAYS)}T00:00:00`).getTime();
  const misses = new Map<string, { event: ReviewEvent; missed: number }>();
  for (const e of events) {
    const c = byId.get(e.cardId);
    if (e.grade !== 'again' || e.reviewedAt < since || !c) continue;
    const key = c.kind === 'word' ? trackId(c.id, e.firstSide) : c.id;
    misses.set(key, { event: e, missed: (misses.get(key)?.missed ?? 0) + 1 });
  }
  const struggling = [...misses.entries()]
    .sort(
      (a, b) =>
        b[1].missed - a[1].missed || (states.get(a[0])?.box ?? 1) - (states.get(b[0])?.box ?? 1),
    )
    .slice(0, STRUGGLING_LIMIT)
    .map(([key, { event, missed }]) => {
      const c = byId.get(event.cardId)!;
      const box = states.get(key)?.box;
      return c.kind === 'word'
        ? { id: c.id, kind: 'word', target: c.target, native: c.native, lesson: c.lesson, from: event.firstSide, missed, box }
        : { id: c.id, kind: 'grammar', prompt: c.prompt, answer: c.answer, topic: c.topic, missed, box };
    });

  const week = new Date(`${addDays(today, -6)}T00:00:00`).getTime();
  const lastWeek = events.filter((e) => e.reviewedAt >= week && byId.has(e.cardId));

  return {
    language: s.language,
    level: s.level,
    today,
    lessons: src.lessons.map((l) => ({
      ...l,
      words: src.words.filter((w) => w.lesson === l.number).length,
    })),
    grammarTopics: src.topics.map((t) => ({
      number: t.number,
      slug: t.slug,
      title: t.title,
      summary: t.summary,
      cards: src.grammarCards.filter((c) => c.topic === t.number).length,
      gapDrills: src.grammarCards.filter((c) => c.topic === t.number && c.mode === 'gap').length,
    })),
    readings: src.readings.map((r) => ({ number: r.number, title: r.title })),
    tests: src.quizzes.map((q) => {
      const last = q.attempts.at(-1);
      return {
        number: q.number,
        title: q.title,
        lessons: q.lessons,
        topics: q.topics,
        questions: q.questions.length,
        taken: q.attempts.length,
        lastResult: last ? quizScore(last.answers) : null,
      };
    }),
    totals: { words: src.words.length, grammarCards: src.grammarCards.length },
    progress: {
      boxes: Object.fromEntries(boxes.map((n, i) => [`box${i + 1}`, n])),
      notStarted,
      done,
      learned,
      of: tracks.length,
      dueToday: due,
      reviewsLast7Days: lastWeek.length,
      daysPractisedLast7: new Set(lastWeek.map((e) => new Date(e.reviewedAt).toDateString())).size,
      struggling,
    },
  };
}
