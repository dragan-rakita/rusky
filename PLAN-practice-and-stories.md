# Plan: streak and daily goal, learn step, new exercises, mini stories

Written 2026-11-17 for the Opus session that will execute it. Do the tasks in the order under "Order"; each one is a self-contained brief. `PLAN.md` is the previous, finished plan; its Task 4 holds the throwaway-stack and connector recipes this plan reuses.

## Before starting

- Run the read-only remote check from the user's global rules (`git status -sb`, `git ls-remote origin dev main` against the local `origin/*`). On 2026-11-17 `dev` matched the remote, but remote `main` was at `19d097f`, a commit the checkout did not have (`origin/main` was `516dc79`). If the remote still has anything the checkout lacks, tell the user what you see and wait for them to pull.
- Read `AGENTS.md`.

## Rules for every task

- Never stage, commit, push or touch GitHub. Work on the `dev` checkout as it is.
- One session, tasks in turn. No subagents and no fan-out unless the user asks.
- After your change: `yarn format`, then `yarn run check`, `yarn lint`, `yarn test` (the `run` matters). Fix what they find.
- Constants in `apps/web/src/lib/modules/<m>/constants/index.ts`, ambient types in `modules/<m>/types/*.d.ts`, kebab-case filenames, Lucide icons, colours only through the tokens in `apps/web/src/routes/layout.css`. No new colour tokens: right and wrong answers use what the gap drill already uses (wrong is `text-target line-through`, the suggested grade is ringed in `ring-native`).
- Never hard-code Russian or Serbian in code. Weekday or month names come from `content.language`, or are left out.
- Logic that can be wrong goes into `packages/core` as pure functions with tests; the web app has no test runner (`vitest.config.ts` only includes `packages/*/src` and `apps/api/src`).
- Never test against ports 1389/1390 or `apps/api/rusky.db`. Use your own ports and a throwaway `DATABASE_URL` (`PLAN.md`, Task 4, step 2).
- Migrations may only add. This plan needs exactly one: the `story` table (Task 6). If you think you need another, stop and report.
- No IndexedDB version change (`DB_VERSION` stays 1): nothing here needs a new object store.
- Must not break: offline start for a signed-in user, sync from two devices merging in any order (`replay`), permanent card ids, the Claude connector, the `done` grade, the fixed-height area under the card (the card must not jump), the keyboard shortcuts on the practice screen.
- At the end of each task, tell the user: files changed, what was verified and how, what was not.

## Decisions (confirmed by the user, 2026-11-17)

These are settled. Do not reopen them; if one turns out to be impossible, stop and say why.

1. **Design first.** Task 1 draws the new screens on the canvas and stops for the user's OK. Nothing is built before that.
2. **A day counts toward the streak when the daily goal is reached.** The goal is the number of different cards answered that day (any exercise, any session; a finished story counts as one). Options 10 / 20 / 30 / 50, default 20, kept on the device in `Settings` like `newPerDay`. Changing the goal re-judges past days; that is accepted.
3. **No new kind of stored data for progress.** Everything is still the append-only review event. Each answered card records exactly one event; the streak, the goal and "story read" are all computed from events.
4. **A word is introduced before it is first tested, in every session.** New words go in batches of 5: five intro cards (both sides shown), then pick-from-four for those five, then the normal test. Only the final test records an event. `newPerDay` keeps deciding how many new words a review takes.
5. **Start review keeps its kinds**: flip cards and gap drills, plus the learn step. The new exercises are chosen in New session (`/setup`): Words → Flip · Type · Match; Grammar → Cards · Tiles; Traps → Cards.
6. **Type and Tiles work like a gap drill**: the app checks, shows the verdict and rings a suggested grade (right → Knew it, one letter off → Almost, wrong → Again); the learner presses the grade. This matters for Tiles: Russian word order is free, so a sentence the app calls wrong can be right.
7. **Match cannot move a card up.** No grade buttons. At the end of a round each word records `almost` (it stays in its box) if it was matched first time, `again` if its Russian tile was in a wrong pair. Match only draws words that already have a review.
8. **Stories are content, written by Claude through the connector**, stored per account in a new `story` table and delivered with the level's content. The repo's `content/` folder gets no stories. Writing the first stories is not part of this plan.
9. **Stories get a fifth tab** (Today, Words, Grammar, Stories, Profile). The reader is full-screen like practice.
10. **Finishing a story records one review event on the story's id** (`knew` if every question was right first time, else `almost`, `firstSide: 'target'`). A story is "read" when its id has a state. `/api/sync` does not check `cardId` against the cards, so this needs no API change.

