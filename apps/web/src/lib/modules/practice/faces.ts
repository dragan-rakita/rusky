import {
  intervalFor,
  visibleLength,
  type Card,
  type CardState,
  type Grade,
  type Language,
  type LevelContent,
  type Side,
} from '@rusky/core';
import { CARD_TEXT_STEPS } from './constants';

/** Card text size as a share of the card's width (cqw): longer text, smaller type. */
export function cardTextSize(text: string): number {
  const n = visibleLength(text);
  return (CARD_TEXT_STEPS.find((s) => n <= s.max) ?? CARD_TEXT_STEPS[CARD_TEXT_STEPS.length - 1])
    .cqw;
}

export function intervalLabel(days: number): string {
  if (days === 1) return 'tomorrow';
  if (days === 7) return 'in a week';
  if (days % 7 === 0) return `in ${days / 7} weeks`;
  return `in ${days} days`;
}

/** The second line of a grade button: when the card comes back if graded this way on `day`. */
export function gradeHint(state: CardState, grade: Grade, day: string): string {
  return grade === 'done' ? 'never again' : intervalLabel(intervalFor(state, grade, day));
}

/**
 * Both faces of a card and what shows under it once turned: a word's note, or a grammar
 * card's rule and topic. A word is only its text; a grammar card carries its task as a label.
 * A word heard first turns over to its written form, its meaning shown under the card.
 */
export function describeCard(
  card: Card,
  front: Side,
  language: Language,
  level: LevelContent,
  listen = false,
) {
  const langTag = (side: Side) => (side === 'target' ? language.code : language.native);

  if (card.kind === 'word') {
    const back: Side = front === 'target' ? 'native' : 'target';
    const face = (side: Side): CardFace =>
      side === 'target'
        ? { side, text: card.target, lang: langTag(side), gender: card.gender, plural: card.plural }
        : { side, text: card.native, lang: langTag(side) };
    const details: CardDetail[] = card.note ? [{ key: 'NOTE', value: card.note }] : [];
    if (listen && front === 'target') {
      const meaning = { key: language.native.split('-')[0].toUpperCase(), value: card.native };
      return {
        front: { ...face('target'), listen: true },
        back: face('target'),
        details: [{ ...meaning, lang: language.native }, ...details],
      };
    }
    return { front: face(front), back: face(back), details };
  }

  const topic = level.topics.find((t) => t.number === card.topic);
  const details: CardDetail[] = [];
  if (card.note) details.push({ key: 'RULE', value: card.note });
  if (topic) details.push({ key: 'TOPIC', value: topic.title, href: `/grammar/${topic.slug}` });
  return {
    front: {
      side: card.promptSide,
      label: card.label,
      text: card.prompt,
      lang: langTag(card.promptSide),
    } satisfies CardFace,
    back: {
      side: card.answerSide,
      label: 'ANSWER',
      text: card.answer,
      lang: langTag(card.answerSide),
    } satisfies CardFace,
    details,
  };
}
