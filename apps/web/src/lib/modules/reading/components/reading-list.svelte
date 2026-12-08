<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import { readingPlainText } from '@rusky/core';
  import { page } from '$app/state';
  import { content } from '$lib/modules/content/content.svelte';
  import { DESKTOP_QUERY } from '$lib/modules/ui/constants';
  import Stressed from '$lib/modules/ui/components/stressed.svelte';

  let { heading = 'h1' }: { heading?: 'h1' | 'h2' } = $props();

  const open = $derived(Number(page.params.number ?? content.readings[0]?.number));
  const count = $derived(content.readings.length);
  const firstLine = (text: string) => readingPlainText(text).trim().split('\n')[0];

  const reveal = (number: number) => (el: HTMLElement) => {
    if (number !== open || !matchMedia(DESKTOP_QUERY).matches) return;
    // Row heights settle once the web font is in.
    void document.fonts.ready.then(() => el.scrollIntoView({ block: 'nearest' }));
  };
</script>

<div class="px-5 pt-5 lg:p-0">
  <svelte:element this={heading} class="text-3xl leading-tight font-bold tracking-[-0.02em]">
    Read
  </svelte:element>
  <p class="mt-0.5 text-[15px] text-muted">
    {content.level.level.toUpperCase()} · {count}
    {count === 1 ? 'text' : 'texts'} made from your words
  </p>
</div>

{#if count}
  <ul class="mx-5 mt-4 overflow-hidden rounded-2xl border border-line bg-card lg:mx-0">
    {#each content.readings as r, i (r.number)}
      <li class={i > 0 ? 'border-t border-row' : ''}>
        <a
          href="/read/{r.number}"
          aria-current={String(r.number) === page.params.number ? 'page' : undefined}
          {@attach reveal(r.number)}
          class={[
            'flex min-h-14 items-center gap-3 py-2.5 pr-3 pl-3.5',
            r.number === open ? 'lg:bg-row' : 'lg:hover:bg-row/50',
          ]}
        >
          <span class="w-[22px] shrink-0 font-mono text-xs font-semibold text-muted">
            {String(r.number).padStart(2, '0')}
          </span>
          <span lang={content.language.code} class="flex min-w-0 flex-1 flex-col">
            <span class="text-base font-semibold"><Stressed text={r.title} /></span>
            <span class="truncate text-[13px] text-muted">
              <Stressed text={firstLine(r.text)} stress={false} />
            </span>
          </span>
          <ChevronRight class="text-muted" size={18} strokeWidth={2.2} aria-hidden="true" />
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <p class="mx-5 mt-6 text-center text-[15px] leading-snug text-muted lg:mx-0">
    No {content.language.english} readings yet. Ask Claude for one, like “a short text with my lesson
    3 words”.
  </p>
{/if}
