import { fillGap, type Language, type Track } from '@rusky/core';
import { CLAUDE_NEW_CHAT } from './constants';

/**
 * A message for Claude about the cards a session missed: a memory hook for each word, saved
 * through the connector as the word's note, and the rule again for each grammar card.
 */
export function hookRequest(missed: readonly Track[], language: Language, level: string): string {
  const side = (s: Track['side']) => (s === 'target' ? language.english : language.nativeEnglish);
  const lines = missed.map(({ card, side: from }) =>
    card.kind === 'word'
      ? `- ${card.target} = ${card.native} (${card.id}, asked from the ${side(from)} side)`
      : `- ${card.mode === 'gap' ? fillGap(card.prompt) : `${card.prompt} → ${card.answer}`} (${card.id})`,
  );
  const asks = [
    missed.some((t) => t.card.kind === 'word') &&
      `For each word, give me a short memory hook and add it to the word's note with update_word (language ${language.code}, level ${level}), keeping what the note already says.`,
    missed.some((t) => t.card.kind === 'grammar') &&
      'For each grammar card, explain its rule again in two lines.',
  ].filter(Boolean);
  return [`In Rusky (${language.english}, ${level}) I keep missing these:`, ...lines, ...asks].join(
    '\n',
  );
}

export const claudeLink = (message: string) =>
  `${CLAUDE_NEW_CHAT}?q=${encodeURIComponent(message)}`;
