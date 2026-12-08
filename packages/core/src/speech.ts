import { readingPlainText } from './reading';
import { ACUTE } from './stress';

/**
 * Text as a voice should read it: without stress marks, placeholders or reading links, and
 * with a pause where a slash or an arrow stands between two forms (`мой / моя́`).
 */
export function speakable(text: string): string {
  return readingPlainText(text)
    .replaceAll(ACUTE, '')
    .replace(/\.\.\.|…/g, ' ')
    .replace(/\s*[/→]\s*/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
