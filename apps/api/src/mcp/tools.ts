import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  GENDERS,
  isLevel,
  localDay,
  MAX_QUIZ_ANSWERS,
  MAX_QUIZ_OTHERS,
  MAX_QUIZ_QUESTIONS,
  nounGenders,
  plainText,
  type Language,
} from '@rusky/core';
import { languageOf, languages } from '../content/files';
import { levelOverview, seenCards } from '../content/overview';
import {
  addGapDrills,
  addGrammarCards,
  addWords,
  ContentProblem,
  levelSources,
  removeGrammarCard,
  removeQuiz,
  removeReading,
  removeWord,
  saveQuiz,
  saveReading,
  saveTopic,
  setLessonTitle,
  updateGrammarCard,
  updateWord,
  type Scope,
} from '../content/store';

const json = (data: unknown): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(data) }],
});

const problem = (message: string): CallToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true,
});

const codes = languages.map((l) => l.code);
const gendered = languages.filter((l) => l.articles);

/** One rule per language, each under its code: "ru: …. de: …." */
const perLanguage = (rule: (l: Language) => string | undefined, of = languages) =>
  of
    .filter((l) => rule(l))
    .map((l) => `${l.code}: ${rule(l)}.`)
    .join(' ');

/** The same example in every language: `"знать → ты", "wohnen → du"`. */
const examples = (key: keyof Language['tutor']['examples']) =>
  languages.map((l) => `"${l.tutor.examples[key]}"`).join(', ');

/** A language's genders and what each article shows: "m, f, n (der = m, die = f, das = n)". */
const genderRule = (l: Language) =>
  `${nounGenders(l).join(', ')} (${Object.entries(l.articles ?? {})
    .map(([article, genders]) => `${article} = ${[genders].flat().join(' or ')}`)
    .join(', ')})`;

const onlyGendered = `Only for ${gendered.map((l) => l.code).join(', ')}; ignored for other languages.`;

const levelArgs = {
  language: z
    .string()
    .optional()
    .describe(`Language code: ${codes.join(' or ')}. Defaults to ${codes[0]}.`),
  level: z
    .string()
    .optional()
    .describe(
      `CEFR level in lower case, a1, a2, b1…, or a sub-level of one: a1.1, a1.2, a2.1. Defaults to the language's first level (${languages.map((l) => `${l.code}: ${l.levels[0]}`).join(', ')}).`,
    ),
};

const side = z.enum(['target', 'native']);

const wordFields = {
  target: z
    .string()
    .min(1)
    .describe(
      `The word or phrase in the language being learned. ${perLanguage((l) => l.tutor.target)}`,
    ),
  native: z
    .string()
    .min(1)
    .describe(
      `The other side of the card, in the learner's own language. ${perLanguage((l) => l.tutor.native)} The wrong script is refused.`,
    ),
  english: z.string().optional().describe('A short English gloss'),
  category: z.string().optional().describe('Greetings, Nouns, Verbs, Numbers, Time, Phrases…'),
  note: z
    .string()
    .optional()
    .describe('A short memory aid: gender, an irregular form, a false friend'),
  gender: z
    .enum(GENDERS)
    .optional()
    .describe(
      `A noun's gender. ${perLanguage(genderRule, gendered)} The app colours the article with it. ${onlyGendered}`,
    ),
  plural: z
    .string()
    .optional()
    .describe(
      `A noun's plural, shown under the word. ${perLanguage((l) => l.tutor.plural, gendered)} ${onlyGendered}`,
    ),
};

const cardFields = {
  label: z
    .string()
    .min(1)
    .describe(
      'Short kind of drill, shown above the prompt: "PRESENT · GROUP 1", "FIX THE MISTAKE"',
    ),
  prompt: z
    .string()
    .min(1)
    .describe(
      `The question side: ${examples('prompt')}, or a sentence in the learner's own language to say in the one being learned`,
    ),
  promptSide: side.describe(
    "target if the prompt is in the language being learned, native if it is in the learner's own",
  ),
  answer: z
    .string()
    .min(1)
    .describe(`The answer side: ${examples('answer')}`),
  answerSide: side,
  note: z.string().optional().describe('The rule, shown after flipping'),
};

