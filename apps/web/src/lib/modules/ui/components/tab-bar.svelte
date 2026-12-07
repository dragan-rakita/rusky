<script lang="ts">
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import { auth } from '$lib/modules/auth/auth.svelte';
  import { NAV_TABS, PROFILE_TAB } from '../constants';

  const path = $derived(page.url.pathname);
  const onProfile = $derived(PROFILE_TAB.match(path));
  const count = NAV_TABS.length + 1;
  const activeIndex = $derived(
    onProfile ? NAV_TABS.length : NAV_TABS.findIndex((t) => t.match(path)),
  );
</script>

{#snippet tab(href: string, label: string, active: boolean, icon: Snippet)}
  <a
    {href}
    aria-current={active ? 'page' : undefined}
    class={[
      'group relative flex h-full flex-col items-center justify-center gap-1 rounded-full text-[11px] leading-none',
      active ? 'font-semibold text-ink' : 'font-medium text-soft',
    ]}
  >
    <span
      class="flex h-6 items-center justify-center transition-transform duration-150 group-active:scale-90"
    >
      {@render icon()}
    </span>
    {label}
  </a>
{/snippet}

<nav
  aria-label="Main"
  class="pointer-events-none fixed inset-x-0 bottom-(--tab-gap) z-20 px-4 lg:hidden"
>
  <div
    class="glass pointer-events-auto relative mx-auto grid h-16 max-w-[420px] auto-cols-fr grid-flow-col rounded-full p-1"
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
