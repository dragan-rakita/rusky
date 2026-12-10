import { describe, expect, it } from 'vitest';
import registry from '../../../content/languages.json';
import {
  checkGap,
  fillGap,
  normalizeAnswer,
  parseGap,
  parseLanguages,
  parseLevelFiles,
} from './index';

const [ru, de, it_] = parseLanguages(registry);

describe('gap sentences', () => {
  it('splits a sentence around its one gap', () => {
    expect(parseGap('Я [чита́ю] кни́гу.')).toEqual({
      before: 'Я ',
      answers: ['чита́ю'],
      after: ' кни́гу.',
    });
    expect(parseGap('[Его́ | Него́] нет.')?.answers).toEqual(['Его́', 'Него́']);
    expect(parseGap('Я [чита́ю|чита́ю] кни́гу.')?.answers).toEqual(['чита́ю']);
    expect(fillGap('Я [чита́ю|чита́ла] кни́гу.')).toBe('Я чита́ю кни́гу.');
  });

  it('refuses no gap, two gaps, an empty gap and a stray bracket', () => {
    expect(parseGap('Я чита́ю кни́гу.')).toBeNull();
    expect(parseGap('Я [чита́ю] [но́вую] кни́гу.')).toBeNull();
    expect(parseGap('Я [ | ] кни́гу.')).toBeNull();
    expect(parseGap('Я [чита́ю] кни́гу]')).toBeNull();
  });

  it('ignores stress marks, case, ё and outer punctuation', () => {
    expect(normalizeAnswer(' Ещё. ', ru)).toBe('еще');
    expect(normalizeAnswer('чита́ю', ru)).toBe('читаю');
    expect(checkGap('читаю', ['чита́ю'], ru)).toBe('right');
    expect(checkGap('Читаю!', ['чита́ю'], ru)).toBe('right');
    expect(checkGap('нового', ['но́вого', 'но́вый'], ru)).toBe('right');
  });

  it('calls one letter off close, and anything else wrong', () => {
    expect(checkGap('читаб', ['чита́ю'], ru)).toBe('close');
    expect(checkGap('читает', ['чита́ю'], ru)).toBe('wrong');
    expect(checkGap('ем', ['ел'], ru)).toBe('wrong');
    expect(checkGap('', ['чита́ю'], ru)).toBe('wrong');
    expect(checkGap('синии', ['си́ний'], ru)).toBe('close');
  });

  it('checks German without case or outer punctuation, with ss for ß', () => {
    expect(normalizeAnswer('  Straße. ', de)).toBe('strasse');
    expect(normalizeAnswer('STRASSE', de)).toBe('strasse');
    expect(checkGap('Strasse', ['Straße'], de)).toBe('right');
    expect(checkGap('straße', ['Straße'], de)).toBe('right');
    expect(checkGap(' wohne! ', ['wohne'], de)).toBe('right');
    expect(checkGap('heisst', ['heißt'], de)).toBe('right');
  });

  it('keeps German umlauts: a missing one is wrong, not a typo', () => {
    expect(normalizeAnswer('Schön', de)).toBe('schön');
    expect(normalizeAnswer('scho\u0308n', de)).toBe('schön');
    expect(checkGap('schon', ['schön'], de)).toBe('wrong');
    expect(checkGap('Mutter', ['Mütter'], de)).toBe('wrong');
    expect(checkGap('schön', ['schon'], de)).toBe('wrong');
    expect(checkGap('schön', ['schön'], de)).toBe('right');
    expect(checkGap('wohnst', ['wohnt'], de)).toBe('close');
    expect(checkGap('Cafe', ['Café'], de)).toBe('wrong');
  });

  it('keeps Italian accents: a missing or a wrong one is wrong, not a typo', () => {
    expect(checkGap('città', ['città'], it_)).toBe('right');
    expect(checkGap('citta', ['città'], it_)).toBe('wrong');
    expect(checkGap('perchè', ['perché'], it_)).toBe('wrong');
    expect(checkGap('e', ['è'], it_)).toBe('wrong');
    expect(checkGap('abitto', ['abito'], it_)).toBe('close');
  });

  it('takes a phone’s apostrophe for a keyboard’s', () => {
    expect(normalizeAnswer('L’amico', it_)).toBe("l'amico");
    expect(checkGap('l’amica', ["l'amica"], it_)).toBe('right');
    expect(checkGap('L’', ["l'"], it_)).toBe('right');
    expect(checkGap('lo', ["l'"], it_)).toBe('wrong');
  });

  it('takes the alternatives after | in German as in Russian', () => {
    const gap = parseGap('Ich [heiße | bin] Anna.');
    expect(gap?.answers).toEqual(['heiße', 'bin']);
    expect(checkGap('heisse', gap!.answers, de)).toBe('right');
    expect(checkGap('Bin', gap!.answers, de)).toBe('right');
    expect(checkGap('ist', gap!.answers, de)).toBe('wrong');
    expect(fillGap('Ich [heiße | bin] Anna.')).toBe('Ich heiße Anna.');
  });

  it('reads gap cards from the content files', () => {
    const files = {
      words: 'id,lesson,category,target,native,english,note\n',
      lessons: 'number,title\n',
      topics: 'number,slug,summary\n5,present-tense,groups\n',
      grammar: '## 5. Present tense\n\nNotes.\n',
      grammarCards:
        'id,topic,label,prompt,prompt_side,answer,answer_side,note,mode,hint,translation\n' +
        'ru-a1-g-05-01,5,PRESENT,знать → ты,target,зна́ешь,target,,,,\n' +
        'ru-a1-g-05-02,5,PRESENT,Я [чита́ю] кни́гу.,target,,target,я → ‑ю,gap,чита́ть,Ја читам књигу.\n',
    };
    const [flip, gap] = parseLevelFiles(files, 'ru', 'a1').grammarCards;
    expect(flip).toMatchObject({ mode: 'flip', hint: '', translation: '' });
    expect(gap).toMatchObject({ mode: 'gap', answer: 'чита́ю', hint: 'чита́ть' });
    const broken = files.grammarCards.replace('[чита́ю]', 'чита́ю');
    expect(() => parseLevelFiles({ ...files, grammarCards: broken }, 'ru', 'a1')).toThrow(
      /one \[gap\]/,
    );
  });
});
