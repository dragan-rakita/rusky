<script lang="ts">
  import {
    fillGap,
    quizAnswerSide,
    quizModelAnswer,
    quizScore,
    type Quiz,
    type QuizQuestion,
  } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import BackLink from '$lib/modules/ui/components/back-link.svelte';
  import Stressed from '$lib/modules/ui/components/stressed.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import { MARK_LABEL, QUESTION_LABEL, SELF_MARKS } from '../constants';
  import { formatPoints, plural } from '../describe';
  import { quizzes } from '../quiz.svelte';

  let {
    quiz,
    attempt,
    earlier,
    onagain,
  }: { quiz: Quiz; attempt: ShownAttempt; earlier: ShownAttempt[]; onagain: () => void } = $props();

  const score = $derived(quizScore(attempt.answers));
  const open = $derived(plural(score.unmarked, 'translation', 'translations'));

  const day = (at: number) => new Date(at).toLocaleDateString();
  const langOf = (target: boolean) => (target ? content.language.code : content.language.native);
  const asked = (q: QuizQuestion) => (q.kind === 'gap' ? q.translation || q.sentence : q.prompt);
  const askedInTarget = (q: QuizQuestion) =>
    q.kind === 'gap' ? !q.translation : q.kind === 'choice' || q.from === 'target';
  const answer = (q: QuizQuestion) => (q.kind === 'gap' ? fillGap(q.sentence) : quizModelAnswer(q));
</script>

<div class="flex min-h-[calc(var(--screen-h)-var(--safe-top))] flex-col">
  <BackLink href="/tests" label="Tests" />

  <div class="flex-1 px-5 pt-1">
    <div class={[MONO_LABEL, 'text-muted']}>
      TEST {quiz.number} · {day(attempt.finishedAt)}
    </div>
    <h1 class="mt-1.5 text-3xl leading-tight font-bold tracking-[-0.02em]">
      {formatPoints(score.points)} of {score.of} points
    </h1>
    <p class="mt-1.5 text-[15px] leading-snug text-muted" aria-live="polite">
      {#if score.unmarked === 0}
        {Math.round((score.points / score.of) * 100)}% · {quiz.title}
      {:else if !attempt.waiting}
        {open} could not be marked. Compare with the answer and mark {score.unmarked === 1
          ? 'it'
          : 'them'} yourself.
      {:else if quizzes.uploading}
        Marking {open}…
      {:else}
        {open} will be marked when you are online.
      {/if}
    </p>

    <ol class="mt-5 flex flex-col gap-2.5">
      {#each quiz.questions as q, i (i)}
        {@const a = attempt.answers[i]}
        {@const typedInTarget = quizAnswerSide(q) === 'target'}
        <li class="rounded-[14px] border border-line bg-card px-4 py-3.5">
          <div class="flex items-baseline justify-between gap-3">
            <span class={[MONO_LABEL, 'text-muted']}>{i + 1} · {QUESTION_LABEL[q.kind]}</span>
            <span
              class={[
                'text-[13px] font-semibold',
                a.mark === 'wrong' ? 'text-target' : a.mark ? 'text-ink' : 'text-muted',
              ]}
            >
              {a.mark ? MARK_LABEL[a.mark] : 'Not marked yet'}
            </span>
          </div>
          <p lang={langOf(askedInTarget(q))} class="mt-1.5 text-[17px] leading-snug font-semibold">
            <Stressed text={asked(q)} stress={askedInTarget(q)} />
          </p>
          <div class="mt-2.5 flex flex-col gap-2">
            <div class="flex items-baseline gap-3">
              <span class={[MONO_LABEL, 'w-13 shrink-0 text-muted']}>YOU</span>
              <span
                lang={langOf(typedInTarget)}
                class={[
                  'text-[15px] leading-snug font-semibold',
                  a.mark === 'wrong' && 'text-target',
                  a.mark === 'wrong' && a.given && 'line-through',
                ]}
              >
                {a.given || 'No answer'}
              </span>
            </div>
            {#if a.mark !== 'right'}
              <div class="flex items-baseline gap-3">
                <span class={[MONO_LABEL, 'w-13 shrink-0 text-muted']}>ANSWER</span>
                <span lang={langOf(typedInTarget)} class="text-[15px] leading-snug font-semibold">
                  <Stressed text={answer(q)} stress={typedInTarget} />
                </span>
              </div>
            {/if}
            {#if a.comment}
              <div class="flex items-baseline gap-3">
                <span class={[MONO_LABEL, 'w-13 shrink-0 text-muted']}>WHY</span>
                <span lang={content.language.native} class="text-[15px] leading-snug">
                  {a.comment}
                </span>
              </div>
            {/if}
            {#if q.note}
              <div class="flex items-baseline gap-3">
                <span class={[MONO_LABEL, 'w-13 shrink-0 text-muted']}>NOTE</span>
                <span class="text-[15px] leading-snug">{q.note}</span>
              </div>
            {/if}
          </div>
          {#if !a.mark && !attempt.waiting}
            <div class="mt-3 grid grid-cols-3 gap-2">
              {#each SELF_MARKS as m (m.mark)}
                <button
                  type="button"
                  onclick={() => quizzes.selfMark(quiz, attempt, i, m.mark)}
                  class="h-11 rounded-xl border-[1.5px] border-strong bg-card text-sm font-semibold text-ink"
                >
                  {m.label}
                </button>
              {/each}
            </div>
          {/if}
        </li>
      {/each}
    </ol>

    {#if earlier.length}
      <div class="mt-5 overflow-hidden rounded-[14px] border border-line bg-card">
        <div class={[MONO_LABEL, 'px-4 pt-3 pb-1.5 text-muted']}>EARLIER</div>
        {#each earlier.toReversed() as e (e.id)}
          {@const before = quizScore(e.answers)}
          <div class="flex items-baseline justify-between gap-3 border-t border-row px-4 py-3">
            <span class="text-[15px] text-muted">{day(e.finishedAt)}</span>
            <span class="text-[15px] font-semibold tabular-nums">
              {formatPoints(before.points)} / {before.of}
            </span>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="grid grid-cols-2 gap-2.5 px-5 pt-5 pb-[max(1.75rem,var(--safe-bottom))]">
    <a
      href="/tests"
      class="flex h-14 items-center justify-center rounded-[14px] border-[1.5px] border-strong bg-card text-base font-semibold"
    >
      All tests
    </a>
    <button
      type="button"
      onclick={onagain}
      class="h-14 rounded-[14px] bg-btn text-base font-semibold text-btn-fg"
    >
      Take it again
    </button>
  </div>
</div>
