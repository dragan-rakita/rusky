<script lang="ts">
  import { page } from '$app/state';
  import { content } from '$lib/modules/content/content.svelte';
  import ReadingView from '$lib/modules/reading/components/reading-view.svelte';
  import BackLink from '$lib/modules/ui/components/back-link.svelte';

  const reading = $derived(content.reading(Number(page.params.number)));
</script>

<BackLink href="/read" label="Read" class="lg:hidden" />

{#if reading}
  {#key reading.number}
    <ReadingView {reading} />
  {/key}
{:else}
  <p class="mx-5 mt-6 text-[15px] text-muted lg:mt-0">There is no such reading.</p>
{/if}
