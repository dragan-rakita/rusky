import { describe, expect, it } from 'vitest';
import {
  addDays,
  applyGrade,
  buildStack,
  daysBetween,
  intervalFor,
  isLearned,
  isOpen,
  newCardState,
  parseCsv,
  parseCsvRecords,
  planReview,
  replay,
  stressSegments,
  tally,
  tracksOf,
  visibleLength,
  type Card,
  type CardState,
  type GrammarCard,
  type ReviewEvent,
  type Side,
  type Track,
} from './index';

const word = (id: string, lesson: number): Card => ({
  kind: 'word',
  id,
  lesson,
  category: 'Nouns',
  target: id,
  native: id,
  english: id,
  note: '',
});

const grammar = (id: string, topic: number, promptSide: Side = 'native'): GrammarCard => ({
  kind: 'grammar',
  id,
  topic,
  label: '',
  prompt: id,
  promptSide,
  answer: id,
  answerSide: 'target',
  note: '',
  mode: 'flip',
  hint: '',
  translation: '',
});

const at = (day: string, hour = 12) =>
  new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();

let n = 0;
const review = (
  cardId: string,
  grade: ReviewEvent['grade'],
  day: string,
  firstSide: Side = 'target',
): ReviewEvent => ({ id: `e${n++}`, cardId, grade, reviewedAt: at(day), firstSide });

const ids = (tracks: Track[]) => tracks.map((t) => t.id);
const keep = <T>(xs: T[]) => xs;

describe('stressSegments', () => {
  it('marks the vowel before a combining acute', () => {
    expect(stressSegments('хорошо́')).toEqual([
      { text: 'хорош', stressed: false },
      { text: 'о́', stressed: true },
    ]);
  });

  it('marks every ё and handles several stresses in a phrase', () => {
    const segs = stressSegments('Счёт, пожа́луйста.');
    expect(segs.filter((s) => s.stressed).map((s) => s.text)).toEqual(['ё', 'а́']);
    expect(segs.map((s) => s.text).join('')).toBe('Счёт, пожа́луйста.');
  });

  it('leaves text without marks as one run', () => {
    expect(stressSegments('Dobar dan!')).toEqual([{ text: 'Dobar dan!', stressed: false }]);
  });

  it('counts length without stress marks', () => {
    expect(visibleLength('спаси́бо')).toBe(7);
  });
});

describe('csv', () => {
  it('reads quoted fields with commas, quotes and newlines', () => {
    expect(parseCsv('a,"b, c","say ""hi""","x\ny"\r\n1,2,3,4\n')).toEqual([
      ['a', 'b, c', 'say "hi"', 'x\ny'],
      ['1', '2', '3', '4'],
    ]);
  });

  it('keys rows by the header and skips blank lines', () => {
    expect(parseCsvRecords('id,name\n\n1, one \n')).toEqual([{ id: '1', name: 'one' }]);
  });
});

describe('dates', () => {
  it('adds days across month ends', () => {
    expect(addDays('2026-11-30', 2)).toBe('2026-12-02');
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2);
  });
});

