<script lang="ts">
  import { MAX_BOX, type Side } from '@rusky/core';

  let { box, done = false, side }: { box: number; done?: boolean; side: Side } = $props();

  const filled = $derived(done ? MAX_BOX : box);
</script>

<span aria-hidden="true" class="flex h-3 w-7 shrink-0 items-center justify-center gap-0.5">
  {#each Array.from({ length: MAX_BOX }, (_, i) => i + 1) as b (b)}
    <span
      class={[
        'block h-3 w-1 rounded-[1px]',
        b > filled ? 'bg-edge' : side === 'target' ? 'bg-target' : 'bg-native',
      ]}
    ></span>
  {/each}
</span>
