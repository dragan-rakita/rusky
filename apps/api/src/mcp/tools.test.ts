import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeAll, describe, expect, it } from 'vitest';

// The API reads its settings when its modules load, so they are set before those imports.
const api = path.resolve(import.meta.dirname, '../..');
process.env.DATABASE_URL = ':memory:';
process.env.ORIGIN = 'http://localhost:1389';
process.env.BETTER_AUTH_SECRET = 'test-secret';
process.env.CONTENT_DIR = path.resolve(api, '../../content');

const { db } = await import('../db');
const { review, user } = await import('../db/schema');
const { loadAllLevels } = await import('../content/store');
const { createMcpServer } = await import('./server');
const { submitAttempt } = await import('../quiz/attempts');

const USER = 'user-1';
const client = new Client({ name: 'test', version: '0' });

type Word = { id: string; target: string; gender?: string; plural?: string };

/** A tool's JSON result, or the message it refused with. */
async function call<T = Record<string, never>>(name: string, args: Record<string, unknown> = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content as { text: string }[])[0].text;
  return res.isError
    ? { error: text, data: undefined }
    : { error: '', data: JSON.parse(text) as T };
}

const de = { language: 'de', level: 'a1.1' };
const it_ = { language: 'it', level: 'a1.1' };

beforeAll(async () => {
  migrate(db, { migrationsFolder: path.join(api, 'drizzle') });
  db.insert(user).values({ id: USER, name: 'Test', email: 'test@example.com' }).run();
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createMcpServer({ userId: USER, clientId: 'test', scopes: ['cards'] }).connect(a);
  await client.connect(b);
});

