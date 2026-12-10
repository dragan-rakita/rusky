import { and, asc, eq, gt, isNotNull, sql } from 'drizzle-orm';
import { marked } from 'marked';
import {
  buildLevel,
  fillGap,
  foreignScript,
  grammarCardId,
  idNumber,
  nativeScript,
  normalizeAnswer,
  nounGenders,
  parseGap,
  quizProblems,
  readingParts,
  slugify,
  splitArticle,
  wordId,
  wordKey,
  type Gender,
  type GrammarCard,
  type GrammarMode,
  type Language,
  type LevelContent,
  type LevelSources,
  type Quiz,
  type QuizAnswer,
  type QuizAttempt,
  type QuizQuestion,
  type Reading,
  type Side,
  type WordCard,
} from '@rusky/core';
import { db } from '../db';
import {
  contentState,
  grammarCard,
  grammarTopic,
  lesson,
  quiz,
  quizAttempt,
  reading,
  word,
} from '../db/schema';
import { languageOf, seedSources } from './files';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Scope = { userId: string; language: string; level: string };

export class ContentProblem extends Error {}

const render = (md: string) => marked.parse(md, { async: false, gfm: true });

function langOf(s: Scope): Language {
  const lang = languageOf(s.language);
  if (!lang) throw new ContentProblem(`Unknown language "${s.language}".`);
  return lang;
}

/** Refuses text for the native side that is in another script, naming all of it at once. */
function requireNativeScript(lang: Language, field: string, texts: (string | undefined)[]) {
  const wrong = texts.filter((t): t is string => !!t && !!foreignScript(t, lang));
  if (!wrong.length) return;
  const own = nativeScript(lang);
  const one = wrong.length === 1;
  throw new ContentProblem(
    `${lang.english} (${lang.code}) cards have ${lang.nativeEnglish} in ${own} script, but ` +
      `${field} ${wrong.map((t) => `"${t}"`).join(', ')} ${one ? 'has' : 'have'} ` +
      `${foreignScript(wrong[0], lang)} letters. Nothing was saved: write ` +
      `${one ? 'it' : 'them'} in ${own} script and send again.`,
  );
}

/** A noun's gender is one its language has, and one its article can show. */
function requireArticleGender(lang: Language, target: string, gender: Gender | '' | undefined) {
  if (!gender || !lang.articles) return;
  const genders = nounGenders(lang);
  if (!genders.includes(gender)) {
    throw new ContentProblem(
      `"${target.trim()}" was given gender ${gender}, but ${lang.english} nouns are ` +
        `${genders.join(', ')}. Nothing was saved.`,
    );
  }
  const noun = splitArticle(target.trim(), lang);
  if (noun && !noun.genders.includes(gender)) {
    throw new ContentProblem(
      `"${target.trim()}" is written with ${noun.article}, the article of gender ` +
        `${noun.genders.join(' or ')}, but gender ${gender} was given. Nothing was saved.`,
    );
  }
}

const inLevel = <
  T extends
    | typeof word
    | typeof grammarCard
    | typeof lesson
    | typeof grammarTopic
    | typeof reading
    | typeof quiz
    | typeof quizAttempt,
>(
  table: T,
  s: Scope,
) => and(eq(table.userId, s.userId), eq(table.language, s.language), eq(table.level, s.level));

function insertSources(tx: Tx, userId: string, src: LevelSources) {
  const base = { userId, language: src.language, level: src.level };
  for (const l of src.lessons) {
    tx.insert(lesson).values({ ...base, ...l }).onConflictDoNothing().run();
  }
  for (const w of src.words) {
    tx.insert(word)
      .values({
        ...base,
        id: w.id,
        lesson: w.lesson,
        category: w.category,
        target: w.target,
        native: w.native,
        english: w.english,
        note: w.note,
        gender: w.gender ?? '',
        plural: w.plural ?? '',
      })
      .onConflictDoNothing()
      .run();
  }
  for (const t of src.topics) {
    tx.insert(grammarTopic).values({ ...base, ...t }).onConflictDoNothing().run();
  }
  for (const c of src.grammarCards) {
    tx.insert(grammarCard)
      .values({
        ...base,
        id: c.id,
        topic: c.topic,
        label: c.label,
        prompt: c.prompt,
        promptSide: c.promptSide,
        answer: c.answer,
        answerSide: c.answerSide,
        note: c.note,
        mode: c.mode,
        hint: c.hint,
        translation: c.translation,
      })
      .onConflictDoNothing()
      .run();
  }
  for (const r of src.readings) {
    tx.insert(reading).values({ ...base, ...r }).onConflictDoNothing().run();
  }
}

