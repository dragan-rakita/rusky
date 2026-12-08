/** How fast words are read aloud: a little slower than speech, for a learner. */
export const SPEECH_RATE = 0.9;

/** Where a text is cut into utterances: some voices stop by themselves partway through a long one. */
export const SENTENCE_END = /(?<=[.!?…])\s+|\n+/;
