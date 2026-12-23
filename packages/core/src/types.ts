/** Which side of a card: the language being learned, or the one you already speak. */
export type Side = 'target' | 'native';

/** `done` retires a card: it never comes back until it is graded again. */
export type Grade = 'again' | 'almost' | 'knew' | 'done';

/** The grades that keep a card in the boxes. */
export type BoxGrade = Exclude<Grade, 'done'>;

/** A noun's gender in a language with articles: masculine, feminine, neuter. */
export type Gender = 'm' | 'f' | 'n';

export type WordCard = {
  kind: 'word';
  id: string;
  lesson: number;
  category: string;
  target: string;
  native: string;
  english: string;
  note: string;
  /** Nouns of a language with articles; its article is drawn in this gender's colour. */
  gender?: Gender;
  /** The plural, whole (`die Tische`) or as an ending (`-e`), shown under the word. */
  plural?: string;
};

/** `flip`: turn the card over and grade yourself. `gap`: type the missing part of a sentence. */
export type GrammarMode = 'flip' | 'gap';

export type GrammarCard = {
  kind: 'grammar';
  id: string;
  topic: number;
  label: string;
  /** For a gap card, the whole sentence with the part to type in brackets: `Я [чита́ю] кни́гу.` */
  prompt: string;
  promptSide: Side;
  /** For a gap card, the first answer in the brackets. */
  answer: string;
  answerSide: Side;
  note: string;
  mode: GrammarMode;
  /** Gap cards: what to change, shown in the gap (`чита́ть`), or empty. */
  hint: string;
  /** Gap cards: the whole sentence in the native language. */
  translation: string;
};

export type Card = WordCard | GrammarCard;

/**
 * A card practised from one side. A word has two, each with its own box: knowing it from
 * the target language is not knowing it from the native one. A grammar card has one.
 */
export type Track = {
  /** The key of its state in what `replay` returns. */
  id: string;
  card: Card;
  side: Side;
};

export type Lesson = {
  number: number;
  title: string;
  wordCount: number;
};

export type GrammarTopic = {
  number: number;
  slug: string;
  title: string;
  summary: string;
  html: string;
  cardCount: number;
};

/**
 * A short text to read, made from the level's words. `text` is paragraphs split by a blank
 * line; a form that is not a word as saved links to it as `{кни́гу|кни́га}`.
 */
export type Reading = {
  number: number;
  title: string;
  text: string;
  /** The whole text in the native language, or empty. */
  translation: string;
};

/** What one answer of a test is worth: a point, half a point, nothing. */
export type QuizMark = 'right' | 'half' | 'wrong';

/**
 * One question of a test. `translate`: the prompt typed in the other language, a word or a
 * whole sentence. `gap`: a sentence with one part to type, written as a gap drill is.
 * `choice`: the right answer picked from a few.
 */
export type QuizQuestion =
  | {
      kind: 'translate';
      /** The side the prompt is in; the answer is typed in the other one. */
      from: Side;
      prompt: string;
      /** The answers that are right as typed, the one to show first. */
      answers: string[];
      note: string;
    }
  | { kind: 'gap'; sentence: string; hint: string; translation: string; note: string }
  | { kind: 'choice'; prompt: string; answer: string; others: string[]; note: string };

export type QuizAnswer = {
  /** What the learner typed or picked; empty when the question was skipped. */
  given: string;
  /** Null until it is marked: a translation that matches no answer waits for a marker. */
  mark: QuizMark | null;
  by: 'app' | 'claude' | 'self' | null;
  /** The marker's line on what was wrong, in the native language, or empty. */
  comment: string;
};

/** A test taken once, made on the device like a review. Answers are in the questions' order. */
export type QuizAttempt = {
  id: string;
  /** Epoch milliseconds on the device that took the test. */
  finishedAt: number;
  answers: QuizAnswer[];
};

/** A test on a few lessons and grammar topics, with every attempt at it, oldest first. */
export type Quiz = {
  number: number;
  title: string;
  lessons: number[];
  topics: number[];
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
};

export type LevelContent = {
  language: string;
  level: string;
  lessons: Lesson[];
  words: WordCard[];
  topics: GrammarTopic[];
  grammarCards: GrammarCard[];
  readings: Reading[];
  quizzes: Quiz[];
};

