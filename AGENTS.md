# AGENTS.md

## Rules (MUST follow)

1. **Always read this file first** before starting any work on this project.
2. **Never stage or commit changes**: that is the user's responsibility.
3. **Run `yarn run check`, `yarn lint` and `yarn test` after completing every prompt** and fix what they find. Note the `run`: bare `yarn check` is yarn 1.x's own dependency checker, and `yarn workspace <name> check` hits the same trap, so the root scripts call `yarn workspace <name> run check`.
4. **Constants go in `apps/web/src/lib/modules/<module>/constants/index.ts`**, not inline in components.
5. **Web types go in `apps/web/src/lib/modules/<module>/types/*.d.ts`** as ambient `type Foo = { ... }`: no `export`, no `declare global`, no `interface`. Shared types live in `packages/core/src/types.ts` and are exported, because two apps import them.
6. **Format with Prettier** before linting: `yarn format`.
7. **Never revert the user's manual edits.** Read the file first and keep their change.
8. **Filenames are kebab-case**: `flash-card.svelte`, not `FlashCard.svelte`.

## Project

- Monorepo, yarn 1 workspaces, Node 24 (`.nvmrc`):
  - `packages/core`: shared TypeScript, consumed as source. Card and review types, the Leitner boxes, review planning, stress marks, CSV parsing.
  - `apps/api`: Hono on Node, Drizzle + better-sqlite3, better-auth (email and password). Bundled by esbuild into `dist/index.js`.
  - `apps/web`: SvelteKit (Svelte 5 runes) as a static single-page app (`adapter-static`, `ssr = false`), Tailwind 4, installable as a PWA. The same static build can be wrapped by Capacitor later if an App Store app is ever wanted.
  - `content/`: the learning material, as files.
- Icons: Lucide, named imports from `@lucide/svelte`.
- Dev ports: web 1389 (proxies `/api` to 1390), API 1390. Production API: 3010 behind nginx.

## Content

- **A signed-in account's words and grammar live in the database** (`lesson`, `word`, `grammar_topic`, `grammar_card`, per user), and the Claude connector edits them. `content_state.version` is bumped by every change; `/api/sync` reports it and the app refetches `GET /api/content` when it differs, caching the result in IndexedDB.
- **`content/` is the starting point**: copied into an account the first time it is used (`ensureContent`). Changing these files later does not change an existing account. The web bundle holds only `content/languages.json` (`virtual:rusky/content`); words and grammar are never built into it.
- **`content/languages.json` is the language registry** (`Language` in core, checked by `parseLanguages`): one entry per language, Russian (`ru`) first because it is the default, then German (`de`). A new language starts there. An entry holds everything that differs between languages: the native side's script (the subtag of `native`: `sr-Cyrl` for ru, `sr-Latn` for de), `stress` (written with stress marks), `fold` (spellings an answer may swap: ё/е, ß/ss), `exactMarks` (a missing umlaut is wrong, not a typo), `articles` (der → m, die → f, das → n), the sample words on the app's small cards, and `tutor`, the texts the connector's tool descriptions and instructions are built from.
- A level with a folder, `content/<lang>/<level>/` with `words.csv` (optional `gender` and `plural` columns), `lessons.csv`, `grammar.md`, `topics.csv`, `grammar-cards.csv`, seeds a new account; `parseLevelFiles` in core checks it. A level without one (German `a1.1`) starts empty and fills through Claude. It exists for the app once it has a lesson or a grammar topic.
- Levels are CEFR in lower case, with an optional sub-level: `a1`, `b2`, `a1.1`, `a2.1` (`isLevel` in core).
- **Card ids are permanent.** Progress is stored against them; changing or reusing an id loses or corrupts that card's history. New words get the next number (`ru-a1-w-170`); a corrected word keeps its id. The language and level in front keep ids apart: `de-a1.1-w-001`, `de-a1.1-g-01-01`.
- "target" is the language being learned (red), "native" the one the user speaks (blue, Serbian). Never hard-code a language in code: what Russian and German do differently is read from the registry.
- A word in a language with articles can carry `gender` (`m`, `f`, `n`) and `plural` (`die Tische` or `-e`); both are dropped for a language without articles, and left out of a word that has none. The app draws the article in the gender's colour (`word-text.svelte`, `splitArticle`) and the plural under the word. A gender that contradicts the word's article is refused.
- Two words are the same word when `wordKey` says so: no outer spaces, case or stress marks; ä, ö, ü and ß stay letters of their own.
- The native side (`native` of a word, `translation` of a gap drill) must be in the language's script: `foreignScript` finds Latin letters for ru and Cyrillic for de, and the store refuses the whole call with a message naming them.
- Grammar notes are Markdown, one topic each, rendered with `marked` and `decorateGrammarHtml` (stressed vowels and bold table cells in red).
- A grammar card is a flip card (`mode: 'flip'`) or a fill-the-gap drill (`mode: 'gap'`). A gap drill's `prompt` is the Russian sentence with one part in brackets, other right answers after `|` (`Я [чита́ю] кни́гу.`); `answer` is the first of them, kept in sync by the API. `hint` shows in the gap, `translation` (Serbian) under the card. The learner types the part; `checkGap` in core ignores case and outer punctuation, and per language stress marks and ё (ru) or ß typed as ss (de). One letter off (answers of four letters or more) is close, except in German a letter that only lacks its umlaut, which is wrong (schon for schön). The practice screen rings the suggested grade (knew, almost, again). Gap drills share the topic's id sequence, boxes and decks with flip cards. Claude adds them with `add_gap_drills`, which skips a sentence already in the level.

