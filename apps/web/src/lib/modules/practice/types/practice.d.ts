type CardFace = {
  side: import('@rusky/core').Side;
  label?: string;
  text: string;
  lang: string;
  /** A word's target face: the gender that colours its article, and the plural under it. */
  gender?: import('@rusky/core').Gender;
  plural?: string;
};

type CardDetail = {
  key: string;
  value: string;
  href?: string;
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
