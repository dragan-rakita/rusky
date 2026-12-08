<script lang="ts">
  import { Check, X } from '@lucide/svelte';
  import { slide } from 'svelte/transition';
  import { tally, tracksOf } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { progress } from '$lib/modules/progress/progress.svelte';
  import { settings } from '$lib/modules/settings/settings.svelte';
  import { NEW_PER_DAY_OPTIONS } from '$lib/modules/settings/constants';
  import { CEFR_BANDS, MONO_LABEL, PLANNED_LANGUAGES } from '../constants';
  import Segmented from './segmented.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  const planned = $derived(
    PLANNED_LANGUAGES.filter((p) => !content.languages.some((l) => l.code === p.code)),
  );

  const code = $derived(content.language.code);

  const bands = $derived.by(() => {
    const levels = content.levelCodes.map((level) => {
      const { words, grammarCards } = content.levels[`${code}/${level}`];
      const counts = tally(tracksOf([...words, ...grammarCards]), progress.states);
      return { level, band: level.slice(0, 2), words: words.length, ...counts };
    });
    return [...new Set(levels.map((l) => l.band))].map((band) => ({
      band,
      label: [band, CEFR_BANDS[band]].filter(Boolean).join(' · ').toUpperCase(),
      levels: levels.filter((l) => l.band === band),
    }));
  });

  const ownNewPerDay = $derived(settings.of(code).newPerDay);
  const share = (n: number, of: number) => (of ? (n / of) * 100 : 0);
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
  aria-labelledby="languages-title"
  class="mx-auto mt-auto mb-0 max-h-[92svh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-card px-5 pt-2.5 pb-[max(1.75rem,var(--safe-bottom))] text-ink backdrop:bg-black/50 lg:mb-auto lg:max-w-[520px] lg:rounded-3xl lg:px-6 lg:pt-5 lg:pb-6"
>
  {#if open}
    <div aria-hidden="true" class="mx-auto h-[5px] w-10 rounded-full bg-strong lg:hidden"></div>

    <div class="mt-2.5 flex items-center justify-between lg:mt-0">
      <h2 id="languages-title" class="text-[22px] font-bold tracking-[-0.01em]">Languages</h2>
      <button
        type="button"
        onclick={() => (open = false)}
        aria-label="Close"
        class="-mr-2.5 flex size-11 items-center justify-center"
      >
        <X size={22} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>

    <ul class="mt-2 flex flex-col gap-2.5">
      {#each content.languages as lang (lang.code)}
        {@const active = lang.code === code}
        <li class={['rounded-2xl border', active ? 'border-ink ring-1 ring-ink' : 'border-edge']}>
          <button
            type="button"
            aria-pressed={active}
            onclick={() => settings.update({ language: lang.code })}
            class="flex min-h-[68px] w-full items-center gap-3.5 px-3.5 py-3 text-left"
          >
            <span aria-hidden="true" class="text-[32px] leading-none">{lang.flag}</span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span lang={lang.code} class="text-[17px] font-semibold">{lang.name}</span>
              <span class="text-[13px] text-muted">
                {lang.english} · {content.levelCodeOf(lang).toUpperCase()}
              </span>
            </span>
            {#if active}<Check size={22} strokeWidth={2.4} aria-hidden="true" />{/if}
          </button>

          {#if active}
            <div transition:slide={{ duration: 220 }}>
              <div class="mx-3.5 border-t border-row pt-3.5 pb-4">
                {#if content.levelCodes.length > 1}
                  <h3 class="text-[15px]">Level</h3>
                  {#each bands as b (b.band)}
                    <p class={[MONO_LABEL, 'mt-3 mb-1.5 text-muted']}>{b.label}</p>
                    <div class="grid grid-cols-2 gap-2">
                      {#each b.levels as l (l.level)}
                        {@const on = l.level === content.level.level}
                        <button
                          type="button"
                          aria-pressed={on}
                          onclick={() => settings.updateLanguage(code, { level: l.level })}
                          class={[
                            'flex flex-col rounded-xl border px-3 pt-2 pb-3 text-left',
                            on ? 'border-ink ring-1 ring-ink' : 'border-edge',
                            b.levels.length === 1 && 'col-span-2',
                          ]}
                        >
                          <span class="flex items-baseline justify-between gap-2">
                            <span class="text-[17px] font-bold tracking-[-0.01em]">
                              {l.level.toUpperCase()}
                            </span>
                            <span class="text-[13px] text-muted">
                              {l.words} words<span class="sr-only"
                                >, {Math.floor(share(l.learned, l.total))}% learned</span
                              >
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            class="relative mt-2 block h-1.5 overflow-hidden rounded-full bg-edge"
                          >
                            <span
                              class="absolute inset-y-0 left-0 rounded-full bg-muted/45"
                              style:width="{share(l.seen, l.total)}%"
                            ></span>
                            <span
                              class="absolute inset-y-0 left-0 rounded-full bg-ink"
                              style:width="{share(l.learned, l.total)}%"
                            ></span>
                          </span>
                        </button>
                      {/each}
                    </div>
                  {/each}
                {/if}

                <div
                  class={[
                    'flex items-center justify-between gap-3',
                    content.levelCodes.length > 1 && 'mt-5',
                  ]}
                >
                  <h3 class="text-[15px]">New cards per day</h3>
                  <div class="w-39 shrink-0">
                    <Segmented
                      label="New cards per day in {lang.english}"
                      options={NEW_PER_DAY_OPTIONS}
                      value={settings.newPerDayIn(code)}
                      onchange={(v) =>
                        settings.updateLanguage(code, {
                          newPerDay: v === settings.values.newPerDay ? undefined : v,
                        })}
                    />
                  </div>
                </div>
                <p class="mt-2 text-[13px] leading-snug text-muted">
                  {#if ownNewPerDay === undefined}
                    The default for every language, set in Profile.
                  {:else}
                    Only for {lang.english}.
                    <button
                      type="button"
                      onclick={() => settings.updateLanguage(code, { newPerDay: undefined })}
                      class="font-semibold text-ink underline underline-offset-2"
                    >
                      Use the default ({settings.values.newPerDay})
                    </button>
                  {/if}
                </p>
              </div>
            </div>
          {/if}
        </li>
      {/each}

      {#each planned as lang (lang.code)}
        <li
          class="flex min-h-[68px] items-center gap-3.5 rounded-2xl border border-dashed border-strong px-3.5 py-3"
        >
          <span aria-hidden="true" class="text-[32px] leading-none opacity-60 grayscale">
            {lang.flag}
          </span>
          <span lang={lang.code} class="min-w-0 flex-1 text-[17px] font-semibold text-muted">
            {lang.name}
          </span>
          <span class="rounded-full bg-row px-2.5 py-1 text-xs font-semibold text-muted">
            Coming soon
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</dialog>
