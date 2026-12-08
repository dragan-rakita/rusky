import { speakable } from '@rusky/core';
import { SENTENCE_END, SPEECH_RATE } from './constants';

/** A voice's language as browsers give it, ru-RU or ru_RU, in one spelling. */
const tagOf = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-').toLowerCase();

/** Reads text aloud with the voices the device has; nothing to download, works offline. */
class SpeechStore {
  voices = $state.raw<SpeechSynthesisVoice[]>([]);
  /** The key of what is being read aloud, so the button that started it can show it. */
  playing = $state<string | null>(null);
  #run = 0;

  init() {
    if (!('speechSynthesis' in window)) return;
    const load = () => (this.voices = speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
  }

  /** The voice for a tag: one of its own region before another, one on the device before one online. */
  voice(tag: string): SpeechSynthesisVoice | undefined {
    const want = tag.toLowerCase();
    const language = want.split('-')[0];
    let best: SpeechSynthesisVoice | undefined;
    let bestScore = -1;
    for (const v of this.voices) {
      const own = tagOf(v);
      if (own.split('-')[0] !== language) continue;
      const score = (own === want ? 2 : 0) + (v.localService ? 1 : 0);
      if (score > bestScore) [best, bestScore] = [v, score];
    }
    return best;
  }

  speak(text: string, tag: string, key = text) {
    const voice = this.voice(tag);
    if (!voice) return;
    const run = ++this.#run;
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    const parts = speakable(text)
      .split(SENTENCE_END)
      .map((p) => p.trim())
      .filter(Boolean);
    this.playing = key;
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = SPEECH_RATE;
      const finish = () => {
        if (this.#run === run) this.playing = null;
      };
      u.onerror = finish;
      if (i === parts.length - 1) u.onend = finish;
      speechSynthesis.speak(u);
    });
    if (!parts.length) this.playing = null;
  }

  stop() {
    this.#run++;
    this.playing = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  /** An iPhone speaks only after a first utterance started by a tap; this is that one, silent. */
  prime() {
    if (!('speechSynthesis' in window) || speechSynthesis.speaking) return;
    speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  }
}

export const speech = new SpeechStore();
