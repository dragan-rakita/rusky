<script lang="ts">
  import { localDay, speechTag } from '@rusky/core';
  import { goto } from '$app/navigation';
  import { content } from '$lib/modules/content/content.svelte';
  import { DECKS, SESSION_SIZES } from '$lib/modules/practice/constants';
  import { buildSession, describeStack, sessionUrl } from '$lib/modules/practice/session';
  import { primeVoice } from '$lib/modules/practice/voice';
  import { progress } from '$lib/modules/progress/progress.svelte';
  import { settings } from '$lib/modules/settings/settings.svelte';
  import { speech } from '$lib/modules/speech/speech.svelte';
  import BackLink from '$lib/modules/ui/components/back-link.svelte';
  import MiniCard from '$lib/modules/ui/components/mini-card.svelte';
  import Segmented from '$lib/modules/ui/components/segmented.svelte';
  import Switch from '$lib/modules/ui/components/switch.svelte';

  const last = settings.values.lastSetup;
  const today = localDay(Date.now());

  let deck = $state<PracticeDeck>(last?.deck ?? 'words');
  let side = $state<FirstSideChoice>(last?.firstSide ?? settings.values.firstSide);
  let size = $state<string>(last?.size ?? '20');

  const params = $derived<SessionParams>({
    mode: 'custom',
    deck,
    lessons: [],
    topics: [],
    firstSide: side,
    size: size === 'all' ? 'all' : Number(size),
  });
  const stackOf = (p: SessionParams) =>
    buildSession(
      p,
      content.level,
      progress.states,
      today,
      settings.newPerDayIn(content.language.code),
      side,
    );
  const everything = $derived(stackOf({ ...params, size: 'all' }));
  const stack = $derived(stackOf(params));
  const count = $derived(stack.length);

  const summary = $derived.by(() => {
    const { due, fresh, from } = describeStack(stack, progress.states, today);
    const unit = deck === 'words' ? 'lesson' : 'topic';
    const parts: string[] = [];
    if (due) parts.push(`${due} to review`);
    if (fresh && from) {
      parts.push(
        from[0] === from[1]
          ? `${fresh} new from ${unit} ${from[0]}`
          : `${fresh} new from ${unit}s ${from[0]}–${from[1]}`,
      );
    }
    const early = count - due - fresh;
    if (early) parts.push(`${early} not due yet`);
    return parts.join(', ');
  });

  const canListen = $derived(!!speech.voice(speechTag(content.language)));

  function start() {
    settings.update({ firstSide: side, lastSetup: { deck, firstSide: side, size } });
    primeVoice();
    void goto(sessionUrl(params));
  }

  const sides: { value: FirstSideChoice; label: string }[] = $derived([
    { value: 'target', label: content.language.english },
    { value: 'native', label: content.language.nativeName.split(' ')[0] },
    { value: 'mix', label: 'Mixed' },
  ]);
</script>

<div class="contents lg:mx-auto lg:block lg:w-full lg:max-w-[560px]">
  <BackLink href="/" label="Today" />
  <h1 class="mx-5 mt-1 text-3xl leading-tight font-bold tracking-[-0.02em]">New session</h1>

  <section class="mx-5 mt-5">
    <h2 class="mb-2 text-[13px] font-semibold text-muted">Practice</h2>
    <Segmented label="What to practice" options={DECKS} value={deck} onchange={(v) => (deck = v)} />
  </section>

  <p class="mx-5 mt-3 text-[13px] leading-snug text-muted">
    {#if count === 0}
      Nothing left to practise here.
    {:else if deck === 'traps'}
      Common mistakes and false friends: {summary}.
    {:else}
      {deck === 'words' ? 'Lesson by lesson' : 'Topic by topic'}, from where you are: {summary}.
    {/if}
  </p>

  <section class="mx-5 mt-[22px]">
    <h2 class="mb-2 text-[13px] font-semibold text-muted">Which side first</h2>
    {#if deck === 'words'}
      <div class="grid grid-cols-3 gap-2" role="group" aria-label="Which side first">
        {#each sides as s (s.value)}
          <button
            type="button"
            aria-pressed={side === s.value}
            onclick={() => (side = s.value)}
            class={[
              'flex h-[104px] flex-col items-center justify-between rounded-[14px] bg-card px-1.5 pt-3 pb-2.5',
              side === s.value ? 'border-2 border-ink' : 'border border-edge',
            ]}
          >
            {#if s.value === 'mix'}
              <span class="relative block h-11 w-[92px]">
                <MiniCard class="absolute top-0 left-2.5 rotate-[5deg]" side="native" />
                <MiniCard
                  class="absolute top-2 left-0.5 -rotate-[4deg] shadow-lift"
                  side="target"
                />
              </span>
            {:else if s.value === 'target'}
              <MiniCard
                width={86}
                side="target"
                text={content.language.samples.target}
                class="shadow-lift"
              />
            {:else}
              <MiniCard
                width={86}
                side="native"
                text={content.language.samples.native}
                class="shadow-lift"
              />
            {/if}
            <span class="text-sm font-semibold">{s.label}</span>
          </button>
        {/each}
      </div>
      <div class="mt-2.5 flex flex-col gap-2.5">
        {#if side !== 'native' && canListen}
          <Switch
            checked={settings.values.listen}
            label="Hear the {content.language.english}, don't read it"
            onchange={(v) => settings.update({ listen: v })}
          />
        {/if}
        {#if side !== 'target'}
          <Switch
            checked={settings.values.typeAnswers}
            label="Type the {content.language.english} answers"
            onchange={(v) => settings.update({ typeAnswers: v })}
          />
        {/if}
      </div>
    {:else}
      <p class="text-[13px] text-muted">Grammar cards always start with the question.</p>
    {/if}
  </section>

  {#if canListen}
    <section class="mx-5 mt-[22px]">
      <h2 class="mb-2 text-[13px] font-semibold text-muted">Sound</h2>
      <Switch
        checked={settings.values.readAloud}
        label="Pronounce the {content.language.english}"
        onchange={(v) => settings.update({ readAloud: v })}
      />
    </section>
  {/if}

  <section class="mx-5 mt-[22px] mb-32 lg:mb-0">
    <h2 class="mb-2 text-[13px] font-semibold text-muted">Cards per session</h2>
    <Segmented
      label="Cards per session"
      options={SESSION_SIZES.map((s) => ({
        value: s,
        label: s === 'all' ? `All ${everything.length}` : s,
      }))}
      value={size as (typeof SESSION_SIZES)[number]}
      onchange={(v) => (size = v)}
    />
  </section>

  <div
    class="fixed inset-x-0 bottom-0 mx-auto max-w-[480px] bg-bg px-5 pt-3 pb-[max(1.75rem,var(--safe-bottom))] lg:sticky lg:mt-5 lg:max-w-none"
  >
    <button
      type="button"
      onclick={start}
      disabled={count === 0}
      class="flex h-14 w-full items-center justify-center rounded-[14px] bg-btn text-[17px] font-semibold text-btn-fg disabled:opacity-50"
    >
      {count > 0 ? `Start · ${count} ${count === 1 ? 'card' : 'cards'}` : 'Nothing to practise'}
    </button>
  </div>
</div>
