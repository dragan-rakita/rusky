import { addDays, localDay } from './dates';
import type { BoxGrade, CardState, Grade, ReviewEvent, Side } from './types';

/** Days until a card in box N comes back: box 1 daily … box 5 every two weeks. */
export const BOX_INTERVAL_DAYS = [1, 2, 4, 7, 14] as const;
export const MAX_BOX = BOX_INTERVAL_DAYS.length;

/** A card counts as learned from this box on: known three times in a row, days apart. */
export const LEARNED_BOX = 4;

/** The state key of a word practised from one side. */
export function trackId(cardId: string, side: Side): string {
  return `${cardId}:${side}`;
}

export function newCardState(): CardState {
  return { box: 1, due: null, reviews: 0, introduced: null, lastGrade: null, done: false };
}

/** The box a card moves to: again → box 1, almost → stays, knew → one box up. */
export function nextBox(box: number, grade: BoxGrade): number {
  if (grade === 'again') return 1;
  if (grade === 'almost') return box;
  return Math.min(box + 1, MAX_BOX);
}

/** How many days until the card comes back if graded this way. */
export function intervalFor(state: CardState, grade: BoxGrade): number {
  return BOX_INTERVAL_DAYS[nextBox(state.box, grade) - 1];
}

export function applyGrade(state: CardState, grade: Grade, day: string): CardState {
  const seen = {
    reviews: state.reviews + 1,
    introduced: state.introduced ?? day,
    lastGrade: grade,
  };
  if (grade === 'done') return { ...seen, box: state.box, due: null, done: true };
  const box = nextBox(state.box, grade);
  return { ...seen, box, due: addDays(day, BOX_INTERVAL_DAYS[box - 1]), done: false };
}

/**
 * States rebuilt from every review, oldest first. Reviews from several devices merge into
 * the same answer whatever order they arrived in. Each review counts under two keys: the
 * card's id, which is the state of a grammar card, and `trackId` of the side it was shown
 * from, which is the state of a word in that direction.
 */
export function replay(events: readonly ReviewEvent[]): Map<string, CardState> {
  const sorted = [...events].sort(
    (a, b) => a.reviewedAt - b.reviewedAt || a.id.localeCompare(b.id),
  );
  const states = new Map<string, CardState>();
  for (const e of sorted) {
    const day = localDay(e.reviewedAt);
    for (const key of [e.cardId, trackId(e.cardId, e.firstSide)]) {
      states.set(key, applyGrade(states.get(key) ?? newCardState(), e.grade, day));
    }
  }
  return states;
}

export function isDue(state: CardState | undefined, today: string): boolean {
  return !!state && !state.done && state.due !== null && state.due <= today;
}

export function isLearned(state: CardState | undefined): boolean {
  return !!state && (state.done || state.box >= LEARNED_BOX);
}
