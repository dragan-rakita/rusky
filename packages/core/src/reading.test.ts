import { describe, expect, it } from 'vitest';
import registry from '../../../content/languages.json';
import {
  ANSWER_GRADE,
  checkWord,
  parseLanguages,
  readingParts,
  readingPlainText,
  speakable,
  speechTag,
  type WordCard,
} from './index';

const [ru, de, it_] = parseLanguages(registry);

const word = (id: string, target: string, extra: Partial<WordCard> = {}): WordCard => ({
  kind: 'word',
  id,
  lesson: 1,
  category: '',
  target,
  native: '',
  english: '',
  note: '',
  ...extra,
});

describe('a typed word', () => {
  it('is checked as a gap answer: stress marks, case, ё and outer punctuation aside', () => {
    expect(checkWord('книга', word('w1', 'кни́га'), ru)).toBe('right');
    expect(checkWord('Ещё!', word('w1', 'ещё'), ru)).toBe('right');
    expect(checkWord('кнгиа', word('w1', 'кни́га'), ru)).toBe('wrong');
    expect(checkWord('книгу', word('w1', 'кни́га'), ru)).toBe('close');
  });

  it('leaves out placeholders and the slashes between forms', () => {
    expect(checkWord('меня зовут', word('w1', 'Меня́ зову́т ...'), ru)).toBe('right');
    expect(checkWord('Мне года лет', word('w1', 'Мне ... го́да / лет.'), ru)).toBe('right');
    expect(checkWord('мой/моя/моё/мои', word('w1', 'мой / моя́ / моё / мои́'), ru)).toBe('right');
    expect(checkWord('ich heiße', word('w1', 'Ich heiße …'), de)).toBe('right');
  });

  it('says when a German noun lacks only its article, and a wrong article is wrong', () => {
    const tisch = word('w1', 'der Tisch', { gender: 'm' });
    expect(checkWord('der tisch', tisch, de)).toBe('right');
    expect(checkWord('Tisch', tisch, de)).toBe('article');
    expect(checkWord('die Tisch', tisch, de)).toBe('wrong');
    expect(checkWord('der Tish', tisch, de)).toBe('close');
    expect(checkWord('schon', word('w2', 'schön'), de)).toBe('wrong');
    expect(ANSWER_GRADE.article).toBe('almost');
  });

  it('says when an Italian noun lacks only its elided article', () => {
    const amico = word('w1', "l'amico", { gender: 'm' });
    expect(checkWord('l’amico', amico, it_)).toBe('right');
    expect(checkWord('amico', amico, it_)).toBe('article');
    expect(checkWord('il amico', amico, it_)).toBe('wrong');
  });
});

describe('readings', () => {
  const words = [
    word('w1', 'кни́га'),
    word('w2', 'чита́ть'),
    word('w3', 'до свида́ния'),
    word('w4', 'Приве́т!'),
    word('w5', 'мой / моя́ / моё / мои́'),
    word('w6', 'Меня́ зову́т ...'),
  ];

  it('finds words written as saved, the longest phrase first, and follows links', () => {
    const parts = readingParts(
      'Приве́т! Меня́ зову́т А́нна.\nЯ {чита́ю|чита́ть} мою́ {кни́гу|кни́га}.\n\nДо свида́ния!',
      words,
      ru,
    );
    expect(parts.paragraphs).toEqual([
      [
        [
          { text: 'Приве́т', wordId: 'w4' },
          { text: '! ' },
          { text: 'Меня́ зову́т', wordId: 'w6' },
          { text: ' А́нна.' },
        ],
        [
          { text: 'Я ' },
          { text: 'чита́ю', wordId: 'w2' },
          { text: ' мою́ ' },
          { text: 'кни́гу', wordId: 'w1' },
          { text: '.' },
        ],
      ],
      [[{ text: 'До свида́ния', wordId: 'w3' }, { text: '!' }]],
    ]);
    expect(parts.unknown).toEqual(['А́нна', 'Я', 'мою́']);
    expect(parts.broken).toEqual([]);
  });

  it('finds one form of a word written with slashes, and reports a link to no word', () => {
    const parts = readingParts('Это моя́ {ко́шка|ко́шка}.', words, ru);
    expect(parts.paragraphs[0][0]).toEqual([
      { text: 'Это ' },
      { text: 'моя́', wordId: 'w5' },
      { text: ' ко́шка.' },
    ]);
    expect(parts.broken).toEqual(['ко́шка|ко́шка']);
    expect(parts.unknown).toEqual(['Это']);
  });

  it('finds a German noun without its article, ignoring case', () => {
    const parts = readingParts(
      'Der Tisch ist neu. {Wohnst|wohnen} du hier?',
      [word('d1', 'der Tisch', { gender: 'm' }), word('d2', 'wohnen')],
      de,
    );
    expect(parts.paragraphs[0][0].filter((r) => r.wordId)).toEqual([
      { text: 'Der Tisch', wordId: 'd1' },
      { text: 'Wohnst', wordId: 'd2' },
    ]);
  });

  it('strips an article only off a noun: a phrase keeps its first word', () => {
    const parts = readingParts(
      'Das ist mein Tisch.',
      [word('d1', 'der Tisch', { gender: 'm' }), word('d2', 'das ist')],
      de,
    );
    expect(parts.paragraphs[0][0].filter((r) => r.wordId)).toEqual([
      { text: 'Das ist', wordId: 'd2' },
      { text: 'Tisch', wordId: 'd1' },
    ]);
    const lone = readingParts('Ist er hier?', [word('d2', 'das ist')], de);
    expect(lone.paragraphs[0][0].some((r) => r.wordId)).toBe(false);
  });

  it('finds an Italian noun after an elided word, and an elided noun whole', () => {
    const words = [
      word('i1', "l'amico", { gender: 'm' }),
      word('i2', 'la casa', { gender: 'f' }),
      word('i3', 'abitare'),
    ];
    const parts = readingParts("L’amico {abita|abitare} nella casa dell'amico.", words, it_);
    expect(parts.paragraphs[0][0].filter((r) => r.wordId)).toEqual([
      { text: 'L’amico', wordId: 'i1' },
      { text: 'abita', wordId: 'i3' },
      { text: 'casa', wordId: 'i2' },
      { text: 'amico', wordId: 'i1' },
    ]);
    expect(parts.unknown).toEqual(['nella', "dell'"]);
    const german = readingParts("Wie geht's?", [], de);
    expect(german.unknown).toEqual(['Wie', "geht's"]);
  });

  it('reads aloud without marks, placeholders or links', () => {
    expect(readingPlainText('Я {чита́ю|чита́ть}.')).toBe('Я чита́ю.');
    expect(speakable('Я {чита́ю|чита́ть} кни́гу.')).toBe('Я читаю книгу.');
    expect(speakable('Меня́ зову́т ...')).toBe('Меня зовут');
    expect(speakable('мой / моя́ / моё')).toBe('мой, моя, моё');
    expect(speakable('знать → ты')).toBe('знать, ты');
    expect(speechTag(ru)).toBe('ru-RU');
    expect(speechTag({ ...de, speech: undefined })).toBe('de');
  });

  it('refuses a voice tag of another language', () => {
    const copy = structuredClone(registry);
    copy[1].speech = 'ru-RU';
    expect(() => parseLanguages(copy)).toThrow(/de: speech "ru-RU"/);
  });
});
