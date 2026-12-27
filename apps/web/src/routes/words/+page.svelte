<script lang="ts">
  import { Check, Search, Undo2 } from '@lucide/svelte';
  import {
    MAX_BOX,
    plainText,
    SIDES,
    trackId,
    type Grade,
    type Side,
    type WordCard,
  } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { sessionUrl } from '$lib/modules/practice/session';
  import { primeVoice } from '$lib/modules/practice/voice';
  import { newId, progress } from '$lib/modules/progress/progress.svelte';
  import BoxMeter from '$lib/modules/ui/components/box-meter.svelte';
  import SwipeRow from '$lib/modules/ui/components/swipe-row.svelte';
  import WordText from '$lib/modules/ui/components/word-text.svelte';

  let query = $state('');
  let lesson = $state<number | 'all'>('all');

  const lessonsNewestFirst = $derived([...content.level.lessons].reverse());

  const sections = $derived.by(() => {
    const q = plainText(query.trim());
    return lessonsNewestFirst
      .filter((l) => lesson === 'all' || l.number === lesson)
      .map((l) => ({
        lesson: l,
        words: content.level.words.filter(
          (w) =>
            w.lesson === l.number &&
            (!q ||
              plainText(w.target).includes(q) ||
              w.native.toLowerCase().includes(q) ||
              w.english.toLowerCase().includes(q)),
        ),
      }))
      .filter((s) => s.words.length > 0);
  });

  const direction = (side: Side) =>
    side === 'target'
      ? `${content.targetCode} → ${content.nativeCode}`
      : `${content.nativeCode} → ${content.targetCode}`;

  /** A word's box from each side: 0 before its first review. */
  const meters = (w: WordCard) =>
    SIDES.map((side) => {
      const s = progress.states.get(trackId(w.id, side));
      return { side, box: s?.box ?? 0, done: !!s?.done };
    });

  const describe = (m: ReturnType<typeof meters>) =>
    m
      .map(
        ({ side, box, done }) =>
          `${direction(side)}: ${done ? 'done' : box ? `box ${box} of ${MAX_BOX}` : 'not started'}`,
      )
      .join(', ');

  function grade(w: WordCard, grade: Grade, done: boolean) {
    for (const m of meters(w)) {
      if (m.done !== done) continue;
      void progress.record({
        id: newId(),
        cardId: w.id,
        grade,
        reviewedAt: Date.now(),
        firstSide: m.side,
      });
    }
  }

  /** Each side marked done goes back to box 1, due tomorrow. */
  const bringBack = (w: WordCard) => grade(w, 'again', true);

  /** Every side still in practice is retired. */
  const markKnown = (w: WordCard) => grade(w, 'done', false);
</script>