/**
 * The account's content version, copying the repo's content in the first time an
 * account is used. Synchronous end to end, so two first requests cannot both seed.
 */
export function ensureContent(userId: string): number {
  const row = db.select().from(contentState).where(eq(contentState.userId, userId)).get();
  if (row) return row.version;
  const sources = seedSources();
  db.transaction((tx) => {
    for (const src of sources) insertSources(tx, userId, src);
    tx.insert(contentState).values({ userId, version: 1 }).onConflictDoNothing().run();
  });
  return 1;
}

function bump(tx: Tx, userId: string): number {
  const row = tx
    .update(contentState)
    .set({ version: sql`${contentState.version} + 1` })
    .where(eq(contentState.userId, userId))
    .returning({ version: contentState.version })
    .get();
  return row?.version ?? 1;
}

/** Runs a change and bumps the version in one transaction, so a device never sees half of it. */
function change<T>(userId: string, fn: (tx: Tx) => T): T {
  ensureContent(userId);
  return db.transaction((tx) => {
    const result = fn(tx);
    bump(tx, userId);
    return result;
  });
}

const toWord = (r: typeof word.$inferSelect): WordCard => ({
  kind: 'word',
  id: r.id,
  lesson: r.lesson,
  category: r.category,
  target: r.target,
  native: r.native,
  english: r.english,
  note: r.note,
  ...(r.gender ? { gender: r.gender } : {}),
  ...(r.plural ? { plural: r.plural } : {}),
});

const toGrammarCard = (r: typeof grammarCard.$inferSelect): GrammarCard => ({
  kind: 'grammar',
  id: r.id,
  topic: r.topic,
  label: r.label,
  prompt: r.prompt,
  promptSide: r.promptSide,
  answer: r.answer,
  answerSide: r.answerSide,
  note: r.note,
  mode: r.mode,
  hint: r.hint,
  translation: r.translation,
});

/** The level's tests in order, each with its attempts, oldest first. */
function levelQuizzes(s: Scope): Quiz[] {
  const attempts = db
    .select()
    .from(quizAttempt)
    .where(inLevel(quizAttempt, s))
    .orderBy(asc(quizAttempt.finishedAt))
    .all();
  return db
    .select()
    .from(quiz)
    .where(inLevel(quiz, s))
    .orderBy(asc(quiz.number))
    .all()
    .map((q) => ({
      number: q.number,
      title: q.title,
      lessons: q.lessons,
      topics: q.topics,
      questions: q.questions,
      attempts: attempts
        .filter((a) => a.quiz === q.number)
        .map((a): QuizAttempt => ({ id: a.id, finishedAt: a.finishedAt, answers: a.answers })),
    }));
}

