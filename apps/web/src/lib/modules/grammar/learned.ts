import type { Grade, GrammarCard, GrammarTopic } from '@rusky/core';
import { content } from '$lib/modules/content/content.svelte';
import { newId, progress } from '$lib/modules/progress/progress.svelte';

const cardsOf = (topic: GrammarTopic, done: boolean) =>
  content.level.grammarCards.filter(
    (c) => c.topic === topic.number && !!progress.states.get(c.id)?.done === done,
  );

/** How many of the topic's cards still come up. */
export const inPractice = (topic: GrammarTopic) => cardsOf(topic, false).length;

/** Every card of the topic is done. A topic without cards has nothing to mark. */
export const isTopicLearned = (topic: GrammarTopic) =>
  topic.cardCount > 0 && inPractice(topic) === 0;

function gradeAll(cards: GrammarCard[], grade: Grade) {
  for (const c of cards) {
    void progress.record({
      id: newId(),
      cardId: c.id,
      grade,
      reviewedAt: Date.now(),
      firstSide: c.promptSide,
    });
  }
}

/** Retires every card of the topic that is still in practice. */
export const markLearned = (topic: GrammarTopic) => gradeAll(cardsOf(topic, false), 'done');

/** Puts each card back in the box it was in. `again` would count every one of them as missed. */
export const bringBack = (topic: GrammarTopic) => gradeAll(cardsOf(topic, true), 'almost');
