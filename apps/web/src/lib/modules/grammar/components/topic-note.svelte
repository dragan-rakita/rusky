<script lang="ts">
  import type { GrammarTopic } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { sessionUrl } from '$lib/modules/practice/session';
  import { primeVoice } from '$lib/modules/practice/voice';
  import { MONO_LABEL } from '$lib/modules/ui/constants';
  import { bringBack, inPractice, isTopicLearned, markLearned } from '../learned';

  let { topic, heading = 'h1' }: { topic: GrammarTopic; heading?: 'h1' | 'h2' } = $props();

  const drillUrl = $derived(
    sessionUrl({ mode: 'custom', deck: 'grammar', topics: [topic.number], size: 'all' }),
  );
  const left = $derived(inPractice(topic));
  const learned = $derived(isTopicLearned(topic));
</script>

{#snippet actions(size: string)}
  <button
    type="button"
    onclick={() => (learned ? bringBack(topic) : markLearned(topic))}
    class={['border-[1.5px] border-strong bg-card font-semibold text-ink', size]}
  >
    {learned ? 'Bring back to practice' : 'Mark as learned'}
  </button>
  {#if left > 0}
    <a
      href={drillUrl}
      onclick={primeVoice}
      class={['flex items-center justify-center bg-btn font-semibold text-btn-fg', size]}
    >
      Drill {left}
      {left === 1 ? 'card' : 'cards'}
    </a>
  {/if}
{/snippet}

<div class="px-5 pt-0.5 lg:flex lg:items-end lg:justify-between lg:gap-6 lg:pt-0">
  <div class="min-w-0">
    <div class={[MONO_LABEL, 'text-muted']}>
      {String(topic.number).padStart(2, '0')} · {content.level.level.toUpperCase()} GRAMMAR{learned
        ? ' · LEARNED'
        : ''}
    </div>
    <svelte:element this={heading} class="mt-1 text-3xl leading-tight font-bold tracking-[-0.02em]">
      {topic.title}
    </svelte:element>
  </div>
  {#if topic.cardCount > 0}
    <div class="hidden shrink-0 gap-2.5 lg:flex">
      {@render actions('h-11 rounded-xl px-4 text-[15px]')}
    </div>
  {/if}
</div>

<!-- Built from the repo's own grammar notes at build time, never from user input. -->
<article lang={content.language.code} class="grammar mx-5 mt-3 lg:mt-4 lg:max-w-[720px]">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
  {@html topic.html}
</article>

{#if topic.cardCount > 0}
  <div class="h-20 lg:hidden"></div>
  <div
    class="fixed inset-x-0 bottom-(--tab-top) z-10 mx-auto flex max-w-[480px] gap-2.5 px-5 pb-3 lg:hidden"
  >
    {@render actions('h-14 flex-1 rounded-[14px] text-base shadow-lift')}
  </div>
{/if}