export function levelSources(s: Scope): LevelSources {
  ensureContent(s.userId);
  return {
    language: s.language,
    level: s.level,
    lessons: db
      .select({ number: lesson.number, title: lesson.title })
      .from(lesson)
      .where(inLevel(lesson, s))
      .orderBy(asc(lesson.number))
      .all(),
    words: db
      .select()
      .from(word)
      .where(inLevel(word, s))
      .orderBy(asc(word.lesson), asc(word.id))
      .all()
      .map(toWord),
    topics: db
      .select({
        number: grammarTopic.number,
        slug: grammarTopic.slug,
        title: grammarTopic.title,
        summary: grammarTopic.summary,
        markdown: grammarTopic.markdown,
      })
      .from(grammarTopic)
      .where(inLevel(grammarTopic, s))
      .orderBy(asc(grammarTopic.number))
      .all(),
    grammarCards: db
      .select()
      .from(grammarCard)
      .where(inLevel(grammarCard, s))
      .orderBy(asc(grammarCard.topic), asc(grammarCard.id))
      .all()
      .map(toGrammarCard),
    readings: db
      .select({
        number: reading.number,
        title: reading.title,
        text: reading.text,
        translation: reading.translation,
      })
      .from(reading)
      .where(inLevel(reading, s))
      .orderBy(asc(reading.number))
      .all(),
    quizzes: levelQuizzes(s),
  };
}

/** Every level the account has, rendered as the app shows it. */
export function loadAllLevels(userId: string): { version: number; levels: Record<string, LevelContent> } {
  const version = ensureContent(userId);
  // A level exists once it has a lesson, a grammar topic, a reading or a test, whichever comes first.
  const pairs = [
    ...db
      .selectDistinct({ language: lesson.language, level: lesson.level })
      .from(lesson)
      .where(eq(lesson.userId, userId))
      .all(),
    ...db
      .selectDistinct({ language: grammarTopic.language, level: grammarTopic.level })
      .from(grammarTopic)
      .where(eq(grammarTopic.userId, userId))
      .all(),
    ...db
      .selectDistinct({ language: reading.language, level: reading.level })
      .from(reading)
      .where(eq(reading.userId, userId))
      .all(),
    ...db
      .selectDistinct({ language: quiz.language, level: quiz.level })
      .from(quiz)
      .where(eq(quiz.userId, userId))
      .all(),
  ];
  const levels: Record<string, LevelContent> = {};
  for (const p of pairs) {
    levels[`${p.language}/${p.level}`] ??= buildLevel(levelSources({ userId, ...p }), render);
  }
  return { version, levels };
}

// ─── Words ───

export type NewWord = {
  target: string;
  native: string;
  english?: string;
  category?: string;
  note?: string;
  /** Kept only for a language with articles; an empty string clears it. */
  gender?: Gender | '';
  plural?: string;
};

export function addWords(s: Scope, lessonNumber: number, lessonTitle: string | undefined, items: NewWord[]) {
  const lang = langOf(s);
  requireNativeScript(
    lang,
    'native',
    items.map((i) => i.native),
  );
  for (const item of items) requireArticleGender(lang, item.target, item.gender);
  return change(s.userId, (tx) => {
    const existingLesson = tx
      .select()
      .from(lesson)
      .where(and(inLevel(lesson, s), eq(lesson.number, lessonNumber)))
      .get();
    if (!existingLesson) {
      if (!lessonTitle) {
        throw new ContentProblem(
          `Lesson ${lessonNumber} does not exist yet; pass lessonTitle to create it.`,
        );
      }
      tx.insert(lesson).values({ ...s, number: lessonNumber, title: lessonTitle }).run();
    } else if (lessonTitle && lessonTitle !== existingLesson.title) {
      tx.update(lesson)
        .set({ title: lessonTitle })
        .where(and(inLevel(lesson, s), eq(lesson.number, lessonNumber)))
        .run();
    }

    const current = tx.select().from(word).where(inLevel(word, s)).all();
    const byText = new Map(current.map((w) => [wordKey(w.target, lang), w]));
    let next = Math.max(0, ...current.map((w) => idNumber(w.id))) + 1;

    const added: { id: string; target: string }[] = [];
    const skipped: { target: string; existingId: string; lesson: number }[] = [];
    for (const item of items) {
      const key = wordKey(item.target, lang);
      const dup = byText.get(key);
      if (dup) {
        skipped.push({ target: item.target, existingId: dup.id, lesson: dup.lesson });
        continue;
      }
      const row = {
        ...s,
        id: wordId(s.language, s.level, next++),
        lesson: lessonNumber,
        category: item.category?.trim() ?? '',
        target: item.target.trim(),
        native: item.native.trim(),
        english: item.english?.trim() ?? '',
        note: item.note?.trim() ?? '',
        gender: lang.articles ? (item.gender ?? '') : ('' as const),
        plural: lang.articles ? (item.plural?.trim() ?? '') : '',
      };
      tx.insert(word).values(row).run();
      byText.set(key, { ...row, createdAt: new Date(), updatedAt: new Date() });
      added.push({ id: row.id, target: row.target });
    }
    return { lesson: lessonNumber, added, skipped };
  });
}