const gapFields = {
  label: z
    .string()
    .min(1)
    .describe(
      'What is drilled, shown above the sentence: "PRESENT TENSE", "PAST TENSE", "ACCUSATIVE"',
    ),
  sentence: z
    .string()
    .min(1)
    .describe(
      `The whole sentence in the language being learned, the part to type in square brackets (${examples('gap')}). Exactly one gap of one to three words. Other answers that are just as right go in the same brackets after "|". ${perLanguage((l) => l.tutor.sentence)}`,
    ),
  hint: z
    .string()
    .optional()
    .describe(
      `Shown in the gap: the form to change (${examples('hint')}) or a short cue ("past"). Leave it out when the sentence alone decides the answer.`,
    ),
  translation: z
    .string()
    .min(1)
    .describe(
      `The whole sentence in the learner's own language, so meaning and tense are clear. ${perLanguage((l) => l.tutor.native)} The wrong script is refused.`,
    ),
  note: z
    .string()
    .optional()
    .describe(`The rule, shown after answering: ${examples('rule')}`),
};

const questionNote = z
  .string()
  .optional()
  .describe('The rule or a short explanation, shown with the result');

const testQuestion = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('translate'),
    from: side.describe(
      "The side the prompt is in: native for the learner's own language, to be typed in the one being learned; target for the other way round",
    ),
    prompt: z.string().min(1).describe('The word or the whole sentence to translate'),
    answers: z
      .array(z.string().min(1))
      .min(1)
      .max(MAX_QUIZ_ANSWERS)
      .describe(
        'Every translation that is right as typed, the best one first: it is shown as the answer. Anything else the learner types is marked afterwards by its meaning.',
      ),
    note: questionNote,
  }),
  z.object({
    kind: z.literal('gap'),
    sentence: gapFields.sentence,
    hint: gapFields.hint,
    translation: gapFields.translation.optional(),
    note: questionNote,
  }),
  z.object({
    kind: z.literal('choice'),
    prompt: z
      .string()
      .min(1)
      .describe(
        `What is asked: a word to pick the meaning of, a sentence with "…" where the answer goes, or a short question (${examples('prompt')})`,
      ),
    answer: z.string().min(1).describe('The right option'),
    others: z
      .array(z.string().min(1))
      .min(1)
      .max(MAX_QUIZ_OTHERS)
      .describe(
        'Two or three wrong options a learner could really mix up with the right one. The app shuffles them.',
      ),
    note: questionNote,
  }),
]);

function scopeFor(userId: string, language?: string, level?: string): Scope {
  const lang = languageOf(language?.trim().toLowerCase() ?? codes[0]);
  if (!lang) {
    throw new ContentProblem(`Unknown language "${language}". Known: ${codes.join(', ')}.`);
  }
  const lvl = (level ?? lang.levels[0]).trim().toLowerCase();
  if (!isLevel(lvl)) {
    throw new ContentProblem(`Level must look like a1, a2, b1 or a1.1, a1.2; got "${level}".`);
  }
  return { userId, language: lang.code, level: lvl };
}

/** A tool body whose content errors come back to Claude as a readable message. */
function safely<A>(fn: (args: A) => unknown) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return json(fn(args));
    } catch (e) {
      if (e instanceof ContentProblem) return problem(e.message);
      throw e;
    }
  };
}

const readOnly = { readOnlyHint: true, openWorldHint: false };
const writes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const removes = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

