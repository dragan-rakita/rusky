<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Eye, EyeOff } from '@lucide/svelte';

  const id = $props.id();

  let {
    label,
    value = $bindable(''),
    autocomplete,
    minlength,
    children,
  }: {
    label: string;
    value?: string;
    autocomplete: 'current-password' | 'new-password';
    minlength?: number;
    children?: Snippet;
  } = $props();

  let shown = $state(false);
</script>

<div class="flex flex-col gap-1.5">
  <label for={id} class="text-[13px] font-semibold text-muted">{label}</label>
  <div class="relative flex">
    <input
      {id}
      type={shown ? 'text' : 'password'}
      bind:value
      required
      {minlength}
      {autocomplete}
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      class="h-12 min-w-0 flex-1 rounded-xl border border-edge bg-card pr-12 pl-3.5 text-base text-ink outline-none focus:border-ink"
    />
    <button
      type="button"
      onclick={() => (shown = !shown)}
      aria-label="Show password"
      aria-pressed={shown}
      class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted"
    >
      {#if shown}
        <EyeOff size={20} strokeWidth={2} aria-hidden="true" />
      {:else}
        <Eye size={20} strokeWidth={2} aria-hidden="true" />
      {/if}
    </button>
  </div>
  {@render children?.()}
</div>