export function updateWord(s: Scope, id: string, patch: Partial<NewWord> & { lesson?: number }) {
  const lang = langOf(s);
  requireNativeScript(lang, 'native', [patch.native]);
  const fields = { ...patch };
  if (!lang.articles) {
    delete fields.gender;
    delete fields.plural;
  }
  return change(s.userId, (tx) => {
    const found = tx.select().from(word).where(and(inLevel(word, s), eq(word.id, id))).get();
    if (!found) throw new ContentProblem(`No word with id ${id}.`);
    requireArticleGender(lang, fields.target ?? found.target, fields.gender ?? found.gender);
    if (patch.lesson !== undefined) {
      const exists = tx
        .select()
        .from(lesson)
        .where(and(inLevel(lesson, s), eq(lesson.number, patch.lesson)))
        .get();
      if (!exists) throw new ContentProblem(`Lesson ${patch.lesson} does not exist.`);
    }
    const set = Object.fromEntries(
      Object.entries(fields)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]),
    );
    if (!Object.keys(set).length) return toWord(found);
    const updated = tx
      .update(word)
      .set(set)
      .where(and(inLevel(word, s), eq(word.id, id)))
      .returning()
      .get();
    return toWord(updated!);
  });
}

export function removeWord(s: Scope, id: string) {
  return change(s.userId, (tx) => {
    const removed = tx
      .delete(word)
      .where(and(inLevel(word, s), eq(word.id, id)))
      .returning()
      .get();
    if (!removed) throw new ContentProblem(`No word with id ${id}.`);
    return toWord(removed);
  });
}

export function setLessonTitle(s: Scope, number: number, title: string) {
  return change(s.userId, (tx) => {
    tx.insert(lesson)
      .values({ ...s, number, title })
      .onConflictDoUpdate({
        target: [lesson.userId, lesson.language, lesson.level, lesson.number],
        set: { title },
      })
      .run();
    return { number, title };
  });
}

// ─── Grammar ───

export function saveTopic(
  s: Scope,
  t: { number: number; title: string; summary?: string; markdown: string; slug?: string },
) {
  return change(s.userId, (tx) => {
    const existing = tx
      .select()
      .from(grammarTopic)
      .where(and(inLevel(grammarTopic, s), eq(grammarTopic.number, t.number)))
      .get();
    const slug = t.slug?.trim() || existing?.slug || slugify(t.title);
    const clash = tx
      .select()
      .from(grammarTopic)
      .where(and(inLevel(grammarTopic, s), eq(grammarTopic.slug, slug)))
      .get();
    if (clash && clash.number !== t.number) {
      throw new ContentProblem(`Topic ${clash.number} already uses the slug "${slug}".`);
    }
    const row = {
      ...s,
      number: t.number,
      slug,
      title: t.title.trim(),
      summary: t.summary?.trim() ?? existing?.summary ?? '',
      markdown: t.markdown.trim(),
    };
    tx.insert(grammarTopic)
      .values(row)
      .onConflictDoUpdate({
        target: [grammarTopic.userId, grammarTopic.language, grammarTopic.level, grammarTopic.number],
        set: { slug: row.slug, title: row.title, summary: row.summary, markdown: row.markdown },
      })
      .run();
    return { number: row.number, slug: row.slug, title: row.title, created: !existing };
  });
}