## Task 1 — design canvas, then stop

The canvas is https://claude.ai/artifact/4nrbEFMVp75JNb9WDqbTUb. Read it with the Artifact tool, follow its own instructions for revising, and do not render or screenshot it. Light row and dark row, as the existing boards do. Never put the user's real name, email or domain on it; it uses example data ("Ana").

Change:

- `Main.dc.html` (Today): a streak block — the streak count, a strip of the last 7 days ending today (day of the month under each; three states: nothing, practised, goal reached) and today's count against the goal ("12 / 20"); a "Lessons" row of small rings, one per lesson, the current one marked; a story row in the style of the "Newest lesson" row.
- `Done.dc.html`: a line for the goal ("14 / 20 today", or "Goal reached · 4 days in a row").
- `Setup.dc.html`: the Exercise row from decision 5.
- `Languages.dc.html`: a "Daily goal" row under "New words per day".
- The tab bar wherever it is drawn: five tabs.

Add (and list in `canvas.json`):

- `Learn.dc.html`: the intro card — the paper card with the Russian word and, on the same face, the Serbian under it; the note below; one button, "Next".
- `Choice.dc.html`: the Russian word on the card, four Serbian answers below; one board answered wrong (the right one shown).
- `Type.dc.html`: the Serbian side on the card, the input, then the checked state with the grade buttons.
- `Tiles.dc.html`: the Serbian sentence, the answer row, the bank of word tiles; one board checked.
- `Match.dc.html`: two columns of five, one pair matched and dimmed, one wrong pair.
- `Stories.dc.html`: the list by lesson, read and unread, and the empty state ("No stories yet. Ask Claude for one at the end of a lesson.").
- `Story.dc.html`: the reader — lines so far, one line with its translation open, a word's meaning shown, "Continue"; and one board with a question.

Then **stop**: give the user the canvas link and wait. Apply what they change to the canvas and to the briefs below before building.

## Task 2 — core

Files: `packages/core/src` only. Export everything from `index.ts`. Tests beside the code.

1. **`planReview` fix** (`queue.ts`): `introducedToday` counts every state, so events on ids that are not cards (story ids, decision 10) would eat the new-word allowance. Count only states of the `cards` passed in. Add a test.
2. **`streak.ts`**:
   - `cardsPerDay(events)`: local day (`localDay`) → number of different `cardId`s answered that day.
   - `lastDays(perDay, today, n, goal)`: the last `n` days ending today, each `{ day, cards, met }`.
   - `streak(perDay, today, goal)`: `{ current, longest }`. `current` counts back from today if today met the goal, otherwise from yesterday, over consecutive days that met it.
   - Tests: a gap breaks it; today not yet met keeps yesterday's run; the same card twice in a day counts once; an event at 23:59 and one at 00:01 fall on different days.
3. **`answers.ts`**:
   - `wordAnswers(target)`: what may be typed for a word. Alternatives separated by ` / ` each count; a part in parentheses is optional. Checked with the existing `checkGap`.
   - `tileWords(sentence)`: the words of a filled sentence (`fillGap`) as tiles: split on whitespace, outer punctuation stripped, tokens that are only punctuation dropped. `normalizeAnswer` does not strip `—` or `–`; Russian uses ` — ` for "is" (`Москва́ — большо́й го́род.`), so handle dashes here. Stress marks stay on the tile.
   - `checkTiles(chosen, sentence)`: true when the chosen tiles equal `tileWords(sentence)` after `normalizeAnswer` on each.
