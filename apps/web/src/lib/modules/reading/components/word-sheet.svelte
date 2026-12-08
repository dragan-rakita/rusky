<script lang="ts">
  import { X } from '@lucide/svelte';
  import { MAX_BOX, SIDES, trackId, type Side, type WordCard } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { progress } from '$lib/modules/progress/progress.svelte';
  import SpeakButton from '$lib/modules/speech/components/speak-button.svelte';
  import BoxMeter from '$lib/modules/ui/components/box-meter.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import WordText from '$lib/modules/ui/components/word-text.svelte';

  let { word, onclose }: { word: WordCard | null; onclose: () => void } = $props();

  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    if (!dialog) return;
    if (word && !dialog.open) dialog.showModal();
    if (!word && dialog.open) dialog.close();
  });

  const direction = (side: Side) =>
    side === 'target'
      ? `${content.targetCode} → ${content.nativeCode}`
      : `${content.nativeCode} → ${content.targetCode}`;

  function standing(w: WordCard, side: Side) {
    const s = progress.states.get(trackId(w.id, side));
    if (!s) return { box: 0, done: false, label: 'not started' };
    return { box: s.box, done: s.done, label: s.done ? 'done' : `box ${s.box} of ${MAX_BOX}` };
  }
</script>

<dialog
  bind:this={dialog}
  {onclose}
  onclick={(e) => {
    if (e.target === dialog) onclose();
  }}
  aria-labelledby="word-sheet-title"
  class="mx-auto mt-auto mb-0 max-h-[92svh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-card px-5 pt-2.5 pb-[max(1.75rem,var(--safe-bottom))] text-ink backdrop:bg-black/50 lg:mb-auto lg:max-w-[440px] lg:rounded-3xl lg:px-6 lg:pt-5 lg:pb-6"
>
  <div aria-hidden="true" class="mx-auto h-[5px] w-10 rounded-full bg-strong lg:hidden"></div>
  {#if word}
    <div class="mt-2.5 flex items-start gap-1 lg:mt-0">
      <div class="min-w-0 flex-1 pt-1">
        <div class={[MONO_LABEL, 'text-muted']}>LESSON {word.lesson}</div>
        <h2
          id="word-sheet-title"
          lang={content.language.code}
          class="mt-1 text-[28px] leading-tight font-bold tracking-[-0.01em]"
        >
          <WordText text={word.target} gender={word.gender} />
        </h2>
        {#if word.plural}
          <p class="text-[15px] text-muted">Pl. {word.plural}</p>
        {/if}
      </div>
      <SpeakButton text={word.target} label="Hear the word" />
      <button
        type="button"
        onclick={onclose}
        aria-label="Close"
        class="-mr-2.5 flex size-11 shrink-0 items-center justify-center"
      >
        <X size={22} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>
    <p lang={content.language.native} class="mt-2 text-[19px] leading-snug text-native">
      {word.native}
    </p>
    {#if word.note}
      <p class="mt-2 text-[15px] leading-snug text-muted">{word.note}</p>
    {/if}
    <ul class="mt-4 flex flex-col gap-2 border-t border-row pt-3.5">
      {#each SIDES as side (side)}
        {@const s = standing(word, side)}
        <li class="flex items-center gap-2.5 text-[13px] text-muted">
          <BoxMeter box={s.box} done={s.done} {side} />
          <span class={[MONO_LABEL, 'w-[4.75rem]']}>{direction(side)}</span>
          {s.label}
        </li>
      {/each}
    </ul>
  {/if}
</dialog>
