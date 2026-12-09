import { languages } from 'virtual:rusky/content';
import {
  tracksOf,
  type Card,
  type ContentResponse,
  type Language,
  type LevelContent,
} from '@rusky/core';
import { openRuskyDb } from '../progress/db';
import { settings } from '../settings/settings.svelte';

const CACHE_KEY = 'content';

const emptyLevel = (language: string, level: string): LevelContent => ({
  language,
  level,
  lessons: [],
  words: [],
  topics: [],
  grammarCards: [],
  readings: [],
  quizzes: [],
});

class ContentStore {
  languages = languages;
  /** The signed-in account's words and grammar; null until they are downloaded once. */
  remote = $state.raw<ContentResponse | null>(null);
  /** The device's copy has been looked for, so a null `remote` means there is none. */
  ready = $state(false);
  levels = $derived(this.remote?.levels ?? {});

  language = $derived(languages.find((l) => l.code === settings.values.language) ?? languages[0]);
  levelCodes = $derived(this.levelCodesOf(this.language.code));
  level = $derived(
    this.levels[`${this.language.code}/${this.levelCodeOf(this.language)}`] ??
      emptyLevel(this.language.code, this.language.levels[0]),
  );
  cards = $derived<Card[]>([...this.level.words, ...this.level.grammarCards]);
  /** Content cached before readings existed has none. */
  readings = $derived(this.level.readings ?? []);
  /** Content cached before tests existed has none. */
  quizzes = $derived(this.level.quizzes ?? []);
  tracks = $derived(tracksOf(this.cards));
  categories = $derived(new Set(this.level.words.map((w) => w.category)).size);

  /** Short code for each side's label on the card: RU, SR. */
  targetCode = $derived(this.language.code.toUpperCase());
  nativeCode = $derived(this.language.native.split('-')[0].toUpperCase());

  levelCodesOf(code: string) {
    return Object.keys(this.levels)
      .filter((k) => k.startsWith(`${code}/`))
      .map((k) => k.split('/')[1])
      .sort();
  }

  /** The level last chosen in the language while the account has it, else its first. */
  levelCodeOf(language: Language) {
    const codes = this.levelCodesOf(language.code);
    const chosen = settings.of(language.code).level;
    return chosen && codes.includes(chosen) ? chosen : (codes[0] ?? language.levels[0]);
  }

  topic(slug: string) {
    return this.level.topics.find((t) => t.slug === slug);
  }

  reading(number: number) {
    return this.readings.find((r) => r.number === number);
  }

  quiz(number: number) {
    return this.quizzes.find((q) => q.number === number);
  }

  /** The account's content as last downloaded, so it is there offline from the first paint. */
  async loadCached() {
    try {
      const db = await openRuskyDb();
      this.remote = ((await db.get('meta', CACHE_KEY)) as ContentResponse | undefined) ?? null;
    } catch (e) {
      console.error('Could not read cached content', e);
    } finally {
      this.ready = true;
    }
  }

  /** Downloads the account's content when the server's version differs from the cached one. */
  async refresh(version: number) {
    if (this.remote?.version === version) return;
    try {
      const res = await fetch('/api/content', { credentials: 'include' });
      if (!res.ok) return;
      const body = (await res.json()) as ContentResponse;
      this.remote = body;
      const db = await openRuskyDb();
      await db.put('meta', body, CACHE_KEY);
    } catch (e) {
      console.error('Could not download content', e);
    }
  }

  /** Forgets the downloaded content, after signing out. */
  async clear() {
    this.remote = null;
    try {
      const db = await openRuskyDb();
      await db.delete('meta', CACHE_KEY);
    } catch (e) {
      console.error('Could not clear cached content', e);
    }
  }
}

export const content = new ContentStore();