<div class="contents lg:mx-auto lg:block lg:w-full lg:max-w-[1000px]">
  <div class="contents lg:flex lg:items-center lg:justify-between lg:gap-6 lg:px-5 lg:pt-1">
    <div class="flex items-baseline gap-2.5 px-5 pt-5 lg:p-0">
      <h1 class="text-3xl leading-tight font-bold tracking-[-0.02em]">Words</h1>
      <span class="text-[15px] text-muted">
        {content.level.words.length} · {content.level.level.toUpperCase()}
      </span>
    </div>

    <label
      class="mx-5 mt-3.5 flex h-12 items-center gap-2.5 rounded-xl border border-edge bg-card px-3.5 text-muted lg:m-0 lg:w-[360px] lg:shrink-0"
    >
      <Search size={18} strokeWidth={2.2} aria-hidden="true" />
      <span class="sr-only">Search words</span>
      <input
        type="search"
        bind:value={query}
        placeholder="Search {content.language.english}, {content.language.nativeEnglish} or English"
        class="h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
      />
    </label>
  </div>

  <div
    role="group"
    aria-label="Lesson"
    class="mt-3 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 pb-1 lg:mt-5 lg:flex-wrap lg:overflow-visible"
  >
    {#each [{ n: 'all' as const, label: 'All lessons' }, ...lessonsNewestFirst.map( (l) => ({ n: l.number, label: `L${l.number}` }) )] as chip (chip.n)}
      <button
        type="button"
        aria-pressed={lesson === chip.n}
        onclick={() => (lesson = chip.n)}
        class={[
          'h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold',
          lesson === chip.n
            ? 'border-btn bg-btn text-btn-fg'
            : 'border-edge bg-card text-ink lg:hover:border-strong',
        ]}
      >
        {chip.label}
      </button>
    {/each}
  </div>

  <p class="mx-5 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
    {#each SIDES as side (side)}
      <span class="flex items-center gap-1.5">
        <BoxMeter box={3} {side} />
        {direction(side)}
      </span>
    {/each}
    <span>✓ done</span>
  </p>

  <div
    class={[
      'contents lg:mt-4 lg:block lg:px-5',
      sections.length > 1 && 'lg:columns-2 lg:gap-6',
      sections.length === 1 && 'lg:max-w-[600px]',
    ]}
  >
    {#each sections as s (s.lesson.number)}
      <section class="mx-5 mt-4 lg:mx-0 lg:mt-0 lg:break-inside-avoid lg:pb-5">
        <div class="flex items-baseline justify-between px-0.5 pb-2">
          <h2 class="text-[15px] font-bold">
            Lesson {s.lesson.number}
            <span class="font-medium text-muted">· {s.lesson.title} · {s.lesson.wordCount}</span>
          </h2>
          <a
            href={sessionUrl({ deck: 'words', lessons: [s.lesson.number], size: 'all' })}
            onclick={primeVoice}
            class="flex min-h-8 items-center text-sm font-semibold text-native"
          >
            Practice
          </a>
        </div>
        <ul class="overflow-hidden rounded-[14px] border border-line bg-card">
          {#each s.words as w, i (w.id)}
            {@const m = meters(w)}
            {@const known = m.every((row) => row.done)}
            <li class={[i > 0 && 'border-t border-row']}>
              {#snippet rows()}
                {#if known}
                  <span class="flex w-7 justify-center text-muted">
                    <Check size={18} strokeWidth={3} aria-hidden="true" />
                  </span>
                {:else}
                  <span class="flex flex-col gap-[3px]">
                    {#each m as row (row.side)}
                      <BoxMeter {...row} />
                    {/each}
                  </span>
                {/if}
              {/snippet}
              <SwipeRow
                label={known ? 'Bring back' : 'Known'}
                hint={known
                  ? `Bring ${plainText(w.target)} back to practice`
                  : `Mark ${plainText(w.target)} as known`}
                icon={known ? Undo2 : Check}
                onaction={() => (known ? bringBack(w) : markKnown(w))}
                class="min-h-[52px] gap-3 px-3.5 py-2"
              >
                <span
                  lang={content.language.code}
                  class="max-w-[58%] shrink-0 text-[17px] font-semibold"
                >
                  <WordText text={w.target} gender={w.gender} />
                  {#if w.plural}
                    <span class="block text-[13px] font-normal text-muted">Pl. {w.plural}</span>
                  {/if}
                </span>
                <span
                  lang={content.language.native}
                  class="min-w-0 flex-1 -translate-x-(--swipe) truncate text-right text-[15px] text-muted [clip-path:inset(0_0_0_var(--swipe))]"
                >
                  {w.native}
                </span>
                {#if m.some((row) => row.done)}
                  <button
                    type="button"
                    onclick={() => bringBack(w)}
                    aria-label="{describe(m)}. Bring {plainText(w.target)} back to practice"
                    class="-mx-1.5 -my-1 flex h-11 shrink-0 -translate-x-(--swipe) items-center px-1.5"
                  >
                    {@render rows()}
                  </button>
                {:else}
                  <span role="img" aria-label={describe(m)} class="shrink-0 -translate-x-(--swipe)"
                    >{@render rows()}</span
                  >
                {/if}
              </SwipeRow>
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p class="mx-5 mt-6 text-center text-[15px] text-muted lg:mt-4">
        {#if content.level.words.length}
          No word matches “{query}”.
        {:else}
          No {content.language.english} words yet. Claude adds them during a lesson.
        {/if}
      </p>
    {/each}
  </div>
</div>