/** One entry of `content/languages.json`: everything the code knows about a language. */
export type Language = {
  code: string;
  name: string;
  english: string;
  /** An emoji flag, shown beside the name: 🇷🇺. */
  flag: string;
  /**
   * BCP 47 tag of the language on the other side of the card. Its script subtag decides
   * what that side may be written in: sr-Cyrl, sr-Latn.
   */
  native: string;
  nativeName: string;
  nativeEnglish: string;
  /** Weekday names starting on Sunday, written as the language's cards are. */
  weekdays: string[];
  /** The levels the language starts with; the first is the default. */
  levels: string[];
  /**
   * Written with stress marks, a combining acute after the stressed vowel: the app colours
   * that vowel, and answers, searches and duplicate checks ignore the mark.
   */
  stress: boolean;
  /** Spellings that count as the same in a typed answer: ё as е, ß as ss. */
  fold?: Record<string, string>;
  /** A missing or extra diacritic is a wrong answer, never a typo: schon is not schön. */
  exactMarks?: boolean;
  /**
   * The articles nouns are written with and the gender each one shows: der → m. An article
   * that shows either gender lists both, and the noun's own gender decides: l' → [m, f].
   */
  articles?: Record<string, Gender | Gender[]>;
  /** An apostrophe joins an elided word to the next (l'amico, dell'acqua): a reading splits there. */
  elision?: boolean;
  /** BCP 47 tag of the voice that reads the language aloud (de-DE); the code when left out. */
  speech?: string;
  /** Words for the small decorative cards in the app. */
  samples: { today: string; target: string; native: string; grammar: string };
  tutor: TutorGuide;
};

/** What the connector tells Claude about writing a language; `examples` are in that language. */
export type TutorGuide = {
  /** How a word's target side is written. */
  target: string;
  /** How a whole sentence in the language is written. */
  sentence: string;
  /** How the native side is written. */
  native: string;
  /** What the typed-answer check lets through. */
  check: string;
  /** How a noun's plural is given, in a language with articles. */
  plural?: string;
  examples: {
    gap: string;
    hint: string;
    prompt: string;
    answer: string;
    bold: string;
    summary: string;
    rule: string;
    /** A form in a reading linked to the word it is a form of. */
    link: string;
  };
  /** This language's paragraph of the connector's instructions. */
  instructions: string;
};

export type ReviewEvent = {
  id: string;
  cardId: string;
  grade: Grade;
  /** Epoch milliseconds on the device that graded the card. */
  reviewedAt: number;
  firstSide: Side;
};

export type CardState = {
  box: number;
  /** Local calendar day (YYYY-MM-DD) the card comes back, or null before its first review. */
  due: string | null;
  reviews: number;
  introduced: string | null;
  lastGrade: Grade | null;
  /** Retired with `done`: out of every review and every stack. */
  done: boolean;
  /** Times the last box's wait has doubled: once for each time it was known there when due. */
  stretch: number;
  /** Local calendar day of the last review that found it due, `done` aside. */
  cleared: string | null;
};

export type SyncRequest = {
  since: number;
  events: ReviewEvent[];
};

export type SyncResponse = {
  cursor: number;
  events: ReviewEvent[];
  /** Bumped by every change to the account's words or grammar; a new value means refetch. */
  contentVersion: number;
};

/** An app the account let in through the connector, as the profile screen lists it. */
export type Connection = {
  clientId: string;
  name: string;
  /** Epoch milliseconds of the consent, or null when the server did not record it. */
  connectedAt: number | null;
};

export type ConnectionsResponse = {
  connections: Connection[];
};

/** A grammar topic as written: Markdown, before it is rendered for the app. */
export type GrammarTopicSource = {
  number: number;
  slug: string;
  title: string;
  summary: string;
  markdown: string;
};

/** One level's content as stored, before the grammar notes are rendered. */
export type LevelSources = {
  language: string;
  level: string;
  lessons: { number: number; title: string }[];
  words: WordCard[];
  topics: GrammarTopicSource[];
  grammarCards: GrammarCard[];
  readings: Reading[];
  quizzes: Quiz[];
};

export type ContentResponse = {
  version: number;
  levels: Record<string, LevelContent>;
};

/** A finished test going up. A mark is only sent for an answer the learner marked themself. */
export type QuizAttemptRequest = {
  language: string;
  level: string;
  quiz: number;
  id: string;
  finishedAt: number;
  answers: { given: string; mark?: QuizMark | null }[];
};

export type QuizAttemptResponse = {
  attempt: QuizAttempt;
  contentVersion: number;
};