describe('leitner', () => {
  it('moves a known card up one box and schedules it by that box', () => {
    const s = applyGrade(newCardState(), 'knew', '2026-11-16');
    expect(s).toMatchObject({ box: 2, due: '2026-11-18', reviews: 1, introduced: '2026-11-16' });
  });

  it('sends a missed card back to box 1 for tomorrow', () => {
    const s: CardState = {
      box: 4,
      due: '2026-11-16',
      reviews: 5,
      introduced: '2026-11-01',
      lastGrade: 'knew',
      done: false,
      stretch: 0,
      cleared: null,
    };
    expect(applyGrade(s, 'again', '2026-11-16')).toMatchObject({ box: 1, due: '2026-11-17' });
  });

  it('keeps an almost-known card in its box', () => {
    const s: CardState = {
      box: 3,
      due: null,
      reviews: 2,
      introduced: null,
      lastGrade: null,
      done: false,
      stretch: 0,
      cleared: null,
    };
    expect(intervalFor(s, 'almost', '2026-11-16')).toBe(4);
    expect(intervalFor(s, 'knew', '2026-11-16')).toBe(7);
    expect(intervalFor(s, 'again', '2026-11-16')).toBe(1);
  });

  it('caps at box 5', () => {
    const s: CardState = {
      box: 5,
      due: null,
      reviews: 9,
      introduced: null,
      lastGrade: null,
      done: false,
      stretch: 0,
      cleared: null,
    };
    expect(applyGrade(s, 'knew', '2026-11-16')).toMatchObject({ box: 5, due: '2026-11-30' });
  });

  it('doubles the wait each time a card in box 5 is known when due, up to the longest', () => {
    let s: CardState = { ...newCardState(), box: 5, due: '2026-01-01' };
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      const day = s.due!;
      waits.push(intervalFor(s, 'knew', day));
      s = applyGrade(s, 'knew', day);
      expect(daysBetween(day, s.due!)).toBe(waits[i]);
    }
    expect(waits).toEqual([28, 56, 112, 224, 224, 224]);
    expect(s.box).toBe(5);
  });

  it('does not double the wait of a card known before it is due', () => {
    const due = applyGrade({ ...newCardState(), box: 5, due: '2026-11-16' }, 'knew', '2026-11-16');
    expect(due).toMatchObject({ stretch: 1, due: '2026-12-14' });
    expect(applyGrade(due, 'knew', '2026-11-20')).toMatchObject({ stretch: 1, due: '2026-12-18' });
  });

  it('starts the wait of box 5 over when the card is almost known', () => {
    const s: CardState = { ...newCardState(), box: 5, due: '2026-11-16', stretch: 3 };
    expect(applyGrade(s, 'almost', '2026-11-16')).toMatchObject({
      box: 5,
      stretch: 0,
      due: '2026-11-30',
    });
    expect(applyGrade(s, 'again', '2026-11-16')).toMatchObject({ box: 1, stretch: 0 });
  });

  it('remembers the day a due card was reviewed, but not one marked done or seen early', () => {
    const due: CardState = { ...newCardState(), box: 2, due: '2026-11-16' };
    expect(applyGrade(due, 'knew', '2026-11-16').cleared).toBe('2026-11-16');
    expect(applyGrade(due, 'done', '2026-11-16').cleared).toBeNull();
    expect(applyGrade(due, 'knew', '2026-11-15').cleared).toBeNull();
    expect(applyGrade(newCardState(), 'knew', '2026-11-16').cleared).toBeNull();
  });

  it('replays reviews in time order regardless of arrival order', () => {
    const events: ReviewEvent[] = [
      { id: 'b', cardId: 'c1', grade: 'knew', reviewedAt: at('2026-11-18'), firstSide: 'target' },
      { id: 'a', cardId: 'c1', grade: 'knew', reviewedAt: at('2026-11-16'), firstSide: 'native' },
    ];
    expect(replay(events).get('c1')).toMatchObject({ box: 3, due: '2026-11-22', reviews: 2 });
    expect(replay([...events].reverse()).get('c1')).toEqual(replay(events).get('c1'));
  });

  it('puts a done card back in the box it was in when it is graded almost', () => {
    const done = applyGrade({ ...newCardState(), box: 3 }, 'done', '2026-11-16');
    expect(applyGrade(done, 'almost', '2026-11-20')).toMatchObject({
      box: 3,
      due: '2026-11-24',
      done: false,
    });
  });

  it('retires a card marked done, and brings it back with any later grade', () => {
    const known = applyGrade(newCardState(), 'knew', '2026-11-14');
    const done = applyGrade(known, 'done', '2026-11-16');
    expect(done).toMatchObject({ box: 2, due: null, done: true, reviews: 2 });
    expect(applyGrade(done, 'again', '2026-11-20')).toMatchObject({
      box: 1,
      due: '2026-11-21',
      done: false,
    });
  });
});

