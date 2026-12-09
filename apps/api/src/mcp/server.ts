import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { languages } from '../content/files';
import type { McpGrant } from '../oauth/access-token';
import { registerCardTools } from './tools';

const list = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join('');

const natives = list([...new Set(languages.map((l) => l.nativeEnglish))]);

/** Sent to Claude when it connects: how the tools are meant to be used together. */
const INSTRUCTIONS = [
  `Rusky holds the user's flash cards and grammar notes for the languages they are learning: ${list(languages.map((l) => `${l.english} (${l.code}, level ${l.levels[0]})`))}, with ${natives} on the other side of each card. They practise them on their phone with a box system.`,
  `Each language and level keeps its own lessons, words, grammar topics, cards and progress. Every tool takes language (default ${languages[0].code}) and level (default: the language's first): pass the language of the lesson you are teaching on every call. Levels are CEFR in lower case, a1, a2, b1…, or a sub-level such as a1.1, a1.2, a2.1; a level starts empty and exists once something is saved in it.`,
  'Call get_overview first: it lists the lessons and grammar topics, and the cards the user keeps missing. Revise those in a lesson.',
  'When a lesson introduces words, add them with add_words at the end of the lesson, in that lesson; list_words first if unsure what is there. Duplicates are skipped and reported.',
  `${natives} is always in the ijekavian form the user speaks in Republika Srpska, never ekavian. Its script, and how the language being learned is written, depend on that language:`,
  ...languages.map((l) => `${l.english} (${l.code}): ${l.tutor.instructions}`),
  `The server refuses ${natives} in the wrong script. If you find some already saved in the wrong script, or ekavian, offer to fix it with update_word or update_grammar_card.`,
  'English is a short gloss. A note is a short memory aid: an irregular form, a false friend, a gender where it is not a field of its own.',
  'Grammar: keep one topic per grammar point, notes in Markdown with tables, and add drill cards for it with add_grammar_cards. Read a topic with get_grammar_topic before replacing its notes.',
  'Fill-the-gap drills (add_gap_drills) are where most grammar practice happens: many short example sentences per topic, each with one part to type. get_overview shows gapDrills per topic; topics with few need more.',
  'Readings (save_reading) are short texts made from the words the learner has practised: the app links each word to its card and reads the text aloud. Offer one at the end of a lesson, with that lesson’s words in it.',
  'Tests (save_test) are for when the user asks to be tested, or at the end of a few lessons: questions on what was covered, taken in the app like a test at school. get_overview shows the points of the last time; get_test shows what the user answered, so go over the mistakes with them and add gap drills for the grammar they missed.',
  'Fix a mistake with update_word or update_grammar_card, which keep the card id and its progress. Never remove anything unless the user asks; name what you will remove and wait for them to confirm.',
  'After saving, tell the user briefly what was added or changed. The app picks it up on its next sync.',
].join('\n');

export function createMcpServer(grant: McpGrant): McpServer {
  const server = new McpServer(
    { name: 'rusky', title: 'Rusky', version: '0.1.0' },
    { instructions: INSTRUCTIONS },
  );
  if (grant.scopes.includes('cards')) registerCardTools(server, grant.userId);
  return server;
}
