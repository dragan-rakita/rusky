import { ContentError } from './errors';
import { ACUTE } from './stress';
import type { Gender, Language } from './types';

export const GENDERS: readonly Gender[] = ['m', 'f', 'n'];

const LEVEL = /^[abc][12](\.[1-9])?$/;

/** A CEFR level in lower case, or a sub-level of one: a1, b2, a1.1, a2.2. */
export function isLevel(level: string): boolean {
  return LEVEL.test(level);
}

/** The scripts a card's native side can be in, by the subtag of the language's `native`. */
const SCRIPTS: Record<string, { name: string; letter: RegExp }> = {
  Cyrl: { name: 'Cyrillic', letter: /\p{Script=Cyrillic}/u },
  Latn: { name: 'Latin', letter: /\p{Script=Latin}/u },
};

const scriptTag = (language: Language) => language.native?.split('-')[1] ?? '';

/** The script the native side of this language's cards is written in: Cyrillic, Latin. */
export function nativeScript(language: Language): string {
  return SCRIPTS[scriptTag(language)]?.name ?? '';
}

/** The other script found in a text meant for the native side, or null when it has none. */
export function foreignScript(text: string, language: Language): string | null {
  const own = scriptTag(language);
  if (!Object.hasOwn(SCRIPTS, own)) return null;
  for (const [tag, script] of Object.entries(SCRIPTS)) {
    if (tag !== own && script.letter.test(text)) return script.name;
  }
  return null;
}

/**
 * What makes two words of a level the same word: the text without outer spaces, case or
 * stress marks. Letters that carry their own mark (ä, ö, ü, ß) stay different letters.
 */
export function wordKey(text: string, language: Language): string {
  const t = text.trim();
  return straightApostrophes(
    (language.stress ? t.replaceAll(ACUTE, '') : t.normalize('NFC')).toLowerCase(),
  );
}

/** A phone types ’ where a keyboard types ': l’amico is l'amico. */
export const straightApostrophes = (text: string) => text.replace(/[’ʼ]/g, "'");

/** The first word, if it is an article: before a space (`der Tisch`) or elided (`l'amico`). */
const ARTICLE = /^(\p{L}+(?:['’](?=\p{L})|(?=\s)))([\s\S]+)$/u;

/**
 * A noun's article, split off to be drawn in a gender's colour: `der Tisch` → `der`, ` Tisch`;
 * `l'amico` → `l'`, `amico`. `genders` are those the article can show.
 */
export function splitArticle(
  text: string,
  language: Language,
): { article: string; rest: string; genders: Gender[] } | null {
  const m = ARTICLE.exec(text);
  const key = m ? straightApostrophes(m[1]).toLowerCase() : '';
  if (!m || !language.articles || !Object.hasOwn(language.articles, key)) return null;
  return { article: m[1], rest: m[2], genders: [language.articles[key]].flat() };
}

/** The genders a language's nouns have, as its articles show them: m, f, n for German. */
export function nounGenders(language: Language): Gender[] {
  const shown = Object.values(language.articles ?? {}).flat();
  return GENDERS.filter((g) => shown.includes(g));
}

function bad(message: string): never {
  throw new ContentError(`Content error in languages.json: ${message}`);
}

const filled = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/** Checks `content/languages.json`, the registry every language starts in. */
export function parseLanguages(raw: unknown): Language[] {
  if (!Array.isArray(raw) || raw.length === 0) bad('it must list at least one language');
  const codes = new Set<string>();
  for (const l of raw as Language[]) {
    if (!/^[a-z]{2,3}$/.test(l?.code ?? '')) bad(`"${l?.code}" is not a language code`);
    if (codes.has(l.code)) bad(`${l.code} is listed twice`);
    codes.add(l.code);
    for (const key of ['name', 'english', 'flag', 'nativeName', 'nativeEnglish'] as const) {
      if (!filled(l[key])) bad(`${l.code} has no ${key}`);
    }
    if (!Object.hasOwn(SCRIPTS, scriptTag(l))) {
      bad(`${l.code}: native "${l.native}" must name its script, like sr-Cyrl or sr-Latn`);
    }
    if (!Array.isArray(l.levels) || !l.levels.length || !l.levels.every((v) => isLevel(v))) {
      bad(`${l.code} needs levels like a1 or a1.1`);
    }
    if (!Array.isArray(l.weekdays) || l.weekdays.length !== 7) bad(`${l.code} needs 7 weekdays`);
    if (typeof l.stress !== 'boolean') bad(`${l.code} must say if it is written with stress marks`);
    if (
      Object.values(l.articles ?? {})
        .flat()
        .some((g) => !GENDERS.includes(g))
    ) {
      bad(`${l.code}: an article's gender is m, f or n`);
    }
    if (!l.samples || !l.tutor?.examples || !filled(l.tutor.instructions)) {
      bad(`${l.code} is missing its samples or its tutor guide`);
    }
    const example = EXAMPLES.find((key) => !filled(l.tutor.examples[key]));
    if (example) bad(`${l.code} has no tutor example "${example}"`);
    if (l.speech !== undefined && !new RegExp(`^${l.code}(-|$)`).test(l.speech)) {
      bad(
        `${l.code}: speech "${l.speech}" must be a tag of the language itself, like ${l.code}-XX`,
      );
    }
  }
  return raw as Language[];
}

const EXAMPLES: (keyof Language['tutor']['examples'])[] = [
  'gap',
  'hint',
  'prompt',
  'answer',
  'bold',
  'summary',
  'rule',
  'link',
];

/** The tag a voice for the language is looked up by. */
export const speechTag = (language: Language) => language.speech ?? language.code;
