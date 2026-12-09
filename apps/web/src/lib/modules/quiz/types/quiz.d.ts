/** A finished test kept on the device until the downloaded content shows it. */
type LocalAttempt = import('@rusky/core').QuizAttempt & {
  language: string;
  level: string;
  quiz: number;
  /** The server has stored it. */
  sent: boolean;
};

/** An attempt as the result screen shows it. */
type ShownAttempt = import('@rusky/core').QuizAttempt & {
  /** Not handed in yet, so its unmarked answers may still get a mark. */
  waiting: boolean;
};
