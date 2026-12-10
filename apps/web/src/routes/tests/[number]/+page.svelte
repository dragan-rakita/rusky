<script lang="ts">
  import { page } from '$app/state';
  import { content } from '$lib/modules/content/content.svelte';
  import QuizResult from '$lib/modules/quiz/components/quiz-result.svelte';
  import QuizRun from '$lib/modules/quiz/components/quiz-run.svelte';
  import { plural, quizCovers } from '$lib/modules/quiz/describe';
  import { quizzes } from '$lib/modules/quiz/quiz.svelte';
  import BackLink from '$lib/modules/ui/components/back-link.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';

  const quiz = $derived(content.quiz(Number(page.params.number)));
  const attempts = $derived(quiz ? quizzes.attemptsOf(quiz) : []);
  const latest = $derived(attempts.at(-1));

  let running = $state(false);

  function finish(given: string[]) {
    if (!quiz) return;
    quizzes.finish(quiz, given);
    running = false;
    window.scrollTo(0, 0);
  }
</script>

{#if !quiz}
  <BackLink href="/tests" label="Tests" />
  <p class="mx-5 mt-6 text-[15px] text-muted">There is no such test.</p>
{:else if running}
  <QuizRun {quiz} onfinish={finish} />
{:else if latest}
  <QuizResult
    {quiz}
    attempt={latest}
    earlier={attempts.slice(0, -1)}
    onagain={() => (running = true)}
  />
{:else}
  <div class="flex min-h-[calc(var(--screen-h)-var(--safe-top))] flex-col">
    <BackLink href="/tests" label="Tests" />
    <div class="flex flex-1 flex-col justify-center px-5">
      <div class={[MONO_LABEL, 'text-muted']}>TEST {quiz.number}</div>
      <h1 class="mt-1.5 text-3xl leading-tight font-bold tracking-[-0.02em]">{quiz.title}</h1>
      <p class="mt-2 text-[15px] leading-snug text-muted">
        {plural(quiz.questions.length, 'question', 'questions')}{quizCovers(quiz)
          ? ` · ${quizCovers(quiz)}`
          : ''}. Nothing is checked until you hand it in, like a test at school.
      </p>
    </div>
    <div class="px-5 pt-3 pb-[max(1.75rem,var(--safe-bottom))]">
      <button
        type="button"
        onclick={() => (running = true)}
        class="h-14 w-full rounded-[14px] bg-btn text-[17px] font-semibold text-btn-fg"
      >
        Start the test
      </button>
    </div>
  </div>
{/if}
