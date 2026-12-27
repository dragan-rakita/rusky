type ThemeMode = 'system' | 'light' | 'dark';

type FirstSideChoice = 'target' | 'native' | 'mix';

type PracticeDeck = 'words' | 'grammar' | 'traps';

type SetupChoice = {
  deck: PracticeDeck;
  firstSide: FirstSideChoice;
  size: string;
};

/** What a language keeps of its own: the level it opens at, its own new cards per day. */
type LanguageSettings = {
  level?: string;
  newPerDay?: number;
};

type Settings = {
  language: string;
  byLanguage: Record<string, LanguageSettings>;
  firstSide: FirstSideChoice;
  /** For every language without a number of its own. */
  newPerDay: number;
  lastSetup: SetupChoice | null;
  /** A word asked from the target side is heard, not read. */
  listen: boolean;
  /** A word asked from the native side is answered by typing its target side. */
  typeAnswers: boolean;
  /** The target side of a card is read aloud as it comes into view. */
  readAloud: boolean;
};