describe('tracks', () => {
  it('gives a word a track per side and a grammar card one, under its own id', () => {
    expect(ids(tracksOf([word('w1', 1), grammar('g1', 1)]))).toEqual([
      'w1:target',
      'w1:native',
      'g1',
    ]);
    expect(ids(tracksOf([word('w1', 1), grammar('g1', 1)], ['native']))).toEqual([
      'w1:native',
      'g1',
    ]);
  });

  it('keeps a box per side of a word', () => {
    const states = replay([
      review('w1', 'knew', '2026-11-14', 'target'),
      review('w1', 'knew', '2026-11-16', 'target'),
      review('w1', 'again', '2026-11-16', 'native'),
    ]);
    expect(states.get('w1:target')).toMatchObject({ box: 3, due: '2026-11-20', reviews: 2 });
    expect(states.get('w1:native')).toMatchObject({ box: 1, due: '2026-11-17', reviews: 1 });
  });

  it('keeps one state for a grammar card whichever side its reviews carry', () => {
    const states = replay([
      review('g1', 'knew', '2026-11-14', 'native'),
      review('g1', 'knew', '2026-11-16', 'target'),
    ]);
    expect(states.get('g1')).toMatchObject({ box: 3, reviews: 2 });
  });

  it('retires one side of a word with done and leaves the other in its box', () => {
    const states = replay([
      review('w1', 'knew', '2026-11-14', 'native'),
      review('w1', 'done', '2026-11-16', 'target'),
    ]);
    expect(states.get('w1:target')).toMatchObject({ done: true });
    expect(states.get('w1:native')).toMatchObject({ done: false, box: 2 });
  });

  it('opens the native side of a word once the target side has left box 1', () => {
    const [w1, w2, w3] = tracksOf([word('w1', 1), word('w2', 1), word('w3', 1)], ['native']);
    const states = replay([
      review('w1', 'knew', '2026-11-16'),
      review('w2', 'again', '2026-11-16'),
      review('w3', 'done', '2026-11-16'),
    ]);
    expect(isOpen(w1, states)).toBe(true);
    expect(isOpen(w2, states)).toBe(false);
    expect(isOpen(w3, states)).toBe(true);
    expect(isOpen(tracksOf([word('w4', 1)], ['native'])[0], states)).toBe(false);
    expect(isOpen(tracksOf([word('w4', 1)], ['target'])[0], states)).toBe(true);
  });

  it('counts a track as learned from box 4, or when it is done', () => {
    const tracks = tracksOf([word('w1', 1), word('w2', 1), grammar('g1', 1)]);
    const states = replay([
      review('w1', 'knew', '2026-11-01'),
      review('w1', 'knew', '2026-11-03'),
      review('w1', 'knew', '2026-11-07'),
      review('w1', 'knew', '2026-11-07', 'native'),
      review('w2', 'done', '2026-11-07', 'native'),
    ]);
    expect(isLearned(states.get('w1:target'))).toBe(true);
    expect(isLearned(states.get('w1:native'))).toBe(false);
    expect(tally(tracks, states)).toEqual({ total: 5, seen: 3, learned: 2 });
  });
});