describe('the connector with several languages', () => {
  it('tells Claude about every language', async () => {
    const instructions = client.getInstructions() ?? '';
    expect(instructions).toContain(
      'Russian (ru, level a1.1), German (de, level a1.1) and Italian (it, level a1.1)',
    );
    expect(instructions).toContain('Italian (it): no stress marks, but every accent');
    expect(instructions).toContain('Cyrillic script (ћирилица)');
    expect(instructions).toContain('Latin script (latinica)');
    expect(instructions).toContain('Call get_overview first');
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(18);
    const args = tools.find((t) => t.name === 'add_words')!.inputSchema.properties as Record<
      string,
      { description: string }
    >;
    expect(args.language.description).toBe('Language code: ru or de or it. Defaults to ru.');
    const update = tools.find((t) => t.name === 'update_word')!.inputSchema.properties as Record<
      string,
      { description: string }
    >;
    expect(update.gender.description).toContain('de: m, f, n (der = m, die = f, das = n).');
    expect(update.gender.description).toContain("it: m, f (il = m, lo = m, la = f, l' = m or f,");
  });

  it('keeps Russian as it was: the default language, its level and its ids', async () => {
    const overview = await call<{ language: string; level: string; totals: { words: number } }>(
      'get_overview',
    );
    expect(overview.data).toMatchObject({ language: 'ru', level: 'a1.1', totals: { words: 169 } });
    const words = (await call<Word[]>('list_words', { lesson: 1 })).data!;
    expect(words[0]).toMatchObject({ id: 'ru-a1-w-001', target: 'Приве́т!' });
    expect(words[0]).not.toHaveProperty('gender');

    const added = await call<{ added: Word[] }>('add_words', {
      lesson: 1,
      words: [{ target: 'небоскрёб', native: 'небодер', gender: 'm', plural: 'небоскрёбы' }],
    });
    expect(added.data!.added).toEqual([{ id: 'ru-a1.1-w-170', target: 'небоскрёб' }]);
    const found = (await call<Word[]>('list_words', { search: 'небоскр' })).data!;
    const table = found.find((w) => w.id === 'ru-a1.1-w-170');
    expect(table).toMatchObject({ target: 'небоскрёб' });
    expect(table).not.toHaveProperty('gender');
    expect(table).not.toHaveProperty('plural');
  });

  it('starts German a1.1 empty, with no error', async () => {
    const overview = await call('get_overview', de);
    expect(overview.error).toBe('');
    expect(overview.data).toMatchObject({
      language: 'de',
      level: 'a1.1',
      lessons: [],
      grammarTopics: [],
      totals: { words: 0, grammarCards: 0 },
      progress: { of: 0, dueToday: 0 },
    });
    expect((await call('get_overview', { language: 'de' })).data).toMatchObject({ level: 'a1.1' });
    expect((await call('get_overview', { language: 'DE', level: 'A1.2' })).data).toMatchObject({
      language: 'de',
      level: 'a1.2',
    });
  });

  it('refuses a language or a level it does not know', async () => {
    expect((await call('get_overview', { language: 'fr' })).error).toMatch(/Known: ru, de, it/);
    expect((await call('get_overview', { level: 'a1.x' })).error).toMatch(/a1\.1, a1\.2/);
  });

  it('adds German words with gender and plural, under German ids', async () => {
    const added = await call<{ added: Word[] }>('add_words', {
      ...de,
      lesson: 1,
      lessonTitle: 'Zu Hause',
      words: [
        { target: 'der Tisch', native: 'sto', gender: 'm', plural: 'die Tische' },
        { target: 'die Lampe', native: 'lampa', gender: 'f', plural: '-n' },
        { target: 'das Kind', native: 'dijete', gender: 'n', plural: 'die Kinder' },
        { target: 'wohnen', native: 'stanovati' },
      ],
    });
    expect(added.data!.added.map((w) => w.id)).toEqual([
      'de-a1.1-w-001',
      'de-a1.1-w-002',
      'de-a1.1-w-003',
      'de-a1.1-w-004',
    ]);
    const words = (await call<Word[]>('list_words', de)).data!;
    expect(words[0]).toMatchObject({ target: 'der Tisch', gender: 'm', plural: 'die Tische' });
    expect(words[1]).toMatchObject({ gender: 'f', plural: '-n' });
    expect(words[3]).not.toHaveProperty('gender');

    const level = loadAllLevels(USER).levels['de/a1.1'];
    expect(level.words[2]).toMatchObject({ target: 'das Kind', gender: 'n', plural: 'die Kinder' });
    expect(Object.keys(loadAllLevels(USER).levels).sort()).toEqual(['de/a1.1', 'ru/a1.1']);
  });

  it('skips a German duplicate by case, and keeps umlauts apart', async () => {
    const again = await call<{ added: Word[]; skipped: { existingId: string }[] }>('add_words', {
      ...de,
      lesson: 1,
      words: [
        { target: ' Der Tisch ', native: 'sto' },
        { target: 'schon', native: 'već' },
        { target: 'schön', native: 'lijep' },
      ],
    });
    expect(again.data!.skipped).toMatchObject([{ existingId: 'de-a1.1-w-001' }]);
    expect(again.data!.added.map((w) => w.target)).toEqual(['schon', 'schön']);
  });

  it('corrects a German word, and refuses a gender its article contradicts', async () => {
    const fixed = await call<Word>('update_word', { ...de, id: 'de-a1.1-w-002', plural: '' });
    expect(fixed.data).toMatchObject({ id: 'de-a1.1-w-002', gender: 'f' });
    expect(fixed.data).not.toHaveProperty('plural');
    const wrong = await call('update_word', { ...de, id: 'de-a1.1-w-001', gender: 'f' });
    expect(wrong.error).toMatch(/"der Tisch" is written with der/);
  });

  it('adds Italian nouns with an elided article, and refuses a gender Italian has not', async () => {
    const added = await call<{ added: Word[] }>('add_words', {
      ...it_,
      lesson: 1,
      lessonTitle: 'A casa',
      words: [
        { target: "l'amico", native: 'prijatelj', gender: 'm', plural: 'gli amici' },
        { target: 'l’acqua', native: 'voda', gender: 'f' },
        { target: 'la casa', native: 'kuća', gender: 'f', plural: 'le case' },
        { target: 'abitare', native: 'stanovati' },
      ],
    });
    expect(added.data!.added.map((w) => w.id)).toEqual([
      'it-a1.1-w-001',
      'it-a1.1-w-002',
      'it-a1.1-w-003',
      'it-a1.1-w-004',
    ]);
    const again = await call<{ skipped: { existingId: string }[] }>('add_words', {
      ...it_,
      lesson: 1,
      words: [{ target: 'L’amico', native: 'prijatelj', gender: 'm' }],
    });
    expect(again.data!.skipped).toMatchObject([{ existingId: 'it-a1.1-w-001' }]);

    const neuter = await call('add_words', {
      ...it_,
      lesson: 1,
      words: [{ target: 'il libro', native: 'knjiga', gender: 'n' }],
    });
    expect(neuter.error).toBe(
      '"il libro" was given gender n, but Italian nouns are m, f. Nothing was saved.',
    );
    const wrong = await call('update_word', { ...it_, id: 'it-a1.1-w-003', gender: 'm' });
    expect(wrong.error).toMatch(/"la casa" is written with la, the article of gender f/);
    const either = await call<Word>('update_word', { ...it_, id: 'it-a1.1-w-001', gender: 'f' });
    expect(either.data).toMatchObject({ target: "l'amico", gender: 'f' });
  });

  it('refuses Serbian in the wrong script, and saves none of the batch', async () => {
    const cyrillic = await call('add_words', {
      ...de,
      lesson: 1,
      words: [
        { target: 'die Tür', native: 'vrata' },
        { target: 'das Fenster', native: 'прозор' },
      ],
    });
    expect(cyrillic.error).toBe(
      'German (de) cards have Serbian in Latin script, but native "прозор" has Cyrillic letters. Nothing was saved: write it in Latin script and send again.',
    );
    expect((await call<Word[]>('list_words', { ...de, search: 'Tür' })).data).toEqual([]);

    const latin = await call('add_words', {
      lesson: 1,
      words: [{ target: 'окно́', native: 'prozor' }],
    });
    expect(latin.error).toMatch(/Russian \(ru\) cards have Serbian in Cyrillic script.*"prozor"/);
    const patched = await call('update_word', { id: 'ru-a1-w-001', native: 'Ćao!' });
    expect(patched.error).toMatch(/Latin letters/);
  });

  it('adds German gap drills, and checks their translation too', async () => {
    const topic = await call('save_grammar_topic', {
      ...de,
      number: 1,
      title: 'Präsens',
      markdown: '| ich | wohn**e** |\n| --- | --- |',
    });
    expect(topic.data).toMatchObject({ number: 1, slug: 'prasens', created: true });

    const drills = await call<{ added: { id: string; answer: string }[]; skipped: unknown[] }>(
      'add_gap_drills',
      {
        ...de,
        topic: 1,
        drills: [
          { label: 'Präsens', sentence: 'Ich [wohne] in Wien.', translation: 'Stanujem u Beču.' },
          {
            label: 'Präsens',
            sentence: 'Die [Straße|Strasse] ist lang.',
            translation: 'Ulica je duga.',
          },
          { label: 'Präsens', sentence: 'ich [WOHNE] in wien', translation: 'Stanujem u Beču.' },
        ],
      },
    );
    expect(drills.data!.added).toEqual([
      { id: 'de-a1.1-g-01-01', prompt: 'Ich [wohne] in Wien.', answer: 'wohne' },
      { id: 'de-a1.1-g-01-02', prompt: 'Die [Straße|Strasse] ist lang.', answer: 'Straße' },
    ]);
    expect(drills.data!.skipped).toHaveLength(1);

    const cyrillic = await call('add_gap_drills', {
      ...de,
      topic: 1,
      drills: [{ label: 'Präsens', sentence: 'Du [wohnst] hier.', translation: 'Станујеш овдје.' }],
    });
    expect(cyrillic.error).toMatch(/translation "Станујеш овдје\." has Cyrillic letters/);
    const patched = await call('update_grammar_card', {
      ...de,
      id: 'de-a1.1-g-01-01',
      translation: 'Станујем у Бечу.',
    });
    expect(patched.error).toMatch(/Cyrillic letters/);
  });

  it('saves a reading from the words of the level, follows its links and lists what the level lacks', async () => {
    const saved = await call<{
      number: number;
      created: boolean;
      wordsFound: number;
      notInLevel: string[];
    }>('save_reading', {
      title: 'До́ма',
      text: 'Приве́т! Меня́ зову́т А́нна.\n\nЯ {чита́ю|чита́ть} {кни́гу|кни́га} до́ма.',
      translation: 'Ћао! Зовем се Ана.\n\nЧитам књигу код куће.',
    });
    expect(saved.data).toEqual({
      number: 1,
      title: 'До́ма',
      created: true,
      wordsFound: 5,
      notInLevel: ['А́нна', 'до́ма'],
    });
    expect((await call('get_reading', { number: 1 })).data).toMatchObject({
      title: 'До́ма',
      text: 'Приве́т! Меня́ зову́т А́нна.\n\nЯ {чита́ю|чита́ть} {кни́гу|кни́га} до́ма.',
    });
    expect((await call('get_overview')).data).toMatchObject({
      readings: [{ number: 1, title: 'До́ма' }],
    });
    expect(loadAllLevels(USER).levels['ru/a1.1'].readings).toHaveLength(1);

    const renamed = await call<{ created: boolean }>('save_reading', {
      number: 1,
      title: 'Кни́га',
      text: 'Я {чита́ю|чита́ть}.',
    });
    expect(renamed.data).toMatchObject({
      number: 1,
      created: false,
      wordsFound: 2,
      notInLevel: [],
    });
  });

  it('refuses a reading that links to no word, or whose translation is in the wrong script', async () => {
    const broken = await call('save_reading', { title: 'Ко́шка', text: 'Я ви́жу {ко́шку|ко́шка}.' });
    expect(broken.error).toBe(
      '{ко́шку|ко́шка} links to no word of Russian a1.1. Nothing was saved: add the word with add_words first, or write it after "|" exactly as it is saved.',
    );
    const latin = await call('save_reading', { title: 'Дом', text: 'Дом.', translation: 'Kuća.' });
    expect(latin.error).toMatch(/translation "Kuća\." has Latin letters/);
    expect((await call('get_overview')).data).toMatchObject({ readings: [{ number: 1 }] });
    expect((await call('get_reading', { number: 2 })).error).toBe(
      'No reading 2. Readings: 1 Кни́га.',
    );
    expect((await call('remove_reading', { number: 1 })).data).toEqual({
      number: 1,
      title: 'Кни́га',
    });
    expect((await call('get_reading', { number: 1 })).error).toBe(
      'No reading 1. Readings: none yet.',
    );
  });

  it('lists only the words practised, or only the ones not practised yet', async () => {
    db.insert(review)
      .values({
        id: 'r1',
        userId: USER,
        cardId: 'ru-a1-w-021',
        grade: 'knew',
        firstSide: 'target',
        reviewedAt: 1,
      })
      .run();
    const seen = (await call<Word[]>('list_words', { seen: true })).data!;
    expect(seen.map((w) => w.target)).toEqual(['кни́га']);
    const fresh = (await call<Word[]>('list_words', { seen: false })).data!;
    expect(fresh.some((w) => w.id === 'ru-a1-w-021')).toBe(false);
    expect(fresh.length).toBe((await call<Word[]>('list_words')).data!.length - 1);
  });
});

