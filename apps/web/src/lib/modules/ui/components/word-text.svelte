<script lang="ts">
  import { splitArticle, type Gender } from '@rusky/core';
  import { content } from '$lib/modules/content/content.svelte';
  import { GENDER_TEXT } from '../constants';
  import Stressed from './stressed.svelte';

  let { text, gender }: { text: string; gender?: Gender } = $props();

  const noun = $derived(gender ? splitArticle(text, content.language) : null);
</script>

{#if noun && gender}<span class={GENDER_TEXT[gender]}>{noun.article}</span><Stressed
    text={noun.rest}
  />{:else}<Stressed {text} />{/if}
