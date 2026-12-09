<script lang="ts">
  import type { Side } from '@rusky/core';
  import { cardTextSize } from '$lib/modules/practice/faces';
  import Stressed from '$lib/modules/ui/components/stressed.svelte';

  let { label, text, side, lang }: { label: string; text: string; side: Side; lang: string } =
    $props();

  const size = $derived(cardTextSize(text));
</script>

<div class="@container relative mx-auto aspect-[7/3] w-full max-w-[440px] lg:max-w-[560px]">
  <div
    aria-hidden="true"
    class="absolute inset-0 translate-y-4 scale-95 rotate-[1.8deg] rounded-md border border-edge bg-paper"
  ></div>
  <div
    aria-hidden="true"
    class="absolute inset-0 translate-y-2 scale-[0.975] -rotate-[1.4deg] rounded-md border border-edge bg-paper"
  ></div>
  <div
    class="absolute inset-0 overflow-hidden rounded-md border border-paper-edge bg-paper text-ink shadow-lift"
  >
    <span
      class={[
        'absolute inset-x-0 top-[21.5%] h-0.5',
        side === 'target' ? 'bg-target' : 'bg-native',
      ]}
    ></span>
    <span
      class={[
        'absolute inset-x-3.5 top-[6%] font-mono text-[11px] leading-4 font-semibold tracking-[0.06em]',
        side === 'target' ? 'text-target' : 'text-native',
      ]}
    >
      {label}
    </span>
    <p
      {lang}
      class="absolute inset-x-[5%] top-[23%] bottom-0 flex items-center justify-center text-center leading-[1.3] font-semibold tracking-[-0.01em]"
      style:font-size="{size}cqw"
    >
      <span><Stressed {text} stress={side === 'target'} /></span>
    </p>
  </div>
</div>