4. **`steps.ts`**: the practice session as a queue.
   - `Exercise = 'flip' | 'type' | 'match' | 'tiles'`.
   - `Step`: `intro` (a word), `choice` (a word and its options), `flip` (a card), `gap` (a gap card), `type` (a word), `tiles` (a gap card, its tiles shuffled with distractors), `match` (3 to 5 words).
   - `buildSteps(cards, states, { exercise, pool, mix })`, keeping the order of `cards`:
     - `flip`: a gap card becomes `gap`, anything else `flip`.
     - `type`: words become `type`.
     - In both, a run of words with no reviews goes in batches of `LEARN_BATCH = 5`: the batch's `intro` steps, its `choice` steps shuffled, then its tests shuffled.
     - `choice` options: the word plus 3 others from `pool` (the level's words), same lesson first, each with a different Serbian side. Fewer than 2 options: skip the choice.
     - `tiles`: only gap cards with a `translation` and 3 to 8 tile words (`tilesEligible(card)`, exported, so the web can count before cutting the stack). Up to 2 distractor tiles from other eligible sentences of the same topic, only when the sentence has 6 words or fewer, never a word the sentence contains.
     - `match`: only words with a review and not done, in rounds of 5; a last round of fewer than 3 is dropped.
   - Tests for each rule above, with a fixed `mix`.
5. **Story types** (`types.ts`): `StoryLine { speaker, target, native }`, `StoryGloss { word, native }`, `StoryQuestion { question, options, answer }` (`answer` is an index), `Story { id, lesson, title, titleNative, lines, glossary, questions }`. Add `stories: Story[]` to `LevelContent` and `LevelSources`; `buildLevel` passes them through; `parseLevelFiles` gives `[]`. `storyId(language, level, n)` → `ru-a1-s-001`, beside `wordId`. `glossFor(word, story, words)`: the story's glossary entry for a tapped word form, else a word whose `target` is the same, both compared with `normalizeAnswer`; else null.

Done when the three checks pass.

## Task 3 — streak and daily goal

Files: `apps/web/src`.

- `Settings` gets `dailyGoal` (default 20; `DAILY_GOAL_OPTIONS` 10 / 20 / 30 / 50). `readSettings` already merges defaults, so stored settings pick it up. A "Daily goal" row in `settings-sheet.svelte` under "New words per day".
- `ProgressStore`: a derived `perDay = cardsPerDay(this.events)`.
- Today (`routes/+page.svelte`), to the canvas: the streak block (count, 7-day strip with the three states, today's count against the goal) and the "Lessons" row. A lesson's ring is words with a review over words in the lesson; the current lesson is the lowest one with a word never seen; a ring links to that lesson's session (`sessionUrl({ deck: 'words', lessons: [n], size: 'all' })`). Label the strip and the rings for screen readers. The "Newest lesson" row stays.
- Finished screen (`routes/practice/+page.svelte`): the goal line from the canvas; say so when this session took today over the goal.

Done when the checks pass and, on the throwaway stack with reviews posted to `/api/sync` with back-dated `reviewedAt`, Today shows the right streak for: no reviews, goal met today, goal met yesterday but not today, a gap two days ago.

## Task 4 — practice as steps, and the learn step

Files: `apps/web/src/lib/modules/practice`, `routes/practice/+page.svelte`.

- `buildSession` returns steps: build the cards as today (`planReview` / `buildStack`), then `buildSteps` with the session's exercise (`flip` here) and `content.level.words` as the pool.
- The practice page keeps the queue, the index, the tallies and the keyboard handler. Each step kind gets a component in `practice/components/`; move the grade buttons and the finished screen into components too. `flip` and `gap` must behave exactly as they do now.
- `intro`: to the canvas. Enter or Space goes on. Records nothing.
- `choice`: the Russian word, the options as buttons (keys 1–4). Right: go on. Wrong: show the right one, "Continue", and the same choice comes back once, after the batch's other choices. Records nothing.
- The header counts steps (`index + 1 / total`). The finished screen counts answered cards, not steps.
- "Again: the N missed" rebuilds the steps from the missed cards with the same exercise. They all have a review by then, so there is no second introduction.

Done when the checks pass and, on the throwaway stack with a new account: Start review introduces five words, quizzes them, then flips them; a wrong pick returns once; leaving after the intros records no review; the 6th–10th words follow as a second batch; a custom session on a lesson with some words seen and some not introduces only the unseen ones.

## Task 5 — Type, Tiles, Match

Files: `apps/web/src` (`practice`, `routes/setup`, `settings` types).

- **Choosing**: `SessionParams.exercise` and `SetupChoice.exercise` (an old `lastSetup` has none: default `flip`). URL parameter `how`; an exercise that does not fit the deck falls back to `flip`. `/setup` gets the Exercise row from decision 5; the count beside Start reflects the cards that exercise can use (`tilesEligible`, words with a review for Match). The "which side first" control shows only for Flip. Review mode ignores `how`.
- **Type** (`type` step): the card shows the Serbian side; the input and the checked panel are the gap drill's, reused, not copied. Answers from `wordAnswers(card.target)`. Event `firstSide: 'native'`.
- **Tiles** (`tiles` step): the Serbian `translation` on top, an answer row, the bank. Tap a bank tile to add it, tap a placed tile to put it back; no dragging; targets at least 44px. "Check" when the bank's real words are all placed or the learner asks. Verdict Right or Not quite; when not right, show the sentence with its stress marks. Grade buttons with the suggestion ringed (decision 6). Event `firstSide: 'native'`.
- **Match** (`match` step): Russian on the left, Serbian on the right, each column in its own shuffled order. Tap one of each: a right pair dims and stays, a wrong pair shows wrong for a moment and clears. When all are matched, record the round's events (decision 7, `firstSide: 'target'`) and go on. An empty Match session says to learn some words first.
- The finished screen's tallies come from the events the session recorded, so Match rounds show up in them.

Done when the checks pass and, on the throwaway stack: Type accepts a word without stress marks and with ё typed as е, calls one letter off "One letter off", and takes either side of a ` / ` target; Tiles accepts the stored order and shows the sentence when not; a Match round with one mistake records four `almost` and one `again`, and no box goes up. The seed content has no gap drills: add some to the throwaway account first (through the connector, `PLAN.md` Task 4 step 4, or the store).

## Task 6 — stories

**API** (`apps/api/src`):

- `db/schema.ts`: table `story` — `userId`, `id`, `language`, `level`, `lesson`, `title`, `titleNative`, `lines`, `glossary`, `questions` (three JSON text columns), `createdAt`, `updatedAt`; primary key (`userId`, `id`), index on (`userId`, `language`, `level`), like `word`. `yarn db:generate`, and name the migration as the earlier ones are named (`0004_story.sql`). It must only create the table.
- `content/store.ts`: `levelSources` reads the stories (by lesson, then id); `saveStory(scope, input)` creates one with the next id (same rule as words) or replaces the one whose id is given, keeping the id; `removeStory`. Both go through `change()`, so the content version is bumped. Refuse with `ContentProblem`: a lesson that does not exist, fewer than 4 or more than 20 lines, an empty line or translation, no question or more than 3, a question with fewer than 2 or more than 4 options or an `answer` outside them, more than 80 glossary entries.
- `mcp/tools.ts`: `list_stories` (id, lesson, title, number of lines, read or not), `get_story`, `save_story`, `remove_story` (destructive, like `remove_word`). Field descriptions ask for Russian with stress marks and Serbian in Cyrillic, ijekavian, as the word fields do.
- `content/overview.ts`: each lesson gets its number of stories, and `totals.stories`.
- `mcp/server.ts` `INSTRUCTIONS`, one more line: at the end of a lesson, offer a mini story for it with `save_story` — a dialogue or short text of 6 to 12 lines using only words the user already has (`list_words`) and the lesson's new ones, every line with its Serbian translation, a glossary entry for every word form that is not exactly one of their words (чита́ю → читам), one to three questions with the answers in Russian; `get_overview` shows which lessons have none.

**Web** (`apps/web/src`):

- A device that cached content before this change has no `stories` on its levels until the version next changes: read them as `level.stories ?? []` in `ContentStore`, nowhere else.
- `NAV_TABS` gets Stories (`BookOpen`) after Grammar; the tab bar becomes five columns; `TAB_ROUTES` gets `/stories`, `FOCUS_ROUTES` gets `/stories/[id]`. The sidebar follows `NAV_TABS`.
- `/stories`: to the canvas. By lesson, each story with its title in Russian (stress marks), the Serbian title, and whether it is read (`progress.states.has(story.id)`). The empty state.
- `/stories/[id]`: to the canvas. Lines appear one at a time with "Continue" (Enter or Space). Tapping a word shows `glossFor`; a word with no meaning to show is not a button. Each line can show its Serbian translation. After the last line, the questions one by one: a wrong option is marked and the learner tries again. Then record the event (decision 10), sync, and offer the next unread story or the list. An unknown id says the story is gone and links to the list.
- Today: the story row from the canvas, for the unread story of the lowest lesson; nothing when there is none.

Done when the checks pass, `yarn db:generate` reports no further change, and on the throwaway stack: a story saved through `/mcp` shows up in the app after a sync without a reload; reading it marks it read, moves today's count by one and does not change "N new" on Today; `save_story` with an id replaces it and keeps it read; `remove_story` takes it out of the app; with the API stopped the list and the reader still open.

## Task 7 — verify everything, then document

1. `yarn run check`, `yarn lint`, `yarn test`, `yarn build`, `yarn db:generate` (no change).
2. The throwaway stack and Playwright as in `PLAN.md` Task 4 steps 2–3, at 390×844 and at a desktop width, light and dark, with screenshots you look at: Today, each step kind, the finished screen, `/setup` with each exercise, `/stories`, the reader, the Languages sheet. Compare with the canvas and fix what differs.
3. Re-run the "Done when" checks of Tasks 3–6 against the final code, plus: signed out, `/stories` and `/stories/<id>` land on `/login`; a second browser context on the same account sees the streak, the Match grades and the read story after a sync.
4. Update the canvas where the build ended up different from it on purpose.
5. Update `AGENTS.md`: the step queue and each exercise with what it records; the learn step; streak and daily goal (what counts, where the goal is kept); stories (table, tools, read state as a review event, the `stories ?? []` rule); the new tool names in the connector's list. Update `README.md` if it lists screens or tools.
6. Tick the tasks off below and draft the branch name, commit message and PR comment for the user. No commit, no push, no deploy.

## Order

1. Task 1, then stop for the user.
2. Task 2. Everything after it builds on it.
3. Tasks 3, 4, 5, 6 in that order. Task 5 needs Task 4's step queue; Tasks 3 and 6 share only Today and `ProgressStore`.
4. Task 7 last.

## Progress

- [ ] Task 1 — design canvas, approved by the user
- [ ] Task 2 — core
- [ ] Task 3 — streak and daily goal
- [ ] Task 4 — steps and the learn step
- [ ] Task 5 — Type, Tiles, Match
- [ ] Task 6 — stories
- [ ] Task 7 — verified and documented