export type NewGrammarCard = {
  label: string;
  prompt: string;
  promptSide: Side;
  answer: string;
  answerSide: Side;
  note?: string;
  mode?: GrammarMode;
  hint?: string;
  translation?: string;
};

export type NewGapDrill = {
  label: string;
  sentence: string;
  hint?: string;
  translation: string;
  note?: string;
};

/** A gap card's answer is the first one in its brackets; a sentence without one gap is refused. */
function gapAnswer(sentence: string, lang: Language): string {
  const gap = parseGap(sentence);
  if (!gap) {
    throw new ContentProblem(
      `"${sentence}" needs exactly one part to type in square brackets, like "${lang.tutor.examples.gap}"`,
    );
  }
  return gap.answers[0];
}

export function addGrammarCards(s: Scope, topic: number, cards: NewGrammarCard[]) {
  const lang = langOf(s);
  requireNativeScript(
    lang,
    'translation',
    cards.map((c) => c.translation),
  );
  const gapKey = (sentence: string) => normalizeAnswer(fillGap(sentence), lang);
  return change(s.userId, (tx) => {
    const t = tx
      .select()
      .from(grammarTopic)
      .where(and(inLevel(grammarTopic, s), eq(grammarTopic.number, topic)))
      .get();
    if (!t) throw new ContentProblem(`Topic ${topic} does not exist; save its notes first.`);
    const current = tx
      .select()
      .from(grammarCard)
      .where(and(inLevel(grammarCard, s), eq(grammarCard.topic, topic)))
      .all();
    let next = Math.max(0, ...current.map((c) => idNumber(c.id))) + 1;
    const gaps = new Map(
      tx
        .select({ id: grammarCard.id, prompt: grammarCard.prompt })
        .from(grammarCard)
        .where(and(inLevel(grammarCard, s), eq(grammarCard.mode, 'gap')))
        .all()
        .map((c) => [gapKey(c.prompt), c.id]),
    );
    const added: { id: string; prompt: string; answer: string }[] = [];
    const skipped: { prompt: string; existingId: string }[] = [];
    for (const c of cards) {
      const mode = c.mode ?? 'flip';
      const prompt = c.prompt.trim();
      const answer = mode === 'gap' ? gapAnswer(prompt, lang) : c.answer.trim();
      if (mode === 'gap') {
        const existingId = gaps.get(gapKey(prompt));
        if (existingId) {
          skipped.push({ prompt, existingId });
          continue;
        }
      }
      const id = grammarCardId(s.language, s.level, topic, next++);
      tx.insert(grammarCard)
        .values({
          ...s,
          id,
          topic,
          label: c.label.trim().toUpperCase(),
          prompt,
          promptSide: c.promptSide,
          answer,
          answerSide: c.answerSide,
          note: c.note?.trim() ?? '',
          mode,
          hint: c.hint?.trim() ?? '',
          translation: c.translation?.trim() ?? '',
        })
        .run();
      if (mode === 'gap') gaps.set(gapKey(prompt), id);
      added.push({ id, prompt, answer });
    }
    return { topic, added, skipped };
  });
}

export function addGapDrills(s: Scope, topic: number, drills: NewGapDrill[]) {
  return addGrammarCards(
    s,
    topic,
    drills.map((d) => ({
      label: d.label,
      prompt: d.sentence,
      promptSide: 'target',
      answer: '',
      answerSide: 'target',
      note: d.note,
      mode: 'gap',
      hint: d.hint,
      translation: d.translation,
    })),
  );
}

export function updateGrammarCard(
  s: Scope,
  id: string,
  patch: Partial<Omit<NewGrammarCard, 'mode'>>,
) {
  const lang = langOf(s);
  requireNativeScript(lang, 'translation', [patch.translation]);
  return change(s.userId, (tx) => {
    const set: Record<string, string> = Object.fromEntries(
      Object.entries(patch)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, k === 'label' ? String(v).trim().toUpperCase() : String(v).trim()]),
    );
    const before = tx
      .select({ mode: grammarCard.mode })
      .from(grammarCard)
      .where(and(inLevel(grammarCard, s), eq(grammarCard.id, id)))
      .get();
    if (before?.mode === 'gap') {
      delete set.answer;
      if (set.prompt !== undefined) set.answer = gapAnswer(set.prompt, lang);
    }
    const updated = tx
      .update(grammarCard)
      .set(set)
      .where(and(inLevel(grammarCard, s), eq(grammarCard.id, id)))
      .returning()
      .get();
    if (!updated) throw new ContentProblem(`No grammar card with id ${id}.`);
    return toGrammarCard(updated);
  });
}

