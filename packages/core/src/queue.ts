import { isDue } from './leitner';
import { isOpen } from './tracks';
import type { CardState, Track } from './types';

export type Shuffle = <T>(items: T[]) => T[];

export const shuffle: Shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const unit = (t: Track) => (t.card.kind === 'word' ? t.card.lesson : t.card.topic);
const sideRank = (t: Track) => (t.card.kind === 'word' && t.side === 'native' ? 1 : 0);

/** Lesson by lesson (topic by topic), a lesson's words from the target side before the native. */
function inCourseOrder(tracks: readonly Track[]): Track[] {
  return [...tracks].sort((a, b) => unit(a) - unit(b) || sideRank(a) - sideRank(b));
}

const soonestFirst = (states: ReadonlyMap<string, CardState>) => (a: Track, b: Track) =>
  (states.get(a.id)?.due ?? '').localeCompare(states.get(b.id)?.due ?? '');

export type ReviewPlan = {
  due: Track[];
  fresh: Track[];
};

/**
 * Today's review: every track that is due, plus new word tracks in course order until the
 * daily allowance is used up. A word's native side waits until it is open (`isOpen`).
 */
export function planReview(
  tracks: readonly Track[],
  states: ReadonlyMap<string, CardState>,
  today: string,
  newPerDay: number,
): ReviewPlan {
  const due = tracks.filter((t) => isDue(states.get(t.id), today)).sort(soonestFirst(states));
  const words = tracks.filter((t) => t.card.kind === 'word');
  const introducedToday = words.filter((t) => states.get(t.id)?.introduced === today).length;
  const allowance = Math.max(0, newPerDay - introducedToday);
  const fresh = inCourseOrder(words.filter((t) => !states.has(t.id) && isOpen(t, states))).slice(
    0,
    allowance,
  );
  return { due, fresh };
}

/**
 * A chosen stack, cut to size: due tracks first (shuffled), then new ones in course order,
 * then the ones seen but not yet due, soonest first. New tracks that are not open yet come
 * after the open ones, so a stack of only the native side still has something to start
 * with. Tracks marked done stay out.
 */
export function buildStack(
  tracks: readonly Track[],
  states: ReadonlyMap<string, CardState>,
  today: string,
  size: number | 'all',
  mix: Shuffle = shuffle,
): Track[] {
  const due: Track[] = [];
  const fresh: Track[] = [];
  const closed: Track[] = [];
  const rest: Track[] = [];
  for (const t of tracks) {
    const s = states.get(t.id);
    if (s?.done) continue;
    if (isDue(s, today)) due.push(t);
    else if (s) rest.push(t);
    else if (isOpen(t, states)) fresh.push(t);
    else closed.push(t);
  }
  rest.sort(soonestFirst(states));
  const all = [...mix(due), ...inCourseOrder(fresh), ...inCourseOrder(closed), ...rest];
  return size === 'all' ? all : all.slice(0, size);
}
