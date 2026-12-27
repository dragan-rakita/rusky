<script lang="ts">
  import { Check, ChevronRight, Undo2 } from '@lucide/svelte';
  import type { GrammarTopic } from '@rusky/core';
  import { page } from '$app/state';
  import { content } from '$lib/modules/content/content.svelte';
  import { sessionUrl, trapTopics } from '$lib/modules/practice/session';
  import { primeVoice } from '$lib/modules/practice/voice';
  import MiniCard from '$lib/modules/ui/components/mini-card.svelte';
  import SwipeRow from '$lib/modules/ui/components/swipe-row.svelte';
  import { DESKTOP_QUERY } from '$lib/modules/ui/constants';
  import { bringBack, isTopicLearned, markLearned } from '../learned';

  let { heading = 'h1' }: { heading?: 'h1' | 'h2' } = $props();

  const traps = $derived(trapTopics(content.level));
  const open = $derived(page.params.slug ?? content.level.topics[0]?.slug);

  const reveal = (slug: string) => (el: HTMLElement) => {
    if (slug !== open || !matchMedia(DESKTOP_QUERY).matches) return;
    // Row heights settle once the web font is in.
    void document.fonts.ready.then(() => el.scrollIntoView({ block: 'nearest' }));
  };
</script>

{#snippet row(t: GrammarTopic, learned: boolean)}
  <a
    href="/grammar/{t.slug}"
    draggable="false"
    aria-current={t.slug === page.params.slug ? 'page' : undefined}
    {@attach reveal(t.slug)}
    class={[
      'flex min-h-14 min-w-0 flex-1 -translate-x-(--swipe) items-center gap-3 py-2.5 pr-3 pl-3.5',
      t.slug === open ? 'lg:bg-row' : 'lg:hover:bg-row/50',
    ]}
  >
    <span
      class={[
        'w-[22px] shrink-0 font-mono text-xs font-semibold',
        traps.includes(t.number) ? 'text-target' : 'text-muted',
      ]}
    >
      {String(t.number).padStart(2, '0')}
    </span>
    <span class="flex min-w-0 flex-1 flex-col">
      <span class="text-base font-semibold">{t.title}</span>
      <span class="truncate text-[13px] text-muted">{t.summary}</span>
    </span>
    {#if learned}
      <Check class="shrink-0 text-muted" size={18} strokeWidth={3} aria-label="Learned" />
    {/if}
    <ChevronRight class="shrink-0 text-muted" size={18} strokeWidth={2.2} aria-hidden="true" />
  </a>
{/snippet}

<div class="px-5 pt-5 lg:p-0">
  <svelte:element this={heading} class="text-3xl leading-tight font-bold tracking-[-0.02em]">
    Grammar
  </svelte:element>
  <p class="mt-0.5 text-[15px] text-muted">
    {content.level.level.toUpperCase()} · {content.level.topics.length} topics from your notes
  </p>
</div>

<a
  href={sessionUrl({ mode: 'custom', deck: 'grammar', size: 20 })}
  onclick={primeVoice}
  class="mx-5 mt-4 flex items-center gap-3.5 rounded-2xl bg-btn p-4 text-btn-fg lg:mx-0"
>
  <span aria-hidden="true" class="relative block h-11 w-[72px] shrink-0">
    <MiniCard width={62} side="none" class="absolute top-0.5 left-1.5 rotate-[5deg] opacity-60" />
    <MiniCard
      width={62}
      text={content.language.samples.grammar}
      class="absolute top-2.5 left-0 -rotate-[3deg] text-ink"
    />
  </span>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="text-[17px] font-semibold">Drill grammar as cards</span>
    <span class="text-[13px] leading-snug text-btn-sub">
      {content.level.grammarCards.length} cards: conjugations, cases, mistakes, false friends
    </span>
  </span>
  <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
</a>

{#if content.level.topics.length}
  <ul class="mx-5 mt-4 overflow-hidden rounded-2xl border border-line bg-card lg:mx-0">
    {#each content.level.topics as t, i (t.slug)}
      {@const learned = isTopicLearned(t)}
      <li class={i > 0 ? 'border-t border-row' : ''}>
        {#if t.cardCount > 0}
          <SwipeRow
            label={learned ? 'Bring back' : 'Learned'}
            hint={learned ? `Bring ${t.title} back to practice` : `Mark ${t.title} as learned`}
            icon={learned ? Undo2 : Check}
            onaction={() => (learned ? bringBack(t) : markLearned(t))}
          >
            {@render row(t, learned)}
          </SwipeRow>
        {:else}
          {@render row(t, false)}
        {/if}
      </li>
    {/each}
  </ul>
{:else}
  <p class="mx-5 mt-6 text-center text-[15px] text-muted lg:mx-0">
    No {content.language.english} grammar topics yet. Claude adds them during a lesson.
  </p>
{/if}
