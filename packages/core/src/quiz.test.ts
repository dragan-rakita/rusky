import { describe, expect, it } from 'vitest';
import registry from '../../../content/languages.json';
import {
  markQuiz,
  markQuizAnswer,
  parseLanguages,
  quizModelAnswer,
  quizProblems,
  quizScore,
  type QuizQuestion,
} from './index';

const [ru, de] = parseLanguages(registry);

const toRussian: QuizQuestion = {
  kind: 'translate',
  from: 'native',
  prompt: 'Читам књигу.',
  answers: ['Я чита́ю кни́гу.', 'Чита́ю кни́гу.'],
  note: '',
};
const toSerbian: QuizQuestion = {
  kind: 'translate',
  from: 'target',
  prompt: 'соба́ка',
  answers: ['пас', 'псето'],
  note: '',
};
const gap: QuizQuestion = {
  kind: 'gap',
  sentence: 'Я [чита́ю] кни́гу.',
  hint: 'чита́ть',
  translation: 'Читам књигу.',
  note: '',
};
const choice: QuizQuestion = {
  kind: 'choice',
  prompt: 'ты …',
  answer: 'зна́ешь',
  others: ['зна́ю', 'зна́ет'],
  note: '',
};

describe('marking a test on the device', () => {
  it('marks a translation that matches a listed answer, whatever its case, marks or commas', () => {
    expect(markQuizAnswer(toRussian, 'я читаю книгу', ru)).toBe('right');
    expect(markQuizAnswer(toRussian, 'Читаю, книгу!', ru)).toBe('right');
    expect(markQuizAnswer(toSerbian, ' Псето. ', ru)).toBe('right');
  });

  it('leaves any other translation for a marker, and an empty one wrong', () => {
    expect(markQuizAnswer(toRussian, 'Я книгу читаю', ru)).toBeNull();
    expect(markQuizAnswer(toSerbian, 'pas', ru)).toBeNull();
    expect(markQuizAnswer(toRussian, '  ', ru)).toBe('wrong');
  });

  it('marks a gap as a gap drill is checked: a typo is half a point', () => {
    expect(markQuizAnswer(gap, 'читаю', ru)).toBe('right');
    expect(markQuizAnswer(gap, 'читау', ru)).toBe('half');
    expect(markQuizAnswer(gap, 'читает', ru)).toBe('wrong');
  });

  it('keeps German umlauts exact in a gap', () => {
    const schoen: QuizQuestion = {
      ...gap,
      sentence: 'Das ist [schön].',
      translation: 'To je lijepo.',
    };
    expect(markQuizAnswer(schoen, 'schon', de)).toBe('wrong');
    expect(markQuizAnswer(schoen, 'Schön', de)).toBe('right');
  });

  it('marks a choice by the option picked', () => {
    expect(markQuizAnswer(choice, 'зна́ешь', ru)).toBe('right');
    expect(markQuizAnswer(choice, 'зна́ю', ru)).toBe('wrong');
  });

  it('adds up points and counts what still waits', () => {
    const answers = markQuiz(
      [toRussian, toSerbian, gap, choice],
      ['Я книгу читаю', 'пас', 'читау'],
      ru,
    );
    expect(answers.map((a) => a.mark)).toEqual([null, 'right', 'half', 'wrong']);
    expect(answers.map((a) => a.by)).toEqual([null, 'app', 'app', 'app']);
    expect(quizScore(answers)).toEqual({ points: 1.5, of: 4, unmarked: 1 });
  });

  it('shows the first answer as the right one', () => {
    expect([toRussian, gap, choice].map(quizModelAnswer)).toEqual([
      'Я чита́ю кни́гу.',
      'чита́ю',
      'зна́ешь',
    ]);
  });
});

describe('checking a test before it is saved', () => {
  it('lets a sound test through', () => {
    expect(quizProblems([toRussian, toSerbian, gap, choice], ru)).toEqual([]);
  });

  it('names the question and what is wrong with it', () => {
    const problems = quizProblems(
      [
        { ...toRussian, prompt: 'Citam knjigu.' },
        { ...toSerbian, answers: ['pas'] },
        { ...gap, sentence: 'Я чита́ю кни́гу.' },
        { ...choice, others: ['зна́ешь'] },
        { ...choice, others: [] },
      ],
      ru,
    );
    expect(problems).toHaveLength(5);
    expect(problems[0]).toContain('Question 1: the prompt "Citam knjigu." has Latin letters');
    expect(problems[1]).toContain('Question 2: the answer "pas"');
    expect(problems[2]).toContain('exactly one part in square brackets');
    expect(problems[3]).toBe('Question 4 has the same option twice.');
    expect(problems[4]).toBe('Question 5 needs at least one wrong option.');
  });

  it('refuses a test with no questions', () => {
    expect(quizProblems([], de)).toEqual(['A test needs at least one question.']);
  });
});
