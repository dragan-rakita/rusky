<script lang="ts">
  import { content } from '$lib/modules/content/content.svelte';
  import ReadingView from '$lib/modules/reading/components/reading-view.svelte';

  const first = $derived(content.readings[0]);
</script>

{#if first}
  <div class="hidden lg:block">
    <ReadingView reading={first} heading="h2" />
  </div>
{/if}
