<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { X } from '@lucide/svelte';
  import {
    MAX_QUIZ_GIVEN,
    quizAnswerSide,
    shuffle,
    type GrammarCard,
    type Quiz,
    type Side,
  } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import GapCard from '$lib/modules/practice/components/gap-card.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import { focusInPlace } from '$lib/modules/ui/keyboard';
  import Stressed from '$lib/modules/ui/components/stressed.svelte';
  import { QUESTION_LABEL } from '../constants';
  import { plural } from '../describe';
  import QuizCard from './quiz-card.svelte';

  let { quiz, onfinish }: { quiz: Quiz; onfinish: (given: string[]) => void } = $props();

  const questions = untrack(() => quiz.questions);
  const total = questions.length;
  const options = questions.map((q) =>
    q.kind === 'choice' ? shuffle([q.answer, ...q.others]) : [],
  );

  let index = $state(0);
  let given = $state(questions.map(() => ''));
  let input = $state<HTMLInputElement>();

  const q = $derived(questions[index]);
  const last = $derived(index === total - 1);
  const blank = $derived(given.filter((g) => !g.trim()).length);
  const side = $derived(quizAnswerSide(q));
  const sideCode = (s: Side) => (s === 'target' ? content.targetCode : content.nativeCode);
  const answerIn = $derived(
    side === 'target' ? content.language.english : content.language.nativeEnglish,
  );
  const gapCard = $derived<GrammarCard | null>(
    q.kind === 'gap'
      ? {
          kind: 'grammar',
          id: '',
          topic: 0,
          label: QUESTION_LABEL.gap,
          prompt: q.sentence,
          promptSide: 'target',
          answer: '',
          answerSide: 'target',
          note: '',
          mode: 'gap',
          hint: q.hint,
          translation: q.translation,
        }
      : null,
  );

  function go(to: number) {
    index = to;
    void tick().then(() => input?.focus({ preventScroll: true }));
  }

  function next(e?: SubmitEvent) {
    e?.preventDefault();
    if (last) onfinish([...given]);
    else go(index + 1);
  }
</script>

<div class="flex min-h-[calc(var(--screen-h)-var(--safe-top))] flex-col">
  <div class="flex h-14 items-center justify-between pt-2 pr-4 pl-2">
    <div class="w-20">
      <a
        href="/tests"
        aria-label="Leave the test without handing it in"
        class="flex size-11 items-center justify-center text-ink"
      >
        <X size={22} strokeWidth={2.2} aria-hidden="true" />
      </a>
    </div>
    <div class="text-[15px] font-semibold tabular-nums">{index + 1} / {total}</div>
    <div class={[MONO_LABEL, 'w-20 text-right text-muted']}>TEST</div>
  </div>
  <div class="mx-5 mt-1.5 h-1 overflow-hidden rounded-sm bg-edge">
    <div
      class="h-1 rounded-sm bg-ink transition-[width] duration-300"
      style:width="{Math.round((index / total) * 100)}%"
    ></div>
  </div>

  <div class="flex flex-1 flex-col items-center px-5 pt-8 lg:pt-12">
    {#if gapCard}
      <GapCard card={gapCard} lang={content.language.code} answered={false} />
    {:else if q.kind === 'translate'}
      <QuizCard
        label="{QUESTION_LABEL.translate} · {sideCode(q.from)} → {sideCode(side)}"
        text={q.prompt}
        side={q.from}
        lang={q.from === 'target' ? content.language.code : content.language.native}
      />
    {:else if q.kind === 'choice'}
      <QuizCard
        label={QUESTION_LABEL.choice}
        text={q.prompt}
        side="target"
        lang={content.language.code}
      />
    {/if}

    <div class="mt-10 w-full max-w-[440px] lg:max-w-[560px]">
      {#if q.kind === 'gap' && q.translation}
        <p
          lang={content.language.native}
          class="mb-4 text-center text-[17px] leading-snug text-native"
        >
          {q.translation}
        </p>
      {/if}
      {#if q.kind === 'choice'}
        <div role="radiogroup" aria-label="Answers" class="flex flex-col gap-2">
          {#each options[index] as option (option)}
            {@const picked = given[index] === option}
            <button
              type="button"
              role="radio"
              aria-checked={picked}
              onclick={() => (given[index] = option)}
              class={[
                'min-h-13 rounded-[14px] border-[1.5px] bg-card px-4 py-3 text-left text-[17px] leading-snug font-semibold text-ink',
                picked
                  ? 'border-ink ring-2 ring-native ring-offset-2 ring-offset-bg'
                  : 'border-strong',
              ]}
            >
              <Stressed text={option} />
            </button>
          {/each}
        </div>
      {:else}
        <form id="quiz-form" onsubmit={next}>
          <input
            bind:this={input}
            {@attach focusInPlace}
            bind:value={given[index]}
            lang={side === 'target' ? content.language.code : content.language.native}
            aria-label={q.kind === 'gap' ? 'The missing part' : `Your translation in ${answerIn}`}
            placeholder={q.kind === 'gap' ? 'Type the missing part' : `Type it in ${answerIn}`}
            maxlength={MAX_QUIZ_GIVEN}
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            enterkeyhint={last ? 'done' : 'next'}
            class="h-14 w-full rounded-[14px] border-[1.5px] border-strong bg-card px-4 text-center text-[18px] font-semibold text-ink placeholder:text-base placeholder:font-normal placeholder:text-muted focus:border-ink focus:outline-none"
          />
        </form>
      {/if}
    </div>
  </div>

  <div class="px-5 pt-3 pb-[max(1.75rem,var(--safe-bottom))]">
    {#if last && blank}
      <p class="mb-3 text-center text-[13px] text-muted" aria-live="polite">
        {plural(blank, 'question has', 'questions have')} no answer and will count as wrong.
      </p>
    {/if}
    <div class="flex gap-2.5">
      {#if index > 0}
        <button
          type="button"
          onclick={() => go(index - 1)}
          class="h-14 rounded-[14px] border-[1.5px] border-strong bg-card px-6 text-base font-semibold text-ink"
        >
          Back
        </button>
      {/if}
      <button
        type="button"
        onclick={() => next()}
        class="h-14 flex-1 rounded-[14px] bg-btn text-[17px] font-semibold text-btn-fg"
      >
        {last ? 'Hand in' : 'Next'}
      </button>
    </div>
  </div>
</div>
