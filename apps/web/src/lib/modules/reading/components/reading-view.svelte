<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Languages, Play, Square } from '@lucide/svelte';
  import {
    isLearned,
    readingParts,
    speechTag,
    trackId,
    type Reading,
    type WordCard,
  } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { progress } from '$lib/modules/progress/progress.svelte';
  import { speech } from '$lib/modules/speech/speech.svelte';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import Stressed from '$lib/modules/ui/components/stressed.svelte';
  import WordSheet from './word-sheet.svelte';

  let { reading, heading = 'h1' }: { reading: Reading; heading?: 'h1' | 'h2' } = $props();

  let translated = $state(false);
  let picked = $state<WordCard | null>(null);

  const tag = $derived(speechTag(content.language));
  const key = $derived(`reading:${reading.number}`);
  const playing = $derived(speech.playing === key);
  const parts = $derived(readingParts(reading.text, content.level.words, content.language));
  const byId = $derived(new Map(content.level.words.map((w) => [w.id, w])));
  const found = $derived([...new Set(parts.paragraphs.flat(2).flatMap((run) => run.wordId ?? []))]);
  const learned = $derived(
    found.filter((id) => isLearned(progress.states.get(trackId(id, 'target')))).length,
  );
  const translation = $derived(reading.translation.split(/\n\s*\n/));

  onDestroy(() => {
    if (speech.playing?.startsWith('reading:')) speech.stop();
  });

  function listen() {
    if (playing) speech.stop();
    else speech.speak(`${reading.title}.\n${reading.text}`, tag, key);
  }
</script>

<div class="px-5 pt-0.5 lg:pt-0">
  <div class={[MONO_LABEL, 'text-muted']}>
    {String(reading.number).padStart(2, '0')} · {content.level.level.toUpperCase()} READING
  </div>
  <svelte:element
    this={heading}
    lang={content.language.code}
    class="mt-1 text-3xl leading-tight font-bold tracking-[-0.02em]"
  >
    <Stressed text={reading.title} />
  </svelte:element>
  {#if found.length}
    <p class="mt-1 text-[13px] text-muted">
      {found.length} of your words, {learned} learned. Tap one to see its card.
    </p>
  {/if}

  <div class="mt-3 flex gap-2">
    {#if speech.voice(tag)}
      <button
        type="button"
        onclick={listen}
        class="flex h-11 items-center gap-2 rounded-xl bg-btn px-4 text-[15px] font-semibold text-btn-fg"
      >
        {#if playing}
          <Square size={16} strokeWidth={2.4} aria-hidden="true" /> Stop
        {:else}
          <Play size={16} strokeWidth={2.4} aria-hidden="true" /> Listen
        {/if}
      </button>
    {/if}
    {#if reading.translation}
      <button
        type="button"
        aria-pressed={translated}
        onclick={() => (translated = !translated)}
        class={[
          'flex h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold',
          translated ? 'border-2 border-ink bg-card' : 'border-[1.5px] border-strong bg-card',
        ]}
      >
        <Languages size={16} strokeWidth={2.4} aria-hidden="true" />
        {content.language.nativeEnglish}
      </button>
    {/if}
  </div>
</div>

<article
  lang={content.language.code}
  class="mx-5 mt-5 flex flex-col gap-4 text-[19px] leading-[1.65] lg:max-w-[720px] lg:text-[20px]"
>
  {#each parts.paragraphs as paragraph, i (i)}
    <p>
      {#each paragraph as line, j (j)}
        {#if j > 0}<br />{/if}
        {#each line as run, k (k)}
          {#if run.wordId}
            <button
              type="button"
              onclick={() => (picked = byId.get(run.wordId ?? '') ?? null)}
              class="inline rounded-sm text-left underline decoration-strong decoration-dotted decoration-2 underline-offset-[5px] hover:decoration-ink"
              ><Stressed text={run.text} /></button
            >
          {:else}
            <Stressed text={run.text} />
          {/if}
        {/each}
      {/each}
    </p>
  {/each}
</article>

{#if translated}
  <div
    lang={content.language.native}
    class="mx-5 mt-6 flex flex-col gap-3 rounded-xl border border-line bg-card px-4 py-3.5 text-[15px] leading-relaxed text-native lg:max-w-[720px]"
  >
    {#each translation as p, i (i)}
      <p class="whitespace-pre-line">{p.trim()}</p>
    {/each}
  </div>
{/if}

<div class="h-8"></div>

<WordSheet word={picked} onclose={() => (picked = null)} />
