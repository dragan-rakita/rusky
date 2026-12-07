import { isLearned, trackId } from './leitner';
import type { Card, CardState, Side, Track } from './types';

export const SIDES: readonly Side[] = ['target', 'native'];

/** The cards as tracks, in the cards' order; `sides` narrows the words to one direction. */
export function tracksOf(cards: readonly Card[], sides: readonly Side[] = SIDES): Track[] {
  return cards.flatMap((card): Track[] =>
    card.kind === 'word'
      ? sides.map((side) => ({ id: trackId(card.id, side), card, side }))
      : [{ id: card.id, card, side: card.promptSide }],
  );
}

/**
 * A word is asked from the native side once it was known from the target side: its
 * target track has left box 1, or is done.
 */
export function isOpen(track: Track, states: ReadonlyMap<string, CardState>): boolean {
  if (track.card.kind !== 'word' || track.side === 'target') return true;
  const first = states.get(trackId(track.card.id, 'target'));
  return !!first && (first.done || first.box > 1);
}

export type Tally = {
  total: number;
  /** Reviewed at least once. */
  seen: number;
  learned: number;
};

export function tally(tracks: readonly Track[], states: ReadonlyMap<string, CardState>): Tally {
  let seen = 0;
  let learned = 0;
  for (const t of tracks) {
    const s = states.get(t.id);
    if (s) seen++;
    if (isLearned(s)) learned++;
  }
  return { total: tracks.length, seen, learned };
}