export function registerCardTools(server: McpServer, userId: string) {
  server.registerTool(
    'get_overview',
    {
      title: 'Overview',
      description:
        "Start here. The level's lessons (with word counts), grammar topics (with drill-card counts), readings and tests (how often each was taken and the points of the last time), and how the learner is doing: cards per box, how many they marked done for good, how many count as learned (box 4 or 5, or done) out of all, how many are due, practice in the last 7 days, and the cards they missed most in the last 30 days — the ones worth revising in a lesson. A word is practised from both sides and counts once for each, with its own box; a missed word's `from` is the side it was shown from: `target` is the language being learned, `native` the learner's own.",
      inputSchema: {
        ...levelArgs,
        today: z.iso
          .date()
          .optional()
          .describe(
            "The user's local date as YYYY-MM-DD; the server's clock can be a day off near midnight.",
          ),
      },
      annotations: readOnly,
    },
    safely(({ language, level, today }) =>
      levelOverview(scopeFor(userId, language, level), today ?? localDay(Date.now())),
    ),
  );

  server.registerTool(
    'list_words',
    {
      title: 'List words',
      description:
        "Words with their ids, lesson, category, both sides, English and note, and a noun's gender and plural where the language has articles and they were given. Filter by lesson, category or a search (matches either side or the English, ignoring case and stress marks). Check here before adding words.",
      inputSchema: {
        ...levelArgs,
        lesson: z.number().int().optional(),
        category: z.string().optional(),
        search: z.string().optional(),
        seen: z
          .boolean()
          .optional()
          .describe(
            'true: only words the learner has practised at least once, from either side, the ones to build a reading from. false: only words not practised yet.',
          ),
      },
      annotations: readOnly,
    },
    safely(({ language, level, lesson, category, search, seen }) => {
      const q = search ? plainText(search) : '';
      const practised = seen === undefined ? null : seenCards(userId);
      return levelSources(scopeFor(userId, language, level)).words.filter(
        (w) =>
          (lesson === undefined || w.lesson === lesson) &&
          (!practised || practised.has(w.id) === seen) &&
          (!category || w.category.toLowerCase() === category.toLowerCase()) &&
          (!q ||
            plainText(w.target).includes(q) ||
            w.native.toLowerCase().includes(q) ||
            w.english.toLowerCase().includes(q)),
      );
    }),
  );

  server.registerTool(
    'add_words',
    {
      title: 'Add words',
      description:
        'Adds words to a lesson as new flash cards, in one language and level. A word already in the level (same text, ignoring case and stress marks) is skipped and reported with its id. Pass lessonTitle to create a new lesson or rename one. Each new word gets a permanent id, which its progress is stored against.',
      inputSchema: {
        ...levelArgs,
        lesson: z.number().int().positive(),
        lessonTitle: z.string().optional().describe('Required when the lesson does not exist yet'),
        words: z.array(z.object(wordFields)).min(1).max(200),
      },
      annotations: writes,
    },
    safely(({ language, level, lesson, lessonTitle, words }) =>
      addWords(scopeFor(userId, language, level), lesson, lessonTitle, words),
    ),
  );

  server.registerTool(
    'update_word',
    {
      title: 'Correct a word',
      description:
        'Changes a word in place — a typo, a missing stress mark, a better translation, a gender or plural, another lesson. The id and the progress stay. Pass only the fields that change.',
      inputSchema: {
        ...levelArgs,
        id: z.string(),
        target: wordFields.target.optional(),
        native: wordFields.native.optional(),
        english: wordFields.english,
        category: wordFields.category,
        note: wordFields.note,
        gender: z
          .enum([...GENDERS, ''])
          .optional()
          .describe(`${wordFields.gender.description} An empty string clears it.`),
        plural: wordFields.plural,
        lesson: z.number().int().positive().optional(),
      },
      annotations: writes,
    },
    safely(({ language, level, id, ...patch }) =>
      updateWord(scopeFor(userId, language, level), id, patch),
    ),
  );

  server.registerTool(
    'remove_word',
    {
      title: 'Remove a word',
      description:
        'Deletes a word card. Its id is never reused. Only when the user asked for it: say which word first and wait for their confirmation.',
      inputSchema: { ...levelArgs, id: z.string() },
      annotations: removes,
    },
    safely(({ language, level, id }) => removeWord(scopeFor(userId, language, level), id)),
  );

  server.registerTool(
    'set_lesson_title',
    {
      title: 'Name a lesson',
      description: 'Creates a lesson or renames it. The title is what the app shows, e.g. "Café".',
      inputSchema: { ...levelArgs, lesson: z.number().int().positive(), title: z.string().min(1) },
      annotations: writes,
    },
    safely(({ language, level, lesson, title }) =>
      setLessonTitle(scopeFor(userId, language, level), lesson, title),
    ),
  );

  server.registerTool(
    'get_grammar_topic',
    {
      title: 'Grammar topic',
      description:
        'One grammar topic: its notes as Markdown, and its drill cards with their ids (mode "flip" for flip cards, "gap" for fill-the-gap drills).',
      inputSchema: {
        ...levelArgs,
        topic: z.string().describe('The topic number ("5") or its slug ("present-tense")'),
      },
      annotations: readOnly,
    },
    safely(({ language, level, topic }) => {
      const src = levelSources(scopeFor(userId, language, level));
      const t = src.topics.find(
        (x) => String(x.number) === topic.trim() || x.slug === topic.trim(),
      );
      if (!t) {
        throw new ContentProblem(
          `No topic "${topic}". Topics: ${src.topics.map((x) => `${x.number} ${x.slug}`).join(', ')}.`,
        );
      }
      return { ...t, cards: src.grammarCards.filter((c) => c.topic === t.number) };
    }),
  );

  server.registerTool(
    'save_grammar_topic',
    {
      title: 'Save grammar notes',
      description: `Creates a grammar topic or replaces its notes, in one language and level. The Markdown is the whole topic body (without its '## N. Title' heading): short prose, tables, lists, '### ' subheadings. In tables, bold the part to learn (${examples('bold')}); it shows in red. Read the topic first when changing one, so nothing the user wrote is lost.`,
      inputSchema: {
        ...levelArgs,
        number: z.number().int().positive(),
        title: z.string().min(1),
        summary: z
          .string()
          .optional()
          .describe(`One line for the topic list: ${examples('summary')}`),
        markdown: z.string().min(1),
        slug: z.string().optional().describe('URL name; made from the title when omitted'),
      },
      annotations: writes,
    },
    safely(({ language, level, ...topic }) => saveTopic(scopeFor(userId, language, level), topic)),
  );

  server.registerTool(
    'add_grammar_cards',
    {
      title: 'Add grammar drill cards',
      description: `Adds flip cards that drill a grammar topic: one prompt and its answer each, like a conjugation (${languages.map((l) => `${l.tutor.examples.prompt} / ${l.tutor.examples.answer}`).join(', ')}), a case form, a mistake to fix, a false friend or a sentence to say in the language being learned.`,
      inputSchema: {
        ...levelArgs,
        topic: z.number().int().positive(),
        cards: z.array(z.object(cardFields)).min(1).max(100),
      },
      annotations: writes,
    },
    safely(({ language, level, topic, cards }) =>
      addGrammarCards(scopeFor(userId, language, level), topic, cards),
    ),
  );

  server.registerTool(
    'add_gap_drills',
    {
      title: 'Add fill-the-gap drills',
      description: `Adds typed drills to a grammar topic: a sentence in the language being learned with one part missing, which the learner types on their phone; the app checks it, ignoring case and the punctuation around it. ${perLanguage((l) => l.tutor.check)} Use them for verb forms in a tense, case endings, articles, adjective endings, possessives, numbers with nouns. Write many per topic (20–40), each a short, natural, everyday sentence, using words the user already has where you can. A sentence already in the level is skipped and reported.`,
      inputSchema: {
        ...levelArgs,
        topic: z.number().int().positive(),
        drills: z.array(z.object(gapFields)).min(1).max(100),
      },
      annotations: writes,
    },
    safely(({ language, level, topic, drills }) =>
      addGapDrills(scopeFor(userId, language, level), topic, drills),
    ),
  );

  server.registerTool(
    'update_grammar_card',
    {
      title: 'Correct a grammar card',
      description:
        'Changes a grammar card or gap drill in place; its id and progress stay. Pass only the fields that change. For a gap drill (mode "gap") the prompt is the sentence with its [gap]; the answer follows from it.',
      inputSchema: {
        ...levelArgs,
        id: z.string(),
        label: cardFields.label.optional(),
        prompt: cardFields.prompt.optional(),
        promptSide: side.optional(),
        answer: cardFields.answer.optional(),
        answerSide: side.optional(),
        note: z.string().optional(),
        hint: gapFields.hint,
        translation: gapFields.translation.optional(),
      },
      annotations: writes,
    },
    safely(({ language, level, id, ...patch }) =>
      updateGrammarCard(scopeFor(userId, language, level), id, patch),
    ),
  );

  server.registerTool(
    'remove_grammar_card',
    {
      title: 'Remove a grammar card',
      description:
        'Deletes a grammar card. Only when the user asked for it: name the card first and wait for confirmation.',
      inputSchema: { ...levelArgs, id: z.string() },
      annotations: removes,
    },
    safely(({ language, level, id }) => removeGrammarCard(scopeFor(userId, language, level), id)),
  );

  server.registerTool(
    'save_reading',
    {
      title: 'Save a reading',
      description: `Saves a short text for the learner to read and hear in the app, built from their own words: a few short paragraphs (a scene, a dialogue, a message), every sentence natural and everyday. Use the words they have already practised (list_words with seen: true) and at most two or three new ones, added with add_words first. Write it as the level's cards are written: ${perLanguage((l) => l.tutor.sentence)} A word written as it is saved is found by itself, phrases too; any other form of a word (an inflected noun or verb, an adjective's ending) links to the word as {form|word as saved}: ${examples('link')}. The app underlines each word it finds, shows its card on a tap, and reads the text aloud. Separate paragraphs with a blank line; a single line break stays, for dialogue. Leave number out for a new reading, pass it to replace one. A link to a word the level does not have is refused. The answer lists the words of the text the level does not have, so you can add them or link them.`,
      inputSchema: {
        ...levelArgs,
        number: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('The reading to replace; leave it out for a new one'),
        title: z.string().min(1).describe('A short title in the language being learned'),
        text: z.string().min(1),
        translation: z
          .string()
          .optional()
          .describe(
            `The whole text in the learner's own language, paragraph for paragraph. ${perLanguage((l) => l.tutor.native)} The wrong script is refused.`,
          ),
      },
      annotations: writes,
    },
    safely(({ language, level, ...r }) => saveReading(scopeFor(userId, language, level), r)),
  );

  server.registerTool(
    'get_reading',
    {
      title: 'Reading',
      description:
        'One reading: its title, its text with its links, and its translation. Read it before replacing it.',
      inputSchema: { ...levelArgs, number: z.number().int().positive() },
      annotations: readOnly,
    },
    safely(({ language, level, number }) => {
      const src = levelSources(scopeFor(userId, language, level));
      const found = src.readings.find((r) => r.number === number);
      if (!found) {
        throw new ContentProblem(
          `No reading ${number}. Readings: ${src.readings.map((r) => `${r.number} ${r.title}`).join(', ') || 'none yet'}.`,
        );
      }
      return found;
    }),
  );

  server.registerTool(
    'remove_reading',
    {
      title: 'Remove a reading',
      description:
        'Deletes a reading. Only when the user asked for it: name it first and wait for their confirmation.',
      inputSchema: { ...levelArgs, number: z.number().int().positive() },
      annotations: removes,
    },
    safely(({ language, level, number }) =>
      removeReading(scopeFor(userId, language, level), number),
    ),
  );

  server.registerTool(
    'save_test',
    {
      title: 'Save a test',
      description: `Saves a test for the learner to take in the app, like a written test at school: questions on the lessons and grammar topics just covered, answered one after another with nothing shown until the end, then the points and every answer checked. Write 10 to 20 questions and mix the kinds. translate: a word or a whole sentence, from either side. gap: a sentence with one part to type, as in add_gap_drills. choice: the right option among a few wrong ones. Ask only for words and grammar the learner has had (get_overview, list_words), and go from easy to hard. Write the language being learned as the level's cards are written: ${perLanguage((l) => l.tutor.sentence)} The learner's own language: ${perLanguage((l) => l.tutor.native)} The wrong script is refused. Leave number out for a new test; pass it to replace one, which removes its results. Afterwards get_test shows what the learner answered.`,
      inputSchema: {
        ...levelArgs,
        number: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('The test to replace; leave it out for a new one'),
        title: z.string().min(1).describe('A short title in English, like "Lessons 3–5"'),
        lessons: z.array(z.number().int().positive()).optional().describe('The lessons it covers'),
        topics: z
          .array(z.number().int().positive())
          .optional()
          .describe('The grammar topics it covers'),
        questions: z.array(testQuestion).min(1).max(MAX_QUIZ_QUESTIONS),
      },
      annotations: writes,
    },
    safely(({ language, level, ...q }) => saveQuiz(scopeFor(userId, language, level), q)),
  );

  server.registerTool(
    'get_test',
    {
      title: 'Test',
      description:
        "One test: its questions, and every time the learner took it with what they answered, the mark of each answer (right, half, wrong, or null while it is not marked yet), who gave it and the marker's comment. Read it to go over the mistakes in a lesson and to add drills for what was missed.",
      inputSchema: { ...levelArgs, number: z.number().int().positive() },
      annotations: readOnly,
    },
    safely(({ language, level, number }) => {
      const src = levelSources(scopeFor(userId, language, level));
      const found = src.quizzes.find((q) => q.number === number);
      if (!found) {
        throw new ContentProblem(
          `No test ${number}. Tests: ${src.quizzes.map((q) => `${q.number} ${q.title}`).join(', ') || 'none yet'}.`,
        );
      }
      return found;
    }),
  );

  server.registerTool(
    'remove_test',
    {
      title: 'Remove a test',
      description:
        'Deletes a test and its results. Only when the user asked for it: name it first and wait for their confirmation.',
      inputSchema: { ...levelArgs, number: z.number().int().positive() },
      annotations: removes,
    },
    safely(({ language, level, number }) => removeQuiz(scopeFor(userId, language, level), number)),
  );
}
