type CardFace = {
  side: import('@rusky/core').Side;
  label?: string;
  text: string;
  lang: string;
  /** A word's target face: the gender that colours its article, and the plural under it. */
  gender?: import('@rusky/core').Gender;
  plural?: string;
  /** Heard, not read: the card shows a speaker in place of the text. */
  listen?: boolean;
};

type CardDetail = {
  key: string;
  value: string;
  href?: string;
  /** The language of the value, when it is not English. */
  lang?: string;
};

type SessionParams = {
  mode: 'review' | 'custom';
  deck: PracticeDeck;
  lessons: number[];
  topics: number[];
  firstSide: FirstSideChoice | null;
  size: number | 'all';
};

type StackSummary = {
  due: number;
  fresh: number;
  /** The first and last lesson (or grammar topic) the new cards come from. */
  from: [number, number] | null;
};