export function removeGrammarCard(s: Scope, id: string) {
  return change(s.userId, (tx) => {
    const removed = tx
      .delete(grammarCard)
      .where(and(inLevel(grammarCard, s), eq(grammarCard.id, id)))
      .returning()
      .get();
    if (!removed) throw new ContentProblem(`No grammar card with id ${id}.`);
    return toGrammarCard(removed);
  });
}

// ─── Readings ───

export type NewReading = { number?: number; title: string; text: string; translation?: string };

/**
 * Saves a reading, as a new one or over the one with its number. A link to a word the level
 * does not have is refused; words of the text the level lacks are reported, so a tutor can
 * add them or link them.
 */
export function saveReading(s: Scope, r: NewReading) {
  const lang = langOf(s);
  requireNativeScript(lang, 'translation', [r.translation]);
  return change(s.userId, (tx) => {
    const words = tx.select().from(word).where(inLevel(word, s)).all().map(toWord);
    const parts = readingParts(r.text, words, lang);
    if (parts.broken.length) {
      throw new ContentProblem(
        `${parts.broken.map((b) => `{${b}}`).join(', ')} ${parts.broken.length === 1 ? 'links' : 'link'} ` +
          `to no word of ${lang.english} ${s.level}. Nothing was saved: add the word with ` +
          `add_words first, or write it after "|" exactly as it is saved.`,
      );
    }
    const numbers = tx
      .select({ number: reading.number })
      .from(reading)
      .where(inLevel(reading, s))
      .all()
      .map((x) => x.number);
    const row: Reading = {
      number: r.number ?? Math.max(0, ...numbers) + 1,
      title: r.title.trim(),
      text: r.text.trim(),
      translation: r.translation?.trim() ?? '',
    };
    tx.insert(reading)
      .values({ ...s, ...row })
      .onConflictDoUpdate({
        target: [reading.userId, reading.language, reading.level, reading.number],
        set: { title: row.title, text: row.text, translation: row.translation },
      })
      .run();
    const found = new Set(parts.paragraphs.flat(2).flatMap((run) => run.wordId ?? []));
    return {
      number: row.number,
      title: row.title,
      created: !numbers.includes(row.number),
      wordsFound: found.size,
      notInLevel: parts.unknown,
    };
  });
}

export function removeReading(s: Scope, number: number) {
  return change(s.userId, (tx) => {
    const removed = tx
      .delete(reading)
      .where(and(inLevel(reading, s), eq(reading.number, number)))
      .returning({ number: reading.number, title: reading.title })
      .get();
    if (!removed) throw new ContentProblem(`No reading ${number}.`);
    return removed;
  });
}

// ─── Tests ───

/** A question as a tutor sends it: the texts that can be left out may be missing. */
export type NewQuizQuestion =
  | { kind: 'translate'; from: Side; prompt: string; answers: string[]; note?: string }
  | { kind: 'gap'; sentence: string; hint?: string; translation?: string; note?: string }
  | { kind: 'choice'; prompt: string; answer: string; others: string[]; note?: string };

export type NewQuiz = {
  number?: number;
  title: string;
  lessons?: number[];
  topics?: number[];
  questions: NewQuizQuestion[];
};

const trimmed = (texts: string[]) => [...new Set(texts.map((t) => t.trim()).filter(Boolean))];