describe('tests', () => {
  const questions = [
    { kind: 'translate', from: 'native', prompt: 'Читам књигу.', answers: ['Я чита́ю кни́гу.'] },
    { kind: 'translate', from: 'target', prompt: 'кни́га', answers: ['књига'] },
    { kind: 'gap', sentence: 'Я [чита́ю] кни́гу.', hint: 'чита́ть', translation: 'Читам књигу.' },
    { kind: 'choice', prompt: 'ты …', answer: 'зна́ешь', others: ['зна́ю', 'зна́ет'] },
  ];
  const attempt = {
    language: 'ru',
    level: 'a1.1',
    quiz: 1,
    id: 'attempt-1',
    finishedAt: 5,
    answers: [
      { given: 'Я книга читаю' },
      { given: 'књига' },
      { given: 'читаю' },
      { given: 'зна́ю' },
    ],
  };
  type Tests = { tests: { taken: number; lastResult: unknown }[] };

  it('saves a test, lists it in the overview and gives it to the app', async () => {
    const saved = await call('save_test', { title: 'Lessons 1–2', lessons: [2, 1], questions });
    expect(saved.data).toEqual({
      number: 1,
      title: 'Lessons 1–2',
      created: true,
      questions: 4,
      resultsRemoved: 0,
    });
    expect((await call<Tests>('get_overview')).data!.tests).toEqual([
      {
        number: 1,
        title: 'Lessons 1–2',
        lessons: [1, 2],
        topics: [],
        questions: 4,
        taken: 0,
        lastResult: null,
      },
    ]);
    const quiz = loadAllLevels(USER).levels['ru/a1.1'].quizzes[0];
    expect(quiz.questions[2]).toEqual({ ...questions[2], note: '' });
    expect(quiz.attempts).toEqual([]);
  });

  it('refuses a test with a broken question, naming each one', async () => {
    const bad = await call('save_test', {
      title: 'Broken',
      questions: [
        { kind: 'translate', from: 'native', prompt: 'Citam.', answers: ['Я чита́ю.'] },
        { kind: 'gap', sentence: 'Я чита́ю.' },
      ],
    });
    expect(bad.error).toMatch(/^Nothing was saved\. Question 1: the prompt "Citam\." has Latin/);
    expect(bad.error).toContain('Question 2: "Я чита́ю." needs exactly one part in square brackets');
    expect(loadAllLevels(USER).levels['ru/a1.1'].quizzes).toHaveLength(1);
  });

  it('marks an attempt itself, asks a marker for the rest and keeps a mark once given', async () => {
    const asked: number[][] = [];
    const marker = async (_language: unknown, _level: string, items: { item: number }[]) => {
      asked.push(items.map((i) => i.item));
      return new Map(items.map((i) => [i.item, { mark: 'half' as const, comment: 'Падеж.' }]));
    };
    const version = loadAllLevels(USER).version;

    const unmarked = await submitAttempt(USER, attempt, null);
    expect(unmarked.attempt.answers.map((a) => a.mark)).toEqual([null, 'right', 'right', 'wrong']);
    expect(unmarked.contentVersion).toBe(version + 1);

    const marked = await submitAttempt(USER, attempt, marker);
    expect(asked).toEqual([[0]]);
    expect(marked.attempt.answers[0]).toEqual({
      given: 'Я книга читаю',
      mark: 'half',
      by: 'claude',
      comment: 'Падеж.',
    });

    const again = await submitAttempt(
      USER,
      { ...attempt, answers: attempt.answers.map((a) => ({ ...a, mark: 'right' as const })) },
      marker,
    );
    expect(asked).toHaveLength(1);
    expect(again.attempt.answers.map((a) => a.by)).toEqual(['claude', 'app', 'app', 'app']);

    const test = (await call<{ attempts: unknown[] }>('get_test', { number: 1 })).data!;
    expect(test.attempts).toEqual([marked.attempt]);
    expect((await call<Tests>('get_overview')).data!.tests[0]).toMatchObject({
      taken: 1,
      lastResult: { points: 2.5, of: 4, unmarked: 0 },
    });
  });

  it("takes the learner's own mark where nobody else gave one", async () => {
    const own = await submitAttempt(
      USER,
      {
        ...attempt,
        id: 'attempt-2',
        answers: [
          { given: 'Книгу читаю я', mark: 'right' },
          { given: '' },
          { given: 'читает', mark: 'right' },
          { given: '' },
        ],
      },
      null,
    );
    expect(own.attempt.answers.map((a) => [a.mark, a.by])).toEqual([
      ['right', 'self'],
      ['wrong', 'app'],
      ['wrong', 'app'],
      ['wrong', 'app'],
    ]);
  });

  it('refuses an attempt at a test that is gone or was rewritten', async () => {
    await expect(submitAttempt(USER, { ...attempt, quiz: 9 }, null)).rejects.toThrow(
      'There is no test 9.',
    );
    await expect(
      submitAttempt(USER, { ...attempt, answers: [{ given: '' }] }, null),
    ).rejects.toThrow('Test 1 has changed since it was taken.');
  });

  it('drops the results of a test that is replaced, and the test when it is removed', async () => {
    const replaced = await call('save_test', {
      number: 1,
      title: 'Lessons 1–2',
      questions: questions.slice(0, 2),
    });
    expect(replaced.data).toMatchObject({ created: false, questions: 2, resultsRemoved: 2 });
    expect((await call('remove_test', { number: 1 })).data).toEqual({
      number: 1,
      title: 'Lessons 1–2',
    });
    expect((await call('get_test', { number: 1 })).error).toBe('No test 1. Tests: none yet.');
  });
});
