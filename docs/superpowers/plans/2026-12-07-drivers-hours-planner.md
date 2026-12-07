# Drivers' Hours Rota Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-only rota grid where office planners lay out one or two weeks of driver shifts, see rule breaches as they build it, and ask "who's free for this shift?".

**Architecture:** A pure, DOM-free rule engine (`hp-engine.js`) takes a driver's shifts and returns flags and totals. A store module (`hp-store.js`) holds drivers and shifts in `localStorage`. A UI module (`hp.js`) renders the grid, editor and helper from those two. The engine is tested in the browser by a test page, because there is no local Node.

**Tech Stack:** Plain HTML, CSS and vanilla JS (ES5-style IIFEs like the other tools). Existing `tools/shared/style.css` and `tools/shared/main.js`.

**Spec:** `docs/superpowers/specs/2026-12-07-drivers-hours-planner-design.md`

## Global Constraints

- All tool code lives in `tools/hours-planner/` (`index.html`, `hp-engine.js`, `hp-store.js`, `hp.js`, `hp.css`). Tests live in `tests/hours-planner/` (not in a folder the build deploys).
- No framework, no dependencies, no build step, no server. UK English in all copy.
- Storage key `nw-hours-planner-v1`. `?example` data is in memory only and never written to storage.
- Canonical URL `https://builtbynick.co.uk/tools/hours-planner/`. Back-links are relative (`../../`, `../../#work`). Footer email `nick@builtbynick.co.uk`. Page title "Drivers' Hours Rota Planner".
- Limits, in minutes: daily 540, extended daily 600 (max 2 per fixed Monday-to-Sunday week), weekly 3360, fortnight (any two consecutive fixed weeks) 5400, regular daily rest 660, reduced daily rest 540 (max 3 between weekly rests), regular weekly rest 2700, reduced weekly rest 1440, weekly rest must start within 144 hours of the start of the first shift after the previous weekly rest, headroom warning when fewer than 120 minutes remain to the weekly or fortnight limit.
- A blank day is a rest day, past or future. "Off" is a label only and changes no check. One shift per driver per day; a shift belongs to the day it starts; end at or before start means the next day.
- The page states it is a planning aid, not a legal record, and lists the non-goals. Drivers' names are stored in the browser only, and the page says so.

## Review Focus

