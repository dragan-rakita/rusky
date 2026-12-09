import type { Quiz } from '@rusky/core';

/** What a test is on, for under its title: "Lessons 3, 4 · 2 grammar topics". */
export function quizCovers(quiz: Quiz): string {
  const parts: string[] = [];
  if (quiz.lessons.length) {
    parts.push(`${quiz.lessons.length === 1 ? 'Lesson' : 'Lessons'} ${quiz.lessons.join(', ')}`);
  }
  if (quiz.topics.length) {
    parts.push(`${quiz.topics.length} grammar ${quiz.topics.length === 1 ? 'topic' : 'topics'}`);
  }
  return parts.join(' · ');
}

/** Points as they are read: 7, or 7.5. */
export const formatPoints = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
