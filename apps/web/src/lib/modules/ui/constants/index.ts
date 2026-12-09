import { BookOpen, ClipboardCheck, Layers, List, SlidersHorizontal, Table2 } from '@lucide/svelte';
import type { Gender } from '@rusky/core';

/** Routes that show the bottom tab bar; practice and forms take the whole screen. */
export const TAB_ROUTES = [
  '/',
  '/words',
  '/grammar',
  '/grammar/[slug]',
  '/read',
  '/read/[number]',
  '/tests',
  '/profile',
];

/** Routes that show the sidebar on a wide screen, where it replaces the tab bar. */
export const SIDEBAR_ROUTES = [...TAB_ROUTES, '/setup', '/profile/password'];

/** Routes without the sidebar that still widen their column on a wide screen. */
export const FOCUS_ROUTES = ['/practice', '/tests/[number]'];

/** Tailwind's `lg` breakpoint, for the few places script has to know the layout. */
export const DESKTOP_QUERY = '(min-width: 64rem)';

export const NAV_TABS = [
  { href: '/', label: 'Today', icon: Layers, match: (p: string) => p === '/' },
  { href: '/words', label: 'Words', icon: List, match: (p: string) => p.startsWith('/words') },
  {
    href: '/grammar',
    label: 'Grammar',
    icon: Table2,
    match: (p: string) => p.startsWith('/grammar'),
  },
  { href: '/read', label: 'Read', icon: BookOpen, match: (p: string) => p.startsWith('/read') },
  {
    href: '/tests',
    label: 'Tests',
    icon: ClipboardCheck,
    match: (p: string) => p.startsWith('/tests'),
  },
];

/** How far the page has to move before the tab bar shrinks or grows back, in pixels. */
export const TAB_SCROLL_SLACK = 8;

/** The least room left between a field being typed in and the keyboard, in pixels. */
export const KEYBOARD_GAP = 16;

/** The width of the button a row swiped left uncovers, in pixels. */
export const SWIPE_ACTION_WIDTH = 88;

/** How far a finger has to move sideways before the row follows it, in pixels. */
export const SWIPE_SLOP = 10;

/** The share of the button's width a swipe has to cover to open the row, or to close it. */
export const SWIPE_COMMIT = 0.4;

/** The share of the row's width a swipe has to cover for letting go to press the button. */
export const SWIPE_FULL = 0.5;

/** How long a two-finger swipe has to go quiet before the row settles, in milliseconds. */
export const SWIPE_REST = 150;
/** How much further up or down than sideways a two-finger swipe may start and still be the row's, in pixels. */
export const SWIPE_DRIFT = 2;
/** How many times faster than its slowest a two-finger swipe has to get to count as a new one. */
export const SWIPE_AGAIN = 3;

/** The last tab on the phone, shown as the user's initial; the sidebar keeps it at the bottom. */
export const PROFILE_TAB = {
  href: '/profile',
  label: 'Profile',
  match: (p: string) => p.startsWith('/profile'),
};

export const SIDEBAR_LINKS = [
  ...NAV_TABS,
  {
    href: '/setup',
    label: 'New session',
    icon: SlidersHorizontal,
    match: (p: string) => p.startsWith('/setup'),
  },
];

/** Shown as coming soon until `content/languages.json` lists them. */
export const PLANNED_LANGUAGES = [{ code: 'en', name: 'English', flag: '🇬🇧' }];

export const CEFR_BANDS: Record<string, string> = {
  a1: 'Beginner',
  a2: 'Elementary',
  b1: 'Intermediate',
  b2: 'Upper intermediate',
  c1: 'Advanced',
  c2: 'Proficient',
};

/** The colour of a noun's article, by its gender. */
export const GENDER_TEXT: Record<Gender, string> = {
  m: 'text-masc',
  f: 'text-fem',
  n: 'text-neut',
};

/** The small outlined button at the end of a profile row. */
export const PROFILE_ACTION =
  'h-11 shrink-0 rounded-xl border-[1.5px] border-strong bg-card px-3.5 text-sm font-semibold text-ink disabled:opacity-50';

export const MONO_LABEL = 'font-mono text-[11px] font-semibold tracking-[0.06em]';