describe('queues', () => {
  const cards = [word('w1', 1), word('w2', 1), word('w3', 2), word('w4', 3)];
  const tracks = tracksOf(cards);

  it('plans due tracks plus new ones up to the daily allowance', () => {
    const states = replay([
      review('w3', 'knew', '2026-11-14'),
      review('w4', 'again', '2026-11-16'),
    ]);
    const plan = planReview(tracks, states, '2026-11-16', 2);
    expect(ids(plan.due)).toEqual(['w3:target']);
    expect(ids(plan.fresh)).toEqual(['w1:target']);
    expect(plan.held).toBe(0);
  });

  it('adds new tracks only while the day stays within the limit', () => {
    const states = replay([review('w3', 'knew', '2026-11-14'), review('w4', 'knew', '2026-11-14')]);
    const roomy = planReview(tracks, states, '2026-11-16', 2, 4);
    expect(ids(roomy.fresh)).toEqual(['w1:target', 'w2:target']);
    const tight = planReview(tracks, states, '2026-11-16', 2, 3);
    expect(ids(tight.due)).toEqual(['w3:target', 'w4:target']);
    expect(ids(tight.fresh)).toEqual(['w1:target']);
    expect(tight.held).toBe(1);
    expect(planReview(tracks, states, '2026-11-16', 2, 2)).toMatchObject({ fresh: [], held: 2 });
  });

  it('counts what was due and is reviewed already as part of the day', () => {
    const states = replay([
      review('w3', 'knew', '2026-11-14'),
      review('w4', 'knew', '2026-11-14'),
      review('w3', 'knew', '2026-11-16'),
      review('w4', 'again', '2026-11-16'),
    ]);
    const plan = planReview(tracks, states, '2026-11-16', 2, 3);
    expect(plan.due).toEqual([]);
    expect(ids(plan.fresh)).toEqual(['w1:target']);
    expect(plan.held).toBe(1);
    expect(ids(planReview(tracks, states, '2026-11-17', 2, 3).fresh)).toEqual([
      'w1:target',
      'w2:target',
    ]);
  });

  it('does not count a card practised before it was due as part of the day', () => {
    const states = replay([review('w3', 'knew', '2026-11-15'), review('w3', 'knew', '2026-11-16')]);
    expect(ids(planReview(tracks, states, '2026-11-16', 2, 2).fresh)).toEqual([
      'w1:target',
      'w2:target',
    ]);
  });

  it('brings new tracks lesson by lesson, the native side once it is open', () => {
    const states = replay([
      review('w1', 'knew', '2026-11-14'),
      review('w2', 'again', '2026-11-14'),
      review('w4', 'knew', '2026-11-14'),
    ]);
    const plan = planReview(tracks, states, '2026-11-16', 10);
    expect(ids(plan.fresh)).toEqual(['w1:native', 'w3:target', 'w4:native']);
  });

  it('does not let grammar seen today use up the allowance for new words', () => {
    const states = replay([review('g1', 'knew', '2026-11-16', 'native')]);
    const plan = planReview(tracksOf([...cards, grammar('g1', 1)]), states, '2026-11-16', 1);
    expect(ids(plan.fresh)).toEqual(['w1:target']);
  });

  it('builds a stack with due tracks first, then new in lesson order, then the rest', () => {
    const states = replay([
      review('w2', 'knew', '2026-11-14'),
      review('w4', 'knew', '2026-11-16'),
      review('w3', 'knew', '2026-11-15'),
    ]);
    const target = tracksOf(cards, ['target']);
    expect(ids(buildStack(target, states, '2026-11-16', 'all', keep))).toEqual([
      'w2:target',
      'w1:target',
      'w3:target',
      'w4:target',
    ]);
    expect(buildStack(target, states, '2026-11-16', 2, keep)).toHaveLength(2);
  });

  it('puts new native tracks that are not open yet after the open ones', () => {
    const states = replay([review('w3', 'knew', '2026-11-16')]);
    const native = tracksOf(cards, ['native']);
    expect(ids(buildStack(native, states, '2026-11-16', 'all', keep))).toEqual([
      'w3:native',
      'w1:native',
      'w2:native',
      'w4:native',
    ]);
  });

  it('orders the new tracks of a mixed stack by lesson, then the ones not open yet', () => {
    const mixed = tracksOf([word('w1', 2), word('w2', 1)]);
    const states = replay([review('w1', 'knew', '2026-11-16'), review('w2', 'knew', '2026-11-16')]);
    expect(ids(buildStack(mixed, states, '2026-11-16', 'all', keep))).toEqual([
      'w2:native',
      'w1:native',
      'w1:target',
      'w2:target',
    ]);
    expect(ids(buildStack(mixed, new Map(), '2026-11-16', 3, keep))).toEqual([
      'w2:target',
      'w1:target',
      'w2:native',
    ]);
  });

  it('leaves done tracks out of the review and out of chosen stacks', () => {
    const states = replay([review('w1', 'knew', '2026-11-10'), review('w1', 'done', '2026-11-12')]);
    const plan = planReview(tracks, states, '2026-11-16', 2);
    expect(plan.due).toEqual([]);
    expect(ids(plan.fresh)).toEqual(['w2:target', 'w1:native']);
    expect(ids(buildStack(tracksOf(cards, ['target']), states, '2026-11-16', 'all', keep))).toEqual(
      ['w2:target', 'w3:target', 'w4:target'],
    );
  });
});