## Claude connector (MCP)

- Ported from Holocron; its AGENTS.md "Claude connector (MCP)" section explains each choice. The API is the OAuth server (`@better-auth/oauth-provider`, same exact version as `better-auth`) and serves MCP at `/mcp`: stateless, a server and transport per request, JSON responses.
- URLs outside `/api`: `/mcp`, `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server/api/auth`. nginx must pass all three to the API.
- Registration is open only for Claude's callback (`normalizeClientRegistration`), every client gets the `/consent` screen once, tokens are opaque hashed rows, token errors are rewritten to `invalid_grant`. `/login` resumes the flow with `oauthResumeUrl`.
- The OAuth plugin refuses to start when `session` options are set without `storeSessionInDatabase: true`.
- One scope, `cards`. Tools: `get_overview` (lessons, topics, boxes, due, most-missed cards), `list_words`, `add_words`, `update_word`, `remove_word`, `set_lesson_title`, `get_grammar_topic`, `save_grammar_topic`, `add_grammar_cards`, `add_gap_drills`, `update_grammar_card`, `remove_grammar_card`. Every tool takes `language` (default `ru`) and `level` (default: the language's first). The tool descriptions and the instructions in `apps/api/src/mcp/server.ts` are written once, language-neutral, and filled with each language's `tutor` texts: stress marks and Serbian in Cyrillic for ru; articles, gender, plural and Serbian in Latin for de; always ijekavian (the user is from Republika Srpska). `apps/api/src/mcp/tools.test.ts` calls the tools through an in-memory client on a `:memory:` database.
- Test against the built API (`node dist/index.js`) on a throwaway `DATABASE_URL`; `RUSKY_API` points a second web dev server at it.

## Progress and sync

- Every grade is an append-only review event (`id` made on the device, `cardId`, `grade`, `reviewedAt`, `firstSide`). Card boxes are never stored: `replay()` in core rebuilds them, so reviews from two phones merge in any order.
- **A word has a box per direction.** Knowing it from the target side is not knowing it from the native side, so practice runs on tracks (`Track`, `tracksOf` in core): two per word, one per grammar card. `replay()` keys each review twice: under the card id (a grammar card's state, whatever side its question is on) and under `trackId(cardId, firstSide)` (a word's state in that direction). No migration: `firstSide` was always recorded. A word's native side opens once its target side has left box 1 or is done (`isOpen`).
- **Sessions follow the course, there is no lesson or topic picker.** New session (`/setup`) only chooses the deck, the first side (target, native, or both) and the size. `buildStack` takes due tracks first, then new ones lesson by lesson (topic by topic for grammar; within a lesson the target side before the native), then the ones seen but not yet due. `planReview` (Start review) is every due track plus new word tracks in the same order, up to "New cards per day". Links that name a lesson or topic (`lessons=`, `topics=`: the Words list, the grammar note, Today's newest lesson) still narrow the deck.
- **Learned** is box `LEARNED_BOX` (4) or higher, or done (`isLearned`). Today shows the level's progress with it, per direction and for grammar; the level is finished when every track is learned. `get_overview` reports the same `learned` count.
- The web app keeps events in IndexedDB and works fully offline once signed in. `POST /api/sync { since, events }` uploads unsent events and returns everything after the cursor; the server ignores ids it already has.
- Grades are `again`, `almost`, `knew` (they move a card through the five boxes) and `done`, which retires a track (one direction of a word, or a grammar card): `CardState.done`, left out of `planReview` and `buildStack`, counted as learned on Today and as known on the finished screen. Any later grade on that track brings it back. The Words list shows a meter per direction and never a check beside bars: a done direction is a full meter, and a word done from every side shows one check mark as wide as the meter instead. Tapping the meter or the check of a word with a done direction records an `again` (box 1, due tomorrow) for each done direction. Swiping a word left uncovers Known (`swipe-row.svelte`), which records `done` for every direction still in practice; on a word done from every side it is Bring back. A swipe past half the row fills the row with the button and presses it on letting go. A mouse drags the row the same way. A two-finger swipe on a trackpad opens and closes the button, and a second one presses it: wheel events glide on after the fingers lift and do not say where they did, so a swipe from a closed row stops at the button, and only a swipe that begins with the button out pulls the row on. The first wheel events of a swipe are held back until it is known whose it is: the browser scrolls the page with the whole swipe once it is left one. `review.grade` is plain text, so `done` needed no migration.
- Sign-up is open only while there are no users, unless `REGISTRATION_OPEN=true`.

## Signed in only

- Signed out the app is `/login` and nothing else, plus `/consent` for the connector (`PUBLIC_ROUTES` in `auth/constants`); `+layout.svelte` sends every other route to `/login`. `/login` resumes an OAuth flow with `oauthResumeUrl` and otherwise goes to Today once signed in.
- No start-up server check: the user remembered in `localStorage['rusky.user']` is trusted, so the app opens offline. The background sync re-checks it; a 401 forgets the user and lands on `/login`.
- Signed in with no cards on the device yet, the layout shows "Getting your cards" with Try again until the first `/api/content` arrives.
- Sign out uploads what it can, keeps reviews that could not be uploaded (they go up at the next sign-in) and clears the cached words and grammar.
- `/profile` (the round initial on Today) holds the name, email, `/profile/password`, sync, devices ("Sign out others"), the Claude connections and the connector address, and Sign out. Name, password and sessions go through better-auth (`update-user`, `change-password` with `revokeOtherSessions`, `list-sessions`, `revoke-other-sessions`). `GET /api/connections` lists the apps holding a live refresh token for this account (Claude asks for `offline_access`); `DELETE /api/connections/:clientId` removes its tokens and consent, so the next `/mcp` call gets 401 and its refresh token `invalid_grant`.

## Design

- The design canvas is the Claude artifact "Rusky App Design" (light and dark rows). The card keeps the 7 × 3 shape of the user's paper cards; the stressed vowel is red.
- Colours are tokens in `apps/web/src/routes/layout.css` (`--target`, `--native`, `--ink`, …), set per `[data-theme]`. Dark surfaces are neutral: no tint. A noun's article takes its gender's colour: `--masc` (blue), `--fem` (red), `--neut` (green).
- The language is chosen in the Languages sheet (the language name on Today and in the sidebar) and remembered in `localStorage['rusky.settings']`. Everything on screen follows `content.language` and `content.level`, so each language has its own decks, boxes, due cards and progress.
- Theme is System / Light / Dark; `app.html` applies it before first paint from `localStorage['rusky.theme']`.
- Mobile first: below 1024px nothing changes; every desktop rule is behind `lg:` (wrappers are `contents` on the phone). From `lg`, `SIDEBAR_ROUTES` sit in a centred 1280px frame with a sticky 240px sidebar instead of the tab bar; practice is a wider column without it; login and consent stay narrow. Grammar is master–detail: the topic list in a sticky pane, the note beside it, `/grammar` showing the first topic.
- The phone's tab bar is a floating glass capsule (`.glass` in `layout.css`, colours in the `--glass*` tokens): pages scroll under it, so tab routes keep `pb-28`, and anything pinned above it sits at `--tab-top`. The selected tab's bubble (`.glass-on`) slides from tab to tab. The bar shrinks to its icons while the page scrolls down and grows back on the way up or at the top. Its distance from the bottom (`--tab-gap`) is fixed on purpose: built on the safe-area inset it moved on an iPhone.
- The app icon is a paper card with its red rule and "Rú" (the ú red) over a card with a blue rule, on ink. `yarn icons` (`scripts/make-icons.mjs`) reads the glyph outlines from Golos Text Bold in `node_modules/@fontsource/golos-text`, builds one SVG and writes `favicon.svg` (paths, no font) and the PNGs in `apps/web/static`. Rusky has no Playwright: run it as `PLAYWRIGHT_MODULE=<another project>/node_modules/playwright yarn icons`.

## Deployment

- **Rusky shares the Holocron server** (holocron2, 2.31.58.8) at https://rusky.holocron66.xyz. Never change anything of Holocron's there: its nginx site, its pm2 process, its port 3000, its database, `~/opt/holocron`. Rusky owns only `~/opt/rusky`, `~/opt/rusky-data`, `/var/www/rusky`, `~/backups/rusky-*`, the `rusky` nginx site and the `rusky-api` pm2 process. (116.203.38.3 is a different machine.)
- `main` is the primary branch and what the live site runs; `dev` is for development. Every push to `main`, a merged pull request or a direct push, runs `.github/workflows/deploy.yml` (pushes to `dev` and pull requests get the checks only): the checks, then SSH as `dragan` with the `rusky-deploy@github-actions` key: `git checkout -B main origin/main`, install, back up the database, migrate, build, `rsync` the web build to `/var/www/rusky`, `pm2 restart rusky-api`, then wait for `/api/health`.
- nginx serves `/var/www/rusky` (the home folder is 750, so a build under `~/opt` is unreadable to it) and proxies `/api/`, `/mcp` and `/.well-known/oauth-` to `127.0.0.1:3010`. The site is `deploy/nginx/rusky.conf`; certbot adds the HTTPS block. `proxy_pass` must use `127.0.0.1`, not `localhost`. Run `sudo nginx -t` before every reload, and give a reload a second before testing it.
- The API reads `apps/api/.env` on start and pm2 holds none of those settings, so a plain `pm2 restart` picks up env changes. Never start it from a shell that sourced `.env`: pm2 would freeze those values, and `loadEnvFile` does not override them.
- `rusky-api` takes about three seconds to listen after a restart.
- `pm2 save` after changing the process list; check the saved list still holds `holocron` unchanged.