function toQuizQuestion(q: NewQuizQuestion): QuizQuestion {
  const note = q.note?.trim() ?? '';
  if (q.kind === 'translate') {
    return { kind: q.kind, from: q.from, prompt: q.prompt.trim(), answers: trimmed(q.answers), note };
  }
  if (q.kind === 'gap') {
    return {
      kind: q.kind,
      sentence: q.sentence.trim(),
      hint: q.hint?.trim() ?? '',
      translation: q.translation?.trim() ?? '',
      note,
    };
  }
  return {
    kind: q.kind,
    prompt: q.prompt.trim(),
    answer: q.answer.trim(),
    others: q.others.map((o) => o.trim()).filter(Boolean),
    note,
  };
}

/**
 * Saves a test, as a new one or over the one with its number. Replacing one removes its
 * results: they were answers to other questions.
 */
export function saveQuiz(s: Scope, q: NewQuiz) {
  const lang = langOf(s);
  const questions = q.questions.map(toQuizQuestion);
  const problems = quizProblems(questions, lang);
  if (problems.length) throw new ContentProblem(`Nothing was saved. ${problems.join(' ')}`);
  return change(s.userId, (tx) => {
    const numbers = tx
      .select({ number: quiz.number })
      .from(quiz)
      .where(inLevel(quiz, s))
      .all()
      .map((x) => x.number);
    const row = {
      number: q.number ?? Math.max(0, ...numbers) + 1,
      title: q.title.trim(),
      lessons: [...new Set(q.lessons ?? [])].sort((a, b) => a - b),
      topics: [...new Set(q.topics ?? [])].sort((a, b) => a - b),
      questions,
    };
    tx.insert(quiz)
      .values({ ...s, ...row })
      .onConflictDoUpdate({
        target: [quiz.userId, quiz.language, quiz.level, quiz.number],
        set: { title: row.title, lessons: row.lessons, topics: row.topics, questions },
      })
      .run();
    const dropped = tx
      .delete(quizAttempt)
      .where(and(inLevel(quizAttempt, s), eq(quizAttempt.quiz, row.number)))
      .returning({ id: quizAttempt.id })
      .all();
    return {
      number: row.number,
      title: row.title,
      created: !numbers.includes(row.number),
      questions: questions.length,
      resultsRemoved: dropped.length,
    };
  });
}

export function removeQuiz(s: Scope, number: number) {
  return change(s.userId, (tx) => {
    const removed = tx
      .delete(quiz)
      .where(and(inLevel(quiz, s), eq(quiz.number, number)))
      .returning({ number: quiz.number, title: quiz.title })
      .get();
    if (!removed) throw new ContentProblem(`No test ${number}.`);
    tx.delete(quizAttempt)
      .where(and(inLevel(quizAttempt, s), eq(quizAttempt.quiz, number)))
      .run();
    return removed;
  });
}

export function quizOf(s: Scope, number: number): Quiz | undefined {
  ensureContent(s.userId);
  return levelQuizzes(s).find((q) => q.number === number);
}

/** Stores an attempt, new or with more of its answers marked, and returns the content version. */
export function saveAttempt(
  s: Scope,
  number: number,
  attempt: { id: string; finishedAt: number; answers: QuizAnswer[] },
  markedAt: number | null,
): number {
  ensureContent(s.userId);
  return db.transaction((tx) => {
    tx.insert(quizAttempt)
      .values({ ...s, ...attempt, quiz: number, markedAt })
      .onConflictDoUpdate({
        target: [quizAttempt.userId, quizAttempt.id],
        set: { answers: attempt.answers, ...(markedAt ? { markedAt } : {}) },
      })
      .run();
    return bump(tx, s.userId);
  });
}

/** How many of the account's attempts Claude has marked since a moment. */
export function attemptsMarkedSince(userId: string, since: number): number {
  return db
    .select({ id: quizAttempt.id })
    .from(quizAttempt)
    .where(
      and(
        eq(quizAttempt.userId, userId),
        isNotNull(quizAttempt.markedAt),
        gt(quizAttempt.markedAt, since),
      ),
    )
    .all().length;
}