- A shift that overlaps the next one (a night shift running into the next morning's start) is a red `overlap` breach, not a silent pass. Pinned in Task 2.
- A driver with no shifts at all gives no flags, no crash, and an `ok` result with the grey "no hours entered" note from the helper. Pinned in Task 3.
- A driving-hours entry longer than the shift itself is rejected in the editor with a clear message. Pinned in Task 5.
- An import file that is the wrong shape, from a newer version, or refers to unknown drivers is rejected or cleaned without changing existing data. Pinned in Task 4.
- Removing a driver deletes their shifts only after a confirmation that says so; copy-last-week and assigning onto an occupied cell ask before replacing. Pinned in Task 5 and Task 6.

---

### Task 1: Engine foundations and the daily, weekly and fortnight checks

**Files:**
- Create: `tools/hours-planner/hp-engine.js`, `tests/hours-planner/tests.html`, `tests/hours-planner/engine-tests.js`

**Interfaces:**
- Produces, on `window.HoursPlannerEngine`:
  - `LIMITS` (the constants in Global Constraints, as named numeric fields).
  - `addDays(date: string, n: number): string`, `weekStart(date: string): string` (the Monday, as `YYYY-MM-DD`).
  - `interval(shift): { startMs: number, endMs: number }` using local time.
  - `analyse(shifts: Shift[]): { flags: Flag[], weeks: { [weekStart: string]: { drivingMins: number, extendedDays: number } } }` where `Shift = { id, date, start: 'HH:MM', end: 'HH:MM', drivingMins: number, note?: string }` and `Flag = { shiftId: string, severity: 'breach' | 'warn', code: string, message: string }`. The shifts are one driver's. Flags sort by shift start.
- Test page exposes a tiny harness: `test(name, fn)`, `eq(actual, expected)`, `has(flags, code, severity, shiftId)`, and prints `N passed, M failed` plus each failure into the page.

- [ ] **Step 1: Create the test page** `tests/hours-planner/tests.html` (loads `../../tools/hours-planner/hp-engine.js` then `engine-tests.js`, shows results in the body) and a shift builder `sh(id, date, start, end, mins)` in `engine-tests.js`.
- [ ] **Step 2: Write failing tests** for: `weekStart('2026-12-09') === '2026-12-07'`, `weekStart('2026-12-13') === '2026-12-07'` (Sunday), `addDays('2026-12-31', 1) === '2027-01-01'`; a 540-minute shift gives no flag; 541 gives `warn` `extended-day`; 600 gives `warn`; 601 gives `breach` `daily-limit`; three days over 540 in one fixed week gives a `breach` `extended-days` on the third; week totals of exactly 3360 give no weekly flag and 3361 gives `breach` `weekly-limit` on the shift that tips it and every later shift that week; 2400 + 3000 across two consecutive weeks (5400) is clean and 5401 is `breach` `fortnight-limit`, including a pair that spans the previous week and the first week of the data; 3241 minutes in a week gives `warn` `headroom` (fewer than 120 left); a shift `22:00`-`06:00` is attributed to its start date; `analyse([])` returns no flags. Space the shifts so that no rest rules fire (one shift per day, 12 hours apart, with a free weekend).
- [ ] **Step 3: Run the page and confirm failures.** Start the preview server `nick-williams-portfolio-v2`, open `http://localhost:8952/tests/hours-planner/tests.html`, read the page text. Expected: failures, not a crash on load.
- [ ] **Step 4: Implement** `hp-engine.js` as an IIFE returning the interface above. Use local-time `Date` arithmetic for `interval`. Compute fixed weeks by `weekStart(shift.date)`. A flag belongs to the shift that causes it, as in the tests.
- [ ] **Step 5: Re-run and confirm** `N passed, 0 failed`.
- [ ] **Step 6: Commit** (`git add tools/hours-planner/hp-engine.js tests/hours-planner`, message "Hours planner: rule engine, driving limits", with the standard trailer).

### Task 2: Engine rest rules

**Files:**
- Modify: `tools/hours-planner/hp-engine.js`, `tests/hours-planner/engine-tests.js`

**Interfaces:**
- Consumes: Task 1's `analyse`, `interval`, `LIMITS`.
- Produces: `analyse` additionally emits these flag codes: `overlap` (breach), `daily-rest` (breach, under 540 minutes), `reduced-daily-rest` (warn, 540 to 659), `reduced-daily-rest-count` (breach on the fourth and later reduced rests in one run between weekly rests), `run-limit` (breach), `weekly-rest-pair` (breach), `reduced-weekly-rest` (warn). Also `analyse(...).weeklyRests: { weekStart, startMs, endMs, kind: 'regular' | 'reduced' }[]` (the designated rests, for display).

- [ ] **Step 1: Write failing tests**: daily rest of exactly 660 minutes is clean; 659 gives `warn` `reduced-daily-rest`; exactly 540 is `warn`; 539 is `breach` `daily-rest`; the window rule: a shift `06:00`-`22:00` followed by a shift at `08:00` next day (rest 10h, inside the 24-hour window from 06:00 only 8h) gives `breach` `daily-rest`; four reduced daily rests with no 24-hour gap between gives `breach` `reduced-daily-rest-count` on the fourth only; a shift `22:00`-`06:00` followed by a shift starting `05:00` gives `breach` `overlap` on the first; a gap of exactly 1440 minutes is a weekly-rest candidate and 1439 is not; a gap of 2700 is `regular`, 1440 to 2699 `reduced`; seven consecutive days of shifts with no gap of 24 hours or more gives `breach` `run-limit` on the first shift that ends more than 144 hours after the run's first start; two designated reduced rests in consecutive weeks give `breach` `weekly-rest-pair`; reduced then regular gives none, with `warn` `reduced-weekly-rest` on the reduced one; a week with a 39-hour mid-week gap and a 63-hour weekend rest designates the weekend and raises nothing for the 39-hour gap; the time after the final shift counts as a regular weekly rest; the time before the first shift is assumed regular; adding a shift in the middle of a planned timeline turns a later shift red.
- [ ] **Step 2: Run and confirm failures** (as Task 1).
- [ ] **Step 3: Implement** inside `analyse`: sort by start; for each consecutive pair compute the gap and the rest within the 24-hour window that starts at the earlier shift's start (`min(start + 24h, nextStart) - end`); treat gaps of 1440 minutes or more as weekly-rest candidates and split the timeline into runs at them; a week's designated rest is the longest candidate gap that begins in that fixed week; weeks with no shifts count as regular. Weeks with no designated rest but with shifts are covered by the `run-limit` check, not the pair check.
- [ ] **Step 4: Re-run and confirm** all tests pass, including Task 1's.
- [ ] **Step 5: Commit** ("Hours planner: daily and weekly rest rules").

### Task 3: Totals, the helper's check, and the no-history note

**Files:**
- Modify: `tools/hours-planner/hp-engine.js`, `tests/hours-planner/engine-tests.js`

**Interfaces:**
- Consumes: `analyse`.
- Produces:
  - `rolling(shifts: Shift[], asOf: string): { d7: number, d14: number, d28: number }` (driving minutes in the windows ending on and including `asOf`).
  - `weekView(shifts: Shift[], weekStartDate: string): { weekMins: number, fortnightMins: number, extendedDays: number }` where `fortnightMins` is this week plus the previous week.
  - `check(shifts: Shift[], candidate: Shift): { status: 'ok' | 'warn' | 'no', newFlags: Flag[] }` — the result of analysing with the candidate added, keeping only flags that did not exist before (matched by `code` and `shiftId`, the candidate's id included). `no` if any new breach, else `warn` if any new warning, else `ok`. If the candidate's `id` already exists in `shifts`, it replaces that shift.
  - `noHistory(shifts: Shift[], asOf: string): boolean` — true when there are no shifts in the 14 days up to and including `asOf`.

- [ ] **Step 1: Write failing tests**: `rolling` with shifts 6, 13 and 27 days before `asOf` and one 28 days before returns the right three windows; a shift on `asOf` counts; `weekView` adds the previous week to `fortnightMins` and counts only shifts over 540 minutes in `extendedDays`; `check` returns `ok` for a quiet week, `warn` when the candidate is a second extended day, `no` when it tips the week past 3360, `no` when it breaks the rest before an already-planned later shift (the new flag is on the later shift), and `ok` with no flags for a driver with empty `shifts`; `check` ignores flags that were already present; `noHistory([], d)` is true, true when the last shift is 15 days back, false when it is 14 days back.
- [ ] **Step 2: Run and confirm failures.** **Step 3: Implement** the four functions on top of `analyse`. **Step 4: Run and confirm all pass.**
- [ ] **Step 5: Commit** ("Hours planner: totals, candidate check, history note").

### Task 4: Store, export, import and example data

**Files:**
- Create: `tools/hours-planner/hp-store.js`
- Modify: `tests/hours-planner/tests.html` (load the store), `tests/hours-planner/engine-tests.js` (add store tests)

**Interfaces:**
- Produces, on `window.HoursPlannerStore`:
  - `load(): State`, `save(state: State): void`, where `State = { version: 1, drivers: { id: string, name: string }[], shifts: (Shift & { driver: string })[], offs: string[] }` and an off is the string `driverId|YYYY-MM-DD`.
  - `uid(prefix: string): string`.
  - `toJSON(state): string`, `fromJSON(text: string): State` (throws an `Error` with a plain-English message if the text is not valid JSON, not an object with `version: 1`, or has malformed drivers or shifts; drops shifts and offs that refer to unknown drivers; drops shifts with invalid times or drivingMins; never touches storage).
  - `toCSV(state, fromDate: string, toDate: string): string` (header `Driver,Date,Start,End,Driving hours,Note`, one row per shift, quoted and CRLF-separated; cells beginning with `=`, `+`, `-` or `@` are prefixed with a single quote).
  - `exampleState(today: string): State` — 6 drivers, 4 weeks of history before `today`, a populated two-week plan, including at least one of each: breach, warning, and a driver with no history.
- Behaviour: when `?example` is in the URL the UI uses `exampleState` and does not call `save`.

- [ ] **Step 1: Write failing tests**: `fromJSON(toJSON(s))` deep-equals `s`; `fromJSON('not json')`, `fromJSON('{"version":2}')` and a drivers list with a missing name each throw; an unknown-driver shift is dropped; a shift with `drivingMins: -5` is dropped; `toCSV` quotes a note containing a comma and a quote, and prefixes `=cmd` with a single quote; `exampleState` yields at least one breach and one warning and one driver with no shifts when run through `analyse`.
- [ ] **Step 2: Run and confirm failures.** **Step 3: Implement** the store; `load` returns an empty state if storage is empty or corrupt (and does not throw). **Step 4: Run and confirm all pass.**
- [ ] **Step 5: Commit** ("Hours planner: store, backup and example data").

### Task 5: Page, grid, drivers, editor and print

**Files:**
- Create: `tools/hours-planner/index.html`, `tools/hours-planner/hp.js`, `tools/hours-planner/hp.css`

**Interfaces:**
- Consumes: `HoursPlannerEngine` (`analyse`, `rolling`, `weekView`, `weekStart`, `addDays`, `LIMITS`) and `HoursPlannerStore`.
- Produces: the page, and on `window.HoursPlanner` a test hook `{ state(): State, setState(s: State): void, render(): void }`. Later tasks add the helper to the same page.

- [ ] **Step 1: Build `index.html`** on the pattern of `tools/email-dns-checker/index.html` (head metadata with the canonical above, `tool-topbar`, relative back-links, shared CSS and JS, tool CSS and the three scripts, footer). Include: an intro with the planning-aid statement; a toolbar (previous, next, Today, one-week or two-week toggle, Copy this week to next week, Print, Export CSV, Back up, Import); the grid container; a "Problems" list; a Drivers panel; a closing "What this does and doesn't do" section listing the simplifications and non-goals from the spec.
- [ ] **Step 2: Render the grid in `hp.js`**: rows are drivers, columns are the visible days; each cell shows `start-end` and driving hours, a blank cell is blank, an off cell shows "OFF"; each row ends with the week total against 56 and the fortnight total against 90 (`weekView`), and the driver cell shows the rolling 7, 14 and 28 totals as plain history with no limit beside them, as at today. Flags colour cells red (breach) or amber (warn), with an icon and text as well as colour, the message on the cell title and in the Problems list grouped by driver. A driver with `noHistory` shows the grey note. The visible period defaults to the current week.
- [ ] **Step 3: Cell editor**: clicking a cell opens a dialog with start, end, driving hours (hours and minutes), note, Save, "Mark as off", and Remove. Saving rejects `drivingMins` greater than the shift's length with the message "Driving time can't be longer than the shift." and rejects an empty start or end. Saving a change re-renders and persists.
- [ ] **Step 4: Drivers panel**: add, rename and remove drivers; removing asks "Remove NAME and their N shifts? This can't be undone." and deletes only on confirm. Copy this week to next week asks before replacing existing shifts in the target week. Print uses a print stylesheet (landscape, grid only, no controls); add a per-driver sheet in Task 6. Export CSV and the JSON backup and import use the store, and import asks before replacing and shows the error message from `fromJSON`.
- [ ] **Step 5: Verify in the browser** at `http://localhost:8952/tools/hours-planner/index.html?example`: the grid shows six drivers and at least one red and one amber cell; adding a driver and a shift persists after a reload (without `?example`); `console` has no errors; run `window.HoursPlanner.setState` with a hand-built breach and confirm the red flag and Problems entry; check the layout at 1100px and 768px wide.
- [ ] **Step 6: Commit** ("Hours planner: rota grid, editor and print").

### Task 6: Who's free helper and per-driver sheets

**Files:**
- Modify: `tools/hours-planner/index.html`, `tools/hours-planner/hp.js`, `tools/hours-planner/hp.css`

**Interfaces:**
- Consumes: `HoursPlannerEngine.check`, `noHistory`.
- Produces: `window.HoursPlanner.whoIsFree(date: string, start: string, end: string, drivingMins: number): { driverId: string, status: 'ok' | 'warn' | 'no', reasons: string[], noHistory: boolean }[]` (every driver, sorted ok, then warn, then no, then by name).

- [ ] **Step 1: Test `whoIsFree` in the browser** via the test hook with a hand-built state: one driver clean, one already on an extended day, one who would tip the week past 56 hours, one with no shifts at all. Expected statuses `ok`, `warn`, `no`, and `ok` with `noHistory: true`.
- [ ] **Step 2: Implement `whoIsFree`** with one `check` per driver, using the candidate id `candidate`.
- [ ] **Step 3: Build the helper panel**: date, start, end, driving hours; a results list with colour plus text, the reasons, the grey no-history note beside the driver, and an Assign button that places the shift in that driver's cell, asking before replacing an occupied cell and re-rendering.
- [ ] **Step 4: Per-driver print sheet**: a "Print driver sheets" action opens a print view with one page per driver listing date, day, start, end and driving hours for the visible period, plus their note, and the planning-aid line. Verify by print preview that each driver starts a new page.
- [ ] **Step 5: Verify in the browser** with `?example`: the helper marks the expected drivers; Assign changes the grid and the Problems list.
- [ ] **Step 6: Commit** ("Hours planner: who's free helper and driver sheets").

### Task 7: Portfolio integration, screenshot, blog post, StageFlow

**Files:**
- Modify: `index.html` (card, marquee, counts), `data/commands.json`, `tools/stageflow/js/data.js`, `README.md`
- Create: `assets/images/screens/hours-planner.png`, `posts/drivers-hours-planner-build-log.md`

- [ ] **Step 1: Card.** Add a wide (`s12`) sideways card to the "Tools from the road" section (the one numbered 02), linking to `tools/hours-planner/`, image `assets/images/screens/hours-planner.png`, tag "From the road". Add a marquee item. Update the "Tools built & live" stat from 15 to 16 and the heading "Fifteen tools, all live." to "Sixteen tools, all live."
- [ ] **Step 2: Palette.** Add to `data/commands.json`, group "Tools from the road", `c: "road"`, title "Drivers' Hours Rota Planner", `href: "tools/hours-planner/"`, keywords `rota planner shifts drivers hours 56 90 tachograph rest transport`.
- [ ] **Step 3: StageFlow.** In `tools/stageflow/js/data.js`, remove the "Drivers' hours planner" idea from the backlog and "next" lists and add `["Drivers' hours rota planner", CAT.road, 0]` to the `built` list, as was done for the three earlier tools.
- [ ] **Step 4: Screenshot.** After pushing (Task 8 step 2), capture the live `?example` page at 1100 by 720 with the headless Edge pattern from `scripts/capture-screenshots.ps1` in the old repo, save as `assets/images/screens/hours-planner.png`, and push again. The card may use the screenshot after this second push; do not publish a card pointing at a missing image.
- [ ] **Step 5: Blog post.** Write `posts/drivers-hours-planner-build-log.md` in the style of the other build logs and the user's writing style (front matter `title`, `date: 2026-12-08`, `category: Build log`, `readTime`, `excerpt`; about 450 words; UK English; no invented anecdotes). Cover: why the tool exists (planners, rota, rolling history), the weekly rest design decision (designated rest per week), "blank is rest" and what that means for history, the helper, and what the tool doesn't do. Link to `../tools/hours-planner/`.
- [ ] **Step 6: README.** Update the tools line in `README.md`.
- [ ] **Step 7: Commit** ("Hours planner: card, palette, StageFlow, blog post").

### Task 8: Verify and deploy

- [ ] **Step 1: Full local check.** Run the test page (`N passed, 0 failed`), open `?example` and the empty state on the preview server, check the console is clean, and check narrow widths.
- [ ] **Step 2: Push** and wait for the deploy to succeed (poll `gh run list` for the pushed commit).
- [ ] **Step 3: Live check.** `https://builtbynick.co.uk/tools/hours-planner/` returns 200 with its CSS and JS; the home page card links to it; the sitemap lists it; the palette finds it; do Task 7 step 4 (screenshot) and push the image and card.
- [ ] **Step 4: Report** to the user: what's live, the blog post is ready, and that the "Drivers' hours planner" project in their own StageFlow copy can be marked done. Update memory only if something about the workflow changed.

## Self-review notes

- Spec coverage: grid and rules (Tasks 1 to 3, 5), blank equals rest and the no-history note (Tasks 2, 3, 5, 6), helper (Task 6), outputs and backups (Tasks 4, 5, 6), example mode (Task 4), portfolio changes, blog post and StageFlow (Task 7), non-goals shown on the page (Task 5).
- Names used across tasks: `analyse`, `check`, `rolling`, `weekView`, `noHistory`, `whoIsFree`, `HoursPlannerEngine`, `HoursPlannerStore`, `HoursPlanner`; flag codes listed once in Tasks 1 and 2.
