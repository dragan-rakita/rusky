<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import {
    SWIPE_ACTION_WIDTH,
    SWIPE_AGAIN,
    SWIPE_COMMIT,
    SWIPE_DRIFT,
    SWIPE_FULL,
    SWIPE_REST,
    SWIPE_SLOP,
  } from '../constants';

  let {
    label,
    hint,
    icon,
    onaction,
    class: klass = '',
    children,
  }: {
    label: string;
    hint: string;
    icon: LucideIcon;
    onaction: () => void;
    class?: string;
    children: Snippet;
  } = $props();

  let root = $state<HTMLElement>();
  let action = $state<HTMLButtonElement>();
  let open = $state(false);
  let drag = $state<number | null>(null);
  let full = $state(false);
  let held = $state.raw<{ label: string; icon: LucideIcon }>();
  let start: { x: number; y: number; from: number } | null = null;
  let row = 0;
  let run: {
    at: number;
    x: number;
    y: number;
    from: number;
    mine?: boolean;
    done?: boolean;
    ebb?: { d: number; v: number };
  } | null = null;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let dragged = false;

  const shown = $derived(drag ?? (open ? SWIPE_ACTION_WIDTH : 0));
  const pull = $derived(full ? row : shown);
  const out = $derived(shown > 0);
  const eased = $derived(drag === null || full);
  // The action changes what the button says; while it closes it still says what was pressed.
  const face = $derived(held ?? { label, icon });

  const past = (from: number) =>
    drag !== null && drag > SWIPE_ACTION_WIDTH * (from ? 1 - SWIPE_COMMIT : SWIPE_COMMIT);

  function settle(to: boolean) {
    clearTimeout(rest);
    if (run) run.done = true;
    open = to;
    full = false;
    drag = null;
    start = null;
  }

  function down(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (!e.isPrimary || e.button !== 0 || action?.contains(e.target as Node)) return;
    if (run?.mine && !run.done) settle(past(run.from));
    if (!shown) held = undefined;
    row = e.currentTarget.offsetWidth;
    start = { x: e.clientX, y: e.clientY, from: shown };
  }

  function move(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (!start) return;
    // A mouse let go outside the row never said so.
    if (!e.buttons) return settle(open);
    const dx = e.clientX - start.x;
    if (drag === null) {
      if (Math.abs(dx) < SWIPE_SLOP) return;
      if (Math.abs(dx) < Math.abs(e.clientY - start.y)) {
        start = null;
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      getSelection()?.removeAllRanges();
    }
    drag = Math.min(row, Math.max(0, start.from - dx));
    full = drag > row * SWIPE_FULL;
  }

  function up() {
    if (!start) return;
    if (drag !== null) {
      // A mouse clicks whatever it lets go of; the click after a drag is not one.
      dragged = true;
      setTimeout(() => (dragged = false));
    }
    if (full) return act();
    settle(past(start.from));
  }

  /**
   * Whether the fingers are back on the pad while the row no longer follows the swipe: what
   * glides in after they lift only ever slows down.
   */
  function again(e: WheelEvent, gap: number) {
    if (!run?.mine) return false;
    const stopped = drag === SWIPE_ACTION_WIDTH && run.from < drag && e.deltaX > 0;
    if (!run.done && !stopped) return false;
    const d = Math.max(1, Math.abs(e.deltaX));
    const v = d / Math.max(1, gap);
    const ebb = run.ebb;
    if (ebb && d >= SWIPE_AGAIN * ebb.d && v >= SWIPE_AGAIN * ebb.v) return true;
    run.ebb = { d: Math.min(d, ebb?.d ?? d), v: Math.min(v, ebb?.v ?? v) };
    return false;
  }

  function lull() {
    if (full) act();
    else if (drag !== null) settle(past(run?.from ?? 0));
  }

  /**
   * A two-finger swipe is a run of wheel events that glides on after the fingers lift, and
   * nothing says where they did. So a swipe from a closed row stops at the button, and only one
   * that begins with the button out pulls the row on, and presses the button past half the row.
   */
  function wheel(e: WheelEvent & { currentTarget: HTMLElement }) {
    if (start) return;
    const gap = run ? e.timeStamp - run.at : Infinity;
    if (!run || gap > SWIPE_REST || again(e, gap)) {
      run = { at: 0, x: 0, y: 0, from: shown };
      row = e.currentTarget.offsetWidth;
    }
    run.at = e.timeStamp;
    if (run.mine === false) return;
    if (run.done) {
      if (run.mine) e.preventDefault();
      return;
    }
    clearTimeout(rest);
    rest = setTimeout(lull, SWIPE_REST);
    if (!run.mine) {
      run.x += e.deltaX;
      run.y += e.deltaY;
      // The browser takes the whole swipe with the first event it is left, and scrolls the page
      // with the rest. A swipe right on a closed row stays its own: it goes back a page with it.
      const drift = Math.abs(run.y) - Math.abs(run.x);
      if (!e.cancelable || drift > SWIPE_DRIFT || (!run.from && run.x < 0)) {
        run.mine = false;
        return;
      }
      if (Math.abs(run.x) < SWIPE_SLOP) return e.preventDefault();
      run.mine = true;
      if (!run.from) held = undefined;
      drag ??= run.from + run.x - e.deltaX;
    }
    e.preventDefault();
    const far = run.from < SWIPE_ACTION_WIDTH ? SWIPE_ACTION_WIDTH : row;
    drag = Math.min(far, Math.max(0, (drag ?? run.from) + e.deltaX));
    if (drag > row * SWIPE_FULL) {
      full = true;
      run.done = true;
    }
  }

  function act(byKey = false) {
    // Pressed from the keyboard the button keeps the focus, so it stays out and says what is next.
    if (!byKey) {
      held = { label, icon };
      action?.blur();
      settle(false);
    }
    onaction();
  }

  $effect(() => {
    if (!out) return;
    const scrolled = () => {
      // Tabbing to the button scrolls it into view, which must not hide it again.
      if (drag === null && document.activeElement !== action) settle(false);
    };
    const outside = (e: Event) => {
      if (!root?.contains(e.target as Node)) settle(false);
    };
    addEventListener('scroll', scrolled, { capture: true, passive: true });
    addEventListener('pointerdown', outside, true);
    return () => {
      removeEventListener('scroll', scrolled, true);
      removeEventListener('pointerdown', outside, true);
    };
  });
</script>

<!--
  Moved with transforms only: a change of layout here lays the whole two-column list out again,
  70 ms a frame in Safari. `--swipe` is how far the row is pulled, and what is in it moves by that.
  Clipped, not hidden: the button waits outside the row, and a focus must not scroll it in.
-->
<div
  bind:this={root}
  role="presentation"
  class={[
    'relative flex touch-pan-y overflow-clip',
    eased && 'transition-[--swipe] duration-200 ease-out motion-reduce:transition-none',
    drag !== null && 'select-none',
  ]}
  style:--swipe="{pull}px"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={() => settle(open)}
  onwheel={wheel}
  onclickcapture={(e) => {
    if (!dragged) return;
    e.stopPropagation();
    e.preventDefault();
  }}
>
  <div class={['flex min-w-0 flex-1 items-center', open && '*:pointer-events-none', klass]}>
    {@render children()}
  </div>
  <button
    bind:this={action}
    type="button"
    aria-label={hint}
    onclick={(e) => act(!e.detail)}
    onfocus={() => {
      held = undefined;
      open = true;
    }}
    onblur={() => (open = false)}
    class="absolute inset-y-0 left-full flex w-full -translate-x-(--swipe) bg-btn text-xs font-semibold whitespace-nowrap text-btn-fg"
  >
    <span
      class="flex shrink-0 flex-col items-center justify-center gap-0.5"
      style:width="{SWIPE_ACTION_WIDTH}px"
    >
      <face.icon size={18} strokeWidth={2.6} aria-hidden="true" />
      {face.label}
    </span>
  </button>
</div>
