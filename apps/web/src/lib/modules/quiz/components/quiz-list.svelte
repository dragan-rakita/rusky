<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import { quizScore } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import { formatPoints, plural, quizCovers } from '../describe';
  import { quizzes } from '../quiz.svelte';

  const count = $derived(content.quizzes.length);
  const rows = $derived(
    content.quizzes.map((quiz) => {
      const last = quizzes.attemptsOf(quiz).at(-1);
      return { quiz, covers: quizCovers(quiz), score: last ? quizScore(last.answers) : null };
    }),
  );
</script>

<div class="px-5 pt-5 lg:p-0">
  <h1 class="text-3xl leading-tight font-bold tracking-[-0.02em]">Tests</h1>
  <p class="mt-0.5 text-[15px] text-muted">
    {content.level.level.toUpperCase()} · {plural(count, 'test', 'tests')} on what you have learned
  </p>
</div>

{#if count}
  <ul class="mx-5 mt-4 overflow-hidden rounded-2xl border border-line bg-card lg:mx-0">
    {#each rows as { quiz, covers, score }, i (quiz.number)}
      <li class={i > 0 ? 'border-t border-row' : ''}>
        <a
          href="/tests/{quiz.number}"
          class="flex min-h-14 items-center gap-3 py-2.5 pr-3 pl-3.5 lg:hover:bg-row/50"
        >
          <span class="w-[22px] shrink-0 font-mono text-xs font-semibold text-muted">
            {String(quiz.number).padStart(2, '0')}
          </span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="text-base font-semibold">{quiz.title}</span>
            <span class="truncate text-[13px] text-muted">
              {plural(quiz.questions.length, 'question', 'questions')}{covers ? ` · ${covers}` : ''}
            </span>
          </span>
          {#if score}
            <span class="shrink-0 text-[15px] font-semibold tabular-nums">
              {formatPoints(score.points)} / {score.of}
            </span>
          {:else}
            <span class={[MONO_LABEL, 'shrink-0 text-native']}>NEW</span>
          {/if}
          <ChevronRight class="text-muted" size={18} strokeWidth={2.2} aria-hidden="true" />
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <p class="mx-5 mt-6 text-center text-[15px] leading-snug text-muted lg:mx-0">
    No {content.language.english} tests yet. Ask Claude for one, like “test me on lessons 3 to 5”.
  </p>
{/if}
