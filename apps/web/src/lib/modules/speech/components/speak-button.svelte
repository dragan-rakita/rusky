<script lang="ts">
  import { Volume2 } from '@lucide/svelte';
  import { speechTag } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { speech } from '../speech.svelte';

  let {
    text,
    label = 'Hear it',
    class: className = '',
  }: { text: string; label?: string; class?: string } = $props();

  const tag = $derived(speechTag(content.language));
  const playing = $derived(speech.playing === text);
</script>

{#if speech.voice(tag)}
  <button
    type="button"
    aria-label={label}
    onclick={() => (playing ? speech.stop() : speech.speak(text, tag))}
    class={[
      'flex size-11 shrink-0 items-center justify-center rounded-full',
      playing ? 'text-target' : 'text-muted hover:text-ink',
      className,
    ]}
  >
    <Volume2 size={20} strokeWidth={2.2} aria-hidden="true" class={[playing && 'animate-pulse']} />
  </button>
{/if}
