<script lang="ts">
  import type { Snippet } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { auth } from '$lib/modules/auth/auth.svelte';
  import { NAV_TABS, PROFILE_TAB, TAB_SCROLL_SLACK } from '../constants';

  const path = $derived(page.url.pathname);
  const onProfile = $derived(PROFILE_TAB.match(path));
  const count = NAV_TABS.length + 1;
  const activeIndex = $derived(
    onProfile ? NAV_TABS.length : NAV_TABS.findIndex((t) => t.match(path)),
  );

  let compact = $state(false);
  let lastY = 0;

  function onScroll() {
    const end = Math.max(document.documentElement.scrollHeight - window.innerHeight, 0);
    // An iPhone reports positions past either end while the page bounces.
    const y = Math.min(Math.max(window.scrollY, 0), end);
    if (y === 0) compact = false;
    else if (Math.abs(y - lastY) < TAB_SCROLL_SLACK) return;
    else compact = y > lastY;
    lastY = y;
  }

  // Going back restores the old scroll position, which is not the reader scrolling down.
  afterNavigate(() => {
    compact = false;
    lastY = window.scrollY;
  });
</script>

<svelte:window onscroll={onScroll} />

{#snippet tab(href: string, label: string, active: boolean, icon: Snippet)}
  <a
    {href}
    aria-current={active ? 'page' : undefined}
    class={[
      'group relative flex h-full flex-col items-center justify-center rounded-full text-[11px] leading-none',
      active ? 'font-semibold text-ink' : 'font-medium text-soft',
    ]}
  >
    <span
      class="flex h-6 items-center justify-center transition-transform duration-150 group-active:scale-90"
    >
      {@render icon()}
    </span>
    <span
      class={[
        'overflow-hidden transition-[max-height,margin,opacity] duration-300 motion-reduce:transition-none',
        compact ? 'mt-0 max-h-0 opacity-0' : 'mt-1 max-h-3 opacity-100',
      ]}
    >
      {label}
    </span>
  </a>
{/snippet}

<nav
  aria-label="Main"
  class="pointer-events-none fixed inset-x-0 bottom-(--tab-gap) z-20 flex justify-center px-4 lg:hidden"
>
  <div
    class={[
      'glass pointer-events-auto relative grid max-w-[420px] auto-cols-fr grid-flow-col rounded-full p-1 transition-[width,height] duration-300 ease-[cubic-bezier(0.3,1.1,0.5,1)] motion-reduce:transition-none',
      compact ? 'h-12 w-58' : 'h-16 w-full',
    ]}
  >
    {#if activeIndex >= 0}
      <span
        aria-hidden="true"
        class="glass-on absolute inset-y-1 left-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.3,1.25,0.5,1)] motion-reduce:transition-none"
        style:width="calc((100% - 0.5rem) / {count})"
        style:transform="translateX({activeIndex * 100}%)"
      ></span>
    {/if}
    {#each NAV_TABS as t (t.href)}
      {@const active = t.match(path)}
      {#snippet icon()}
        <t.icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
      {/snippet}
      {@render tab(t.href, t.label, active, icon)}
    {/each}
    {#snippet avatar()}
      <span
        aria-hidden="true"
        class={[
          'flex size-6 items-center justify-center rounded-full bg-btn text-[11px] font-bold text-btn-fg',
          onProfile && 'outline-2 outline-offset-[1.5px] outline-ink',
        ]}
      >
        {auth.initial}
      </span>
    {/snippet}
    {@render tab(PROFILE_TAB.href, PROFILE_TAB.label, onProfile, avatar)}
  </div>
</nav>
