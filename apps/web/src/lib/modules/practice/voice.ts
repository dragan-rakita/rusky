import { settings } from '$lib/modules/settings/settings.svelte';
import { speech } from '$lib/modules/speech/speech.svelte';

/** For the tap that opens a session: an iPhone's voice speaks only once a tap has started it. */
export function primeVoice() {
  if (settings.values.listen || settings.values.readAloud) speech.prime();
}
