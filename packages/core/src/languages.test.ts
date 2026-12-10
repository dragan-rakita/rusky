import { describe, expect, it } from 'vitest';
import registry from '../../../content/languages.json';
import {
  foreignScript,
  grammarCardId,
  idNumber,
  isLevel,
  nativeScript,
  nounGenders,
  parseLanguages,
  parseLevelFiles,
  splitArticle,
  wordId,
  wordKey,
} from './index';

const languages = parseLanguages(registry);
const [ru, de, it_] = languages;

describe('language registry', () => {
  it('lists Russian first, then German and Italian, each with its own rules', () => {
    expect(languages.map((l) => l.code)).toEqual(['ru', 'de', 'it']);
    expect(ru).toMatchObject({ english: 'Russian', native: 'sr-Cyrl', stress: true });
    expect(ru.levels).toEqual(['a1.1']);
    expect(ru.articles).toBeUndefined();
    expect(de).toMatchObject({ english: 'German', native: 'sr-Latn', stress: false });
    expect(de.levels).toEqual(['a1.1']);
    expect(de.articles).toEqual({ der: 'm', die: 'f', das: 'n' });
    expect(de.fold).toEqual({ ß: 'ss' });
    expect(it_).toMatchObject({ english: 'Italian', native: 'sr-Latn', stress: false });
    expect(it_).toMatchObject({ exactMarks: true, elision: true, speech: 'it-IT' });
    expect(it_.levels).toEqual(['a1.1']);
    expect(it_.articles?.["l'"]).toEqual(['m', 'f']);
  });

  it('knows the genders of each language from its articles', () => {
    expect(nounGenders(ru)).toEqual([]);
    expect(nounGenders(de)).toEqual(['m', 'f', 'n']);
    expect(nounGenders(it_)).toEqual(['m', 'f']);
  });

  it('writes the native side in Cyrillic for Russian and in Latin for German', () => {
    expect(nativeScript(ru)).toBe('Cyrillic');
    expect(nativeScript(de)).toBe('Latin');
  });

  it('refuses a registry with a repeated code, a bad level or an unknown script', () => {
    const copy = () => structuredClone(registry);
    expect(() => parseLanguages([])).toThrow(/at least one/);
    expect(() => parseLanguages([...copy(), copy()[0]])).toThrow(/ru is listed twice/);
    const level = copy();
    level[1].levels = ['A1.1'];
    expect(() => parseLanguages(level)).toThrow(/de needs levels/);
    const script = copy();
    script[1].native = 'sr';
    expect(() => parseLanguages(script)).toThrow(/must name its script/);
    const flag = copy();
    delete (flag[0] as { flag?: string }).flag;
    expect(() => parseLanguages(flag)).toThrow(/ru has no flag/);
    const gender = copy();
    gender[2].articles = { "l'": ['m', 'x'] } as never;
    expect(() => parseLanguages(gender)).toThrow(/it: an article's gender/);
  });
});

describe('levels', () => {
  it('takes CEFR levels and their sub-levels, in lower case', () => {
    for (const level of ['a1', 'a2', 'b1', 'c2', 'a1.1', 'a1.2', 'a2.1']) {
      expect(isLevel(level), level).toBe(true);
    }
    for (const level of ['A1', 'a3', 'd1', 'a1.', 'a1.0', 'a1.1.1', 'a1-1', '']) {
      expect(isLevel(level), level).toBe(false);
    }
  });
});

describe('card ids', () => {
  it('prefixes an id with its language and level, sub-level included', () => {
    expect(wordId('de', 'a1.1', 1)).toBe('de-a1.1-w-001');
    expect(grammarCardId('de', 'a1.1', 1, 1)).toBe('de-a1.1-g-01-01');
    expect(wordId('ru', 'a1', 1)).toBe('ru-a1-w-001');
    expect(grammarCardId('ru', 'a1', 5, 31)).toBe('ru-a1-g-05-31');
    expect(idNumber('de-a1.1-w-012')).toBe(12);
    expect(idNumber('de-a1.1-g-01-07')).toBe(7);
  });

  it('never gives two languages or levels the same id', () => {
    const scopes = languages.flatMap((l) =>
      [...l.levels, 'a1', 'a1.1', 'a1.2', 'a2'].map((level) => [l.code, level] as const),
    );
    const unique = new Set(scopes.map(([code, level]) => `${code}/${level}`));
    const ids = [...unique].flatMap((scope) => {
      const [code, level] = scope.split('/');
      return [wordId(code, level, 1), grammarCardId(code, level, 1, 1)];
    });
    expect(new Set(ids).size).toBe(unique.size * 2);
  });
});

describe('the script of the native side', () => {
  it('finds Latin letters in Serbian for Russian', () => {
    expect(foreignScript('вријеме', ru)).toBeNull();
    expect(foreignScript('Добар дан! (формално)', ru)).toBeNull();
    expect(foreignScript('vrijeme', ru)).toBe('Latin');
    expect(foreignScript('вријеме (vrijeme)', ru)).toBe('Latin');
    expect(foreignScript('ђак, 2 пута', ru)).toBeNull();
  });

  it('finds Cyrillic letters in Serbian for German', () => {
    expect(foreignScript('vrijeme', de)).toBeNull();
    expect(foreignScript('Šta radiš? Đak, čovjek, žena.', de)).toBeNull();
    expect(foreignScript('вријеме', de)).toBe('Cyrillic');
    expect(foreignScript('sto (сто)', de)).toBe('Cyrillic');
    expect(foreignScript('pas, djevojka', it_)).toBeNull();
    expect(foreignScript('пас', it_)).toBe('Cyrillic');
  });
});

describe('German words', () => {
  it('counts a word as a duplicate whatever its case or outer spaces', () => {
    expect(wordKey('  Der Tisch ', de)).toBe(wordKey('der Tisch', de));
    expect(wordKey('WOHNEN', de)).toBe(wordKey('wohnen', de));
  });

  it('keeps ä, ö, ü and ß as letters of their own', () => {
    expect(wordKey('schon', de)).not.toBe(wordKey('schön', de));
    expect(wordKey('die Mutter', de)).not.toBe(wordKey('die Mütter', de));
    expect(wordKey('die Masse', de)).not.toBe(wordKey('die Maße', de));
    expect(wordKey('scho\u0308n', de)).toBe(wordKey('schön', de));
  });

  it('still ignores stress marks in Russian', () => {
    expect(wordKey(' Хорошо́ ', ru)).toBe('хорошо');
    expect(wordKey('ещё', ru)).not.toBe(wordKey('еще', ru));
  });

  it('splits the article off a noun, and only where the language has articles', () => {
    expect(splitArticle('der Tisch', de)).toEqual({
      article: 'der',
      rest: ' Tisch',
      genders: ['m'],
    });
    expect(splitArticle('Die Lampe', de)).toMatchObject({ article: 'Die', genders: ['f'] });
    expect(splitArticle('das Kind', de)).toMatchObject({ genders: ['n'] });
    expect(splitArticle('wohnen', de)).toBeNull();
    expect(splitArticle('derselbe Mann', de)).toBeNull();
    expect(splitArticle('constructor x', de)).toBeNull();
    expect(splitArticle('der Tisch', ru)).toBeNull();
    expect(splitArticle("geht's", de)).toBeNull();
  });

  it('reads gender and plural from a words file', () => {
    const files = {
      words:
        'id,lesson,category,target,native,english,note,gender,plural\n' +
        'de-a1.1-w-001,1,Nouns,der Tisch,sto,table,,m,die Tische\n' +
        'de-a1.1-w-002,1,Verbs,wohnen,stanovati,to live,,,\n',
      lessons: 'number,title\n1,Zu Hause\n',
      topics: 'number,slug,summary\n',
      grammar: '',
      grammarCards: 'id,topic,label,prompt,prompt_side,answer,answer_side,note\n',
    };
    const [noun, verb] = parseLevelFiles(files, 'de', 'a1.1').words;
    expect(noun).toMatchObject({ id: 'de-a1.1-w-001', gender: 'm', plural: 'die Tische' });
    expect(verb).not.toHaveProperty('gender');
    expect(verb).not.toHaveProperty('plural');
    const wrong = files.words.replace(',m,die Tische', ',x,die Tische');
    expect(() => parseLevelFiles({ ...files, words: wrong }, 'de', 'a1.1')).toThrow(/gender "x"/);
  });
});

describe('Italian words', () => {
  it('splits an elided article off its noun, and leaves the gender to the noun', () => {
    expect(splitArticle("l'amico", it_)).toEqual({
      article: "l'",
      rest: 'amico',
      genders: ['m', 'f'],
    });
    expect(splitArticle('L’acqua', it_)).toMatchObject({ article: 'L’', rest: 'acqua' });
    expect(splitArticle('lo zaino', it_)).toMatchObject({ rest: ' zaino', genders: ['m'] });
    expect(splitArticle('la casa', it_)).toMatchObject({ genders: ['f'] });
    expect(splitArticle('gli occhiali', it_)).toMatchObject({ genders: ['m'] });
    expect(splitArticle('abitare', it_)).toBeNull();
    expect(splitArticle("dell'amico", it_)).toBeNull();
  });

  it('counts either apostrophe as the same, and keeps accented letters apart', () => {
    expect(wordKey('l’amico', it_)).toBe(wordKey("L'amico", it_));
    expect(wordKey('e', it_)).not.toBe(wordKey('è', it_));
    expect(wordKey('perché', it_)).not.toBe(wordKey('perchè', it_));
  });
});
